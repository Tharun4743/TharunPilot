# TharunPilot — Improvement Plan

Audit of the current codebase (v1.0.25) mapped against PLAN.md's 500-requirement blueprint.
Prioritized by impact: **P0 = bugs/security (do first), P1 = high-value UX, P2 = architecture, P3 = stretch.**

---

## Current State Summary

| Area | Status |
|---|---|
| Chat webview (sessions, skills, slash/@ menus, images, streaming UI) | ✅ Works, but all ~1,600 lines live in `extension.ts` |
| Agent loop w/ tools (read/write/edit/grep/run_command/manage_task) | ✅ Works, 60-step cap, fallback models |
| Token streaming | ⚠️ **Disabled whenever a workspace is open** (`stream: !params.workspaceRoot`) — i.e. never in the main use case |
| Tool approval (`confirmTool`) | ❌ **Broken — callback is passed but never invoked in `agent.ts`** |
| `security.ts` (redaction, ignore, audit) | ❌ Dead code — never imported |
| `indexer.ts` (semantic search) | ❌ Dead code — never imported; re-embeds everything per query |
| `mcpClient.ts`, `orchestrator.ts`, `providers.ts`, `gitAssistant.ts`, `testRunner.ts` | ❌ Dead code — never imported |
| Tests / lint / CI | ❌ None (the `test` script is a smoke check) |
| Build | ⚠️ `compile` uses `tsc`, but `esbuild.js` exists and is unreferenced |

---

## P0 — Correctness & Security Bugs (fix immediately)

1. **Wire up `confirmTool`** (`src/agent.ts`)
   - Call `params.confirmTool(name, args)` before executing `write_file`, `edit_file`, `run_command`; return `"Denied by user"` as the tool result when rejected.
   - Change `autoApproveTools` default to `false` (currently `true` in `package.json` — dangerous default).

2. **Honor the `temperature` setting** (`src/agent.ts`)
   - `temperature: 0.2` is hardcoded; use `params.temperature ?? 0.2`. Also make `max_tokens` configurable.

3. **Fix autocomplete promise leak** (`src/autocomplete.ts`)
   - The debounce timer is created *inside* the returned Promise; clearing `debounceTimer` on the next keystroke leaves the previous promise unresolved forever. Move debounce *before* returning the promise and resolve/reject the old one on cancel.

4. **Autocomplete ignores provider detection** (`src/autocomplete.ts`)
   - Hardcoded `NVIDIA_BASE_URL`; use `getProviderBaseUrl(apiKey)` and the multi-key pool like the agent does.

5. **Path traversal in `openFile` webview message** (`src/extension.ts`)
   - `openFile` opens any absolute path with no workspace check. Enforce `safePath()`-style containment (or at least confirm with the user for paths outside the workspace).

6. **Webview CSP** (`src/extension.ts`)
   - `enableScripts: true` with no `Content-Security-Policy`. Add a strict CSP with a per-load nonce (PLAN #195–198).

7. **Activate `security.ts`** (`src/agent.ts`)
   - Call `redactSecrets()` on tool results and file contents before they enter `convo`.
   - Respect `isIgnored()` / `.tkagentignore` in `list_files`, `read_file`, `grep_search`.
   - Call `recordAudit()` for every tool execution; add a "Tharun: Show Audit Log" command.

8. **Harden `run_command`** (`src/agent.ts`)
   - The blocklist regex is trivially bypassable. Add configurable allow/deny lists (`nvidiaAgent.commandDenylist`), and route through `confirmTool` always when not auto-approved.

9. **Unhandled rejection in `saveApiKey`** (`src/extension.ts`)
   - `fetchNvidiaModels(keys[0])` can throw → wrap in try/catch and report via `apiKeyStatus`.

10. **`deleteSession` ignores `msg.id`** (`src/extension.ts`)
    - It always deletes the *active* session. Use `msg.id` when provided.

11. **Module-level status bar creation** (`src/extension.ts`)
    - `usageStatusBar` is created at import time (before `activate`) and never disposed. Move into `activate()` and push to `context.subscriptions`.

12. **Command namespace cleanup**
    - `package.json` declares `nvidiaAgent.*` commands; code registers `tharun.*` + an alias shim. Pick one namespace (`tharun.*`), update `package.json` commands/keybindings/menus, delete the alias table. Keep `nvidiaAgent.chatView` view ID (or rename both sides consistently) — the `npm test` smoke check depends on it.

13. **`getTerminal` clobbers the user's clipboard** (`src/extension.ts`, `src/contextProviders.ts`)
    - `copySelection` overwrites clipboard silently. Save/restore clipboard contents around the operation.

---

## P1 — High-Value UX & Feature Gaps

14. **Streaming with tools** (PLAN #1, #382)
    - Stream tool-call turns too: parse SSE deltas for `tool_calls` incrementally, show live text while tools run. This is the single biggest perceived-quality win — today the UI shows only "Working..." until the whole turn finishes.

15. **Context window budget manager** (PLAN #210)
    - No token counting/truncation of `chatHistory` before sending. Add a cheap estimator (chars/4) with priority: system prompt > last N messages > summarized older messages. Replace the ad-hoc `compactSession` with automatic compaction.

16. **Persist checkpoints to disk** (PLAN #55–57)
    - `turnCheckpoints` is in-memory; lost on reload. Write snapshots to `.tharun/checkpoints/<turnId>/` with a cleanup policy, enabling "revert to any checkpoint" across sessions.

17. **Wire up `indexer.ts` → `@codebase` tool** (PLAN #88, #201–207)
    - Add a `semantic_search` tool to the agent. Cache embeddings in `.tharun/index.json` (keyed by file mtime+hash) so queries don't re-embed the workspace. Add a background indexer on save (debounced) + status-bar progress.

18. **Wire up `mcpClient.ts`** (PLAN #326–331)
    - Perform proper MCP `initialize` handshake, discover tools via `tools/list`, and merge them into the agent's `TOOLS` array with a `mcp__<server>__<tool>` naming scheme. Add tool approval for MCP calls.

19. **Wire up `orchestrator.ts`** (PLAN #301–302)
    - Expose as a `/plan` mode or "Plan → Code → Review" command with stage progress in the webview.

20. **Consolidate `providers.ts`** (PLAN #157–159)
    - Replace the key-prefix sniffing in `getProviderBaseUrl` with explicit provider config + a `nvidiaAgent.provider` / `nvidiaAgent.baseUrl` setting (custom OpenAI-compatible endpoints, Ollama, LM Studio).

21. **API-key rotation on 429** (PLAN #153)
    - Keys are rotated per-turn but retries reuse the same key. On 429/503, advance `keyCursor` and retry with the next key before falling back to model fallback.

22. **Model list caching** (PLAN #151)
    - `fetchNvidiaModels` runs on every webview init and key change. Cache in `globalState` with TTL (~1h) + a manual refresh button.

23. **Split the webview out of `extension.ts`** (PLAN #376)
    - Move `getWebviewHtml()` to `src/webview.ts` (or `media/` assets) and bundle with the existing `esbuild.js` (add it to the `compile` script; keep `tsc` for typecheck). Enables proper webview UI iteration and shrinks the 1,600-line file.

24. **Output channel + diagnostics command** (PLAN #392–393)
    - Add a `Tharun` OutputChannel logging requests, tool calls, timings; add "Tharun: Health Check" (key validity, provider reachability, skills count, workspace trust).

25. **Workspace trust check** (PLAN #199)
    - Gate tool execution on `vscode.workspace.isTrusted`.

26. **`grep_search` quality** (PLAN #107)
    - Windows `findstr` path is fragile (quoting, no regex). Prefer `rg` when available, fall back to a JS walker honoring `.gitignore`/`.tkagentignore`; cap output size.

---

## P2 — Architecture & Quality

27. **Tests** (PLAN #478–480)
    - Add Vitest/Mocha unit tests for: `safePath`, `redactSecrets`, `isIgnored`, skills loader, SSE parser, edit_file matching. Mock `fetch` for agent-loop tests. Replace the smoke `test` script.

28. **ESLint + Prettier + CI** (PLAN #477, #487)
    - GitHub Actions: typecheck → lint → test → `vsce package` artifact on tag.

29. **State machine for chat turns** (PLAN #400)
    - `sendChat` handler is a 200-line if/else chain in one `onDidReceiveMessage`. Extract a `ChatController` class with explicit states (idle → streaming → tools → done/error) and a typed message protocol shared between host and webview.

30. **Bounded in-memory history** (PLAN #386)
    - `chatHistory` grows unbounded during a session (only capped at save time). Cap in memory too, with summarization.

31. **Dispose everything** (PLAN #385)
    - `turnTimer`/`setInterval` in webview, MCP processes, terminal tasks — audit for leaks on deactivate.

32. **Error taxonomy**
    - Distinguish 401 (bad key), 429 (rate limit w/ countdown, PLAN #193), 503 (fallback engaged), network offline (PLAN #384) with user-friendly banners instead of raw `Error: HTTP 401`.

---

## P3 — Stretch (pick from PLAN.md pillars)

- **Git pillar**: PR description generator, staged-diff code review, changelog generator (`gitAssistant.ts` stub → real).
- **Testing pillar**: "Generate tests for active file" command + run/parse loop (`testRunner.ts` stub → real).
- **Autocomplete upgrades**: LRU cache (PLAN #40), per-language FIM templates (#39), disable-globs (#42).
- **Multi-session search** across conversations (PLAN #12), auto-generated titles via cheap model (PLAN #16).
- **Onboarding walkthrough** + API-key wizard (PLAN #451–452).
- **Public extension API** exports (PLAN #406).

---

## Suggested Execution Order

| Phase | Contents | Est. effort |
|---|---|---|
| **1. Bug bash** | P0 items 1–13 | ~1 day |
| **2. Streaming + context budget** | #14, #15 | ~1–2 days |
| **3. Webview extraction + build** | #23, #12, #28 | ~1 day |
| **4. Dead-code revival** | #17, #18, #19, #20 | ~2 days |
| **5. Tests & CI** | #27, #28 | ~1 day |
| **6. P3 features** | iterative | ongoing |

Each phase ends with a version bump + `vsce package` smoke test.