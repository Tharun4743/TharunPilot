# TharunPilot — UI & Functionality Roadmap (v1.1 → v1.3)

New-feature plan focused on **UI polish** and **new functionality**, layered on top of
`IMPROVEMENT_PLAN.md` (bug bash / architecture). Assumes P0 fixes land first.

---

## A. UI Improvements

### A1. Theme-aware design system (replace hardcoded dark colors)
The webview hardcodes `#090909`, `#141414`, `#E5E5E5` everywhere — it looks broken in
light themes and ignores user accent colors.
- Replace all hex colors with VS Code CSS variables (`--vscode-editor-background`,
  `--vscode-input-background`, `--vscode-button-background`, `--vscode-descriptionForeground`…).
- Keep `#76b900` (NVIDIA green) only as the brand accent, with a setting
  `nvidiaAgent.accentColor` (default `auto` = follow `--vscode-textLink-foreground`).
- Add a `prefers-color-scheme` / theme listener so the UI updates live on theme switch.

### A2. Real markdown rendering + syntax highlighting
Current `formatText()` is a hand-rolled regex renderer (no nested lists, no links,
fragile tables, no highlighting).
- Bundle **marked.js + highlight.js** (or a tiny custom subset) into the webview via the
  existing `esbuild.js` (wire it into `compile`).
- Add syntax highlighting to code blocks with a language badge, line numbers, and
  "Copy / Insert / Diff" actions (already partially there — keep them).
- Render clickable file links (`src/agent.ts:42`) that open the file at line number
  (`file.ts:120` pattern).

### A3. Streaming polish
- Stream **markdown incrementally** (re-render throttled to ~100ms) instead of
  `streamingEl.textContent = streamingText` (currently shows raw markdown while streaming).
- Add a blinking caret at the end of the streaming block.
- Auto-scroll only when the user is already at the bottom (don't yank them when they
  scroll up to read); show a ↓ "jump to latest" pill otherwise.

### A4. Rich tool-call timeline (replace raw JSON `<details>`)
Today every tool call is a collapsed `<details>` with raw JSON args.
- Per-tool icons + human labels: 📄 read, ✏️ edit, 📝 write, 🔍 grep, 💻 command.
- For `run_command`: show the command, then live stdout/stderr tail in a terminal-style
  block with exit code badge.
- For `edit_file`/`write_file`: show a mini inline diff (+n/-m) immediately, not just args.
- Group consecutive read-only tools under one "Explored 5 files" summary row.

### A5. Tool approval cards (pairs with P0 #1 `confirmTool` fix)
Replace the modal `showWarningMessage` with in-chat approval cards:
- Card shows tool name, full args (collapsible), risk badge (🟢 read / 🟡 write / 🔴 command).
- Buttons: **Allow once / Always allow this tool / Deny**. "Always allow" updates
  `autoApproveTools` per-tool in workspace state.
- Add a global mode switcher in the header: **Ask / Auto / Plan-only** (like Cursor's modes).

### A6. Input box upgrades
- **Multi-line auto-grow** textarea (currently fixed `rows=2`).
- **@-mention autocomplete with real file search**: typing `@src/age` should fuzzy-match
  actual workspace files (host-side `vscode.workspace.findFiles`), not just 6 static options.
- **Drag & drop files** (not just images) into the input to attach as context.
- **Prompt history**: ↑/↓ on empty input recalls previous messages (Copilot-Chat style).
- Show a **token/context meter** ring next to the send button (pairs with P1 #15 budget manager).

### A7. Session management UX
- History drawer: add **pin, rename (inline edit), delete (with confirm), relative
  timestamps** ("2h ago"), and full-text search across message content (not just titles).
- **Auto-title generation**: after the first exchange, ask a cheap model for a 3–5 word
  title instead of truncating the first message.
- Session **tags/folders** is overkill — instead add "Search all sessions" command
  (`Ctrl+Shift+H`-like quick pick).

### A8. Empty state & onboarding
- Replace the 3 static prompt buttons with **context-aware suggestions**:
  - No git repo → "Explain this workspace"
  - Dirty git tree → "Summarize my staged changes"
  - Diagnostics present → "Fix the N errors in this workspace"
- First-run wizard: API key paste → connection test → pick default model → done
  (currently the user must discover the ⋯ menu → API Key).

### A9. Status bar & activity
- Merge the two status bar items (model + usage) into one clickable item with a rich
  tooltip: model, RPM, tokens, keys configured, active skills count.
- Clicking usage opens a small **usage panel** (requests today, tokens by session).
- Animate the icon during a turn (`$(sync~spin)`).

### A10. Accessibility & responsiveness
- Keyboard navigation for slash/@ menus exists — extend to history drawer & overflow menu.
- Add `aria-label`s, focus rings, and `role="log"` + `aria-live="polite"` on the messages
  container so screen readers announce streamed replies.
- Test narrow sidebar widths (~200px): header buttons should collapse into the ⋯ menu.

---

## B. New Functionality

### B1. Agent modes (Chat / Plan / Act / Review)
A mode dropdown next to the model selector:
- **Chat**: no tools, pure Q&A (fast, cheap).
- **Plan**: orchestrator (`orchestrator.ts` — currently dead code) produces a plan, user
  approves steps, then switches to Act.
- **Act**: full tool access (current behavior).
- **Review**: agent reviews staged diff / a PR / recent commits and posts findings as chat.

### B2. `@codebase` semantic search (revive `indexer.ts`)
- New agent tool `semantic_search(query)` backed by the embedding indexer.
- Background indexing on file save (debounced), cache in `.tharun/index/`,
  status-bar progress during initial scan.
- UI: `@codebase` mention chip + results rendered as ranked file snippets.

### B3. MCP server support (revive `mcpClient.ts`)
- Settings: `nvidiaAgent.mcpServers` (array of `{name, command, args, env}`).
- Handshake + `tools/list` discovery; tools appear in the agent tool list as
  `mcp__<server>__<tool>` with approval cards (A5).
- UI: "MCP Servers" section in the settings drawer with status dots (🟢 connected / 🔴 failed).

### B4. Checkpoints 2.0 (persist + time-travel)
- Persist turn checkpoints to `.tharun/checkpoints/` (survives reload — P1 #16).
- UI: each turn gets a "⏱ Restore here" button; a timeline view in the history drawer
  shows all checkpoints with file counts; "Restore" reverts files AND chat to that point.

### B5. Git integration suite (revive `gitAssistant.ts`)
- **/review** slash command: review staged changes, post inline-style comments in chat.
- **PR description generator**: button in SCM title menu when a branch is ahead of main.
- **Changelog generator**: from commits since last tag.
- **Conflict helper**: when a merge conflict is detected, offer "Resolve with Tharun".

### B6. Test loop (revive `testRunner.ts`)
- **/test** slash command upgraded: generate tests → run them → parse failures →
  auto-fix → re-run (max 3 loops), showing each iteration in the tool timeline.
- Detect test framework from `package.json`/`pyproject.toml` automatically.

### B7. Terminal integration (revive `terminalManager.ts`)
- Agent commands run in a **named Tharun terminal** (visible, not hidden), with output
  streamed into the chat tool card (A4).
- "Open terminal" button on command tool cards.

### B8. Web fetch & URL context
- `@web <url>` mention already stubbed — implement with a fetch + readability-style
  extraction (strip HTML, cap ~8k tokens).
- New agent tool `fetch_url` with approval card (🟡 network).

### B9. Multi-root & cross-file refactors
- Support multi-root workspaces in `workspaceRoot` handling (currently `[0]` only).
- "Refactor across workspace" flow: agent proposes a batch of edits, user reviews them
  all in the file-changes card before any are written (staged edits).

### B10. Notifications & background completion
- When a long turn finishes and the chat panel is hidden, fire a VS Code notification
  ("Tharun finished: 3 files changed") with **Review / Open** actions.
- Optional sound toggle setting.

### B11. Prompt library / snippets
- A `/` menu section "Prompts" with user-editable custom prompts from
  `.tharun/prompts/*.md` (front-matter: name, description) — shareable via repo.

### B12. Usage & cost dashboard
- Track tokens per session/day in `globalState`; command "Tharun: Usage" shows a
  quick-pick breakdown (by session, by model, by day). Pairs with A9.

---

## C. Suggested Sequencing

| Sprint | Items | Why first |
|---|---|---|
| **S1 — UI foundation** | A1, A2, A3 (+ webview extraction from P1 #23, esbuild) | Everything else builds on a real webview codebase |
| **S2 — Agent trust UX** | A5, A4, B4 | Approval cards + timeline make the agent feel safe & transparent |
| **S3 — Power features** | B1, B2, B3 | Modes, semantic search, MCP = headline features for v1.1 |
| **S4 — Ecosystem** | B5, B6, B7, B8 | Git/test/terminal/fetch complete the "pillars" |
| **S5 — Polish** | A6–A10, B10–B12 | Onboarding, a11y, dashboards |

### Quick wins (can do today, <1h each)
1. Auto-grow textarea (A6) — CSS + 5 lines of JS.
2. Prompt history on ↑ (A6) — array + keydown handler.
3. Auto-title generation (A7) — one cheap model call after first reply.
4. Merge status bar items (A9) — trivial.
5. `@file` real fuzzy search (A6) — `findFiles` + existing mention plumbing.
6. Jump-to-latest pill (A3) — scroll listener + button.