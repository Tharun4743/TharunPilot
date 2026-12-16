# TK Agent — 500-Requirement Master Blueprint

A complete engineering specification across **20 pillars (25 requirements each = 500 total)** to build a production-grade AI coding IDE extension.

---

## 1. Core Chat & Streaming (1–25)
1. SSE token-by-token streaming (`stream: true`)
2. Markdown + syntax-highlighted code blocks
3. Math / KaTeX rendering
4. Mermaid diagram rendering
5. Message-level Copy button with feedback
6. Message Edit & Resend
7. Message Delete / Regenerate
8. Code block Copy, Insert at Cursor, Apply to File
9. Stop / Abort generation mid-stream
10. Collapsible Thinking / Reasoning blocks
11. Multi-session chat history (`+ New Chat`, rename, delete)
12. Search across past conversations
13. Pin / star important conversations
14. Export chat to Markdown / JSON
15. Import conversation history
16. Auto-generated conversation titles
17. Message timestamps & model badges
18. Scroll-to-bottom button when scrolled up
19. Code block line numbers toggle
20. Word-wrap toggle in code blocks
21. Inline file-link rendering (`file.ts#L10-L20`)
22. Clickable symbol links
23. Empty-state starter cards
24. Keyboard navigation (`Up`/`Down` prompt history)
25. Draft message persistence per session

## 2. Inline Editor & Autocomplete (26–50)
26. Ghost-text FIM autocomplete (`InlineCompletionItemProvider`)
27. Debounced trigger (200–300ms)
28. Multi-line & single-line tab completion
29. Word-by-word partial accept (`Ctrl+Right`)
30. Line-by-line partial accept
31. `Ctrl+I` inline edit prompt bar inside editor
32. `Ctrl+L` send selection to chat
33. Right-click menu: Explain, Refactor, Fix, Add Docs
34. Quick-fix lightbulb (`CodeActionProvider`) on diagnostics
35. Generate Git commit message (`scm/title`)
36. Hover explanation provider
37. Automatic JSDoc / docstring generator
38. Type-annotation inference helper
39. Language-specific FIM prompt templates
40. Autocomplete cache (LRU) for repeated prefixes
41. Disable autocomplete in comments/strings option
42. Disable autocomplete for specific file types
43. Import auto-suggestion on paste
44. Rename symbol with AI suggestion
45. Extract function / variable refactoring
46. Convert between languages (e.g. JS → TS)
47. Regex builder & explainer inline
48. SQL query explainer & optimizer inline
49. JSON/YAML schema generator from sample
50. Inline performance hint annotations

## 3. Diffs, Edits & Checkpoints (51–75)
51. Side-by-side VS Code diff preview (`vscode.diff`)
52. Inline diff decorations (green/red gutter & highlights)
53. Per-hunk Accept / Reject CodeLens
54. Full-file Accept / Reject
55. Pre-turn file snapshots (Checkpoints)
56. 1-click Revert to any checkpoint
57. Checkpoint timeline viewer
58. Smart search-and-replace / fuzzy patch matching
59. Auto-format modified files after edit
60. Dirty-file awareness (read unsaved buffers)
61. Multi-file atomic edit batches
62. Undo/redo integration with VS Code stack
63. Conflict detection if file changed on disk
64. Partial hunk editing before apply
65. Dry-run / preview mode for all edits
66. File creation preview before writing
67. File deletion confirmation & trash recovery
68. Rename/move file with import updates
69. Diff summary stats (`+lines / -lines`)
70. Auto-save option after accepted edits
71. Format-on-accept toggle
72. Organize-imports-on-accept toggle
73. Patch export (`.patch` / `.diff`)
74. Apply patch from clipboard
75. Multi-cursor edit support

## 4. Context & `@` Mentions (76–100)
76. `@file` fuzzy file picker
77. `@folder` directory tree summary
78. `@selection` / `@activeFile`
79. `@openTabs` all currently open editors
80. `@terminal` recent terminal output
81. `@problems` workspace diagnostics/errors
82. `@git` current diff / staged changes / log
83. `@branch` compare against base branch
84. `@commit` reference specific commit
85. `@web` URL fetch & markdown extraction
86. `@docs` indexed documentation lookup
87. `@symbol` workspace symbol search
88. `@codebase` semantic RAG search
89. `@clipboard` current clipboard contents
90. `@env` sanitized environment info (OS, shell, runtime)
91. `@package` `package.json` / `requirements.txt` summary
92. Image/screenshot paste & drag-and-drop (VL models)
93. PDF / document text extraction
94. Context pill chips with token-size preview
95. Clickable context pills to inspect what's sent
96. Auto-deduplicate identical context
97. Context priority ranking when over budget
98. Pin persistent context across turns
99. `@` autocomplete keyboard navigation
100. Custom user-defined context providers

## 5. Agentic Tools & Execution (101–125)
101. `read_file` with line ranges & byte limits
102. `write_file` with parent directory creation
103. `edit_file` with exact/fuzzy matching
104. `delete_file` (safe trash)
105. `list_files` with depth & ignore filters
106. `find_by_name` glob search
107. `grep_search` (ripgrep-backed)
108. `run_command` with live streaming output
109. Background process / dev server management
110. Kill / send_input to background tasks
111. Safe Mode (`Ask` vs `Auto-Approve` per tool)
112. Command allowlist / denylist (block `rm -rf`, etc.)
113. Workspace boundary enforcement (no path traversal)
114. Max-steps guard & loop detection
115. Tool-call timeout configuration
116. Interactive terminal integration (`vscode.window.createTerminal`)
117. Read exit codes & stderr separately
118. Auto-retry failed tool calls with corrected args
119. Parallel tool-call execution
120. Tool-call collapsible UI cards
121. Tool-call duration & status badges
122. Dry-run mode for shell commands
123. Working directory selector per command
124. Python/Node REPL quick-eval tool
125. HTTP/API test tool (`curl`-like)

## 6. Skills, Rules & Prompts (126–150)
126. Antigravity `SKILL.md` auto-discovery
127. Slash commands (`/explain`, `/fix`, `/test`, `/commit`)
128. Custom user slash commands
129. Project rules (`.tkagentrules` / `.cursorrules`)
130. Global user rules
131. Directory-scoped rules (monorepo support)
132. Custom prompt templates library
133. Role/persona presets (Architect, Reviewer, Debugger)
134. Auto-skill matching based on user intent
135. Skill hot-reload file watcher
136. Per-workspace enabled skills memory
137. System prompt inspector (debug view)
138. Skill search & category filtering
139. Skill description tooltips
140. Import/export skill bundles
141. Variables in prompts (`{{file}}`, `{{selection}}`)
142. Chain-of-thought / step-by-step mode toggle
143. Concise vs detailed response mode
144. Language preference setting (e.g. TS over JS)
145. Framework-specific rule presets (Next.js, FastAPI, etc.)
146. Team-shared rules via git
147. Rule conflict detector
148. Prompt history & favorites
149. One-click "Save prompt as slash command"
150. Skill usage analytics

## 7. Models, Providers & Routing (151–175)
151. NVIDIA NIM integration + live model discovery
152. Filter out non-chat models (embeddings/guards)
153. Automatic `429`/`503` retry with exponential backoff
154. Automatic fallback model chain
155. Separate model config for Chat vs Autocomplete
156. Separate model for Fast/Cheap tasks (titles, summaries)
157. Multi-provider support (OpenAI, Anthropic, Gemini, Ollama)
158. Custom OpenAI-compatible base URL
159. Local LLM support (Ollama, LM Studio, vLLM)
160. Temperature, top-p, max-tokens controls
161. Stop sequences & seed configuration
162. Per-model capability tags (Vision, Tools, Reasoning)
163. Model latency & health indicator
164. Model favorites / pinning in dropdown
165. Context window size display per model
166. Cost-per-1M-tokens metadata
167. Custom headers per provider
168. Self-signed SSL / custom CA support
169. Request/response raw payload inspector
170. Model benchmark / speed test button
171. Auto-switch to VL model when image attached
172. Auto-switch to reasoning model for complex tasks
173. Provider health status check on startup
174. Per-workspace default model override
175. JSON mode / structured output support

## 8. Security, Privacy & Quotas (176–200)
176. API keys stored only in VS Code `SecretStorage`
177. `.gitignore` & `.tkagentignore` respect
178. Secret/PII redaction before sending to API (`.env`, keys)
179. 40 RPM rate-limit tracker & request queue
180. Token usage & cost estimator per turn/session
181. Daily/monthly budget cap warning
182. Offline / local-only mode toggle
183. Telemetry opt-in/opt-out (zero telemetry default)
184. Sandbox / read-only mode
185. Audit log of all tool calls & file writes
186. Proxy support (`http.proxy` / `https.proxy`)
187. Block sending files matching sensitive patterns (`*.pem`, `*.key`)
188. Confirmation before sending large files (>100KB)
189. Clear all stored secrets command
190. Enterprise policy lock (disable external providers)
191. Strip comments/metadata option
192. Session auto-lock / clear on close
193. Rate-limit cooldown countdown timer in UI
194. Request deduplication guard
195. Safe HTML sanitization in webview (CSP)
196. Strict Webview `Content-Security-Policy`
197. No `eval()` or unsafe inline scripts
198. Input validation on all webview messages
199. Workspace trust (`vscode.workspace.isTrusted`) check
200. Signed VSIX verification

## 9. Codebase Indexing & RAG (201–225)
201. Background workspace file indexer
202. AST-aware code chunking (Tree-sitter)
203. NVIDIA embedding (`nemotron-3.5-embed-8b`) support
204. Local embedding model fallback (ONNX/Transformers.js)
205. Vector store (SQLite/LanceDB) in `.tkagent/`
206. Incremental re-indexing on file save
207. Semantic code search tool for the agent
208. Dependency graph / import resolution
209. Symbol definition & reference lookup
210. Context window budget manager (smart truncation)
211. Repo map / condensed file-tree summary
212. Index progress bar in status bar
213. Pause / resume / rebuild index commands
214. Exclude `node_modules`, `dist`, `build`, binaries
215. Max file size limit for indexing
216. Multi-root workspace indexing
217. Hybrid search (BM25 keyword + vector)
218. Reranking (`nvidia/nv-embedqa` / reranker)
219. Index cache persistence across reloads
220. Index stats view (files, chunks, size)
221. Branch-aware index switching
222. Test-file vs source-file tagging
223. README & docs prioritization
224. Recently-edited files boost in retrieval
225. Open-tabs boost in retrieval

## 10. Git & Source Control Integration (226–250)
226. AI commit message generator
227. Commit message style presets (Conventional Commits)
228. PR description generator from branch diff
229. AI code review of staged changes
230. AI code review of entire branch vs `main`
231. Merge conflict resolver UI
232. Explain git blame / commit history
233. Suggest `.gitignore` entries
234. Changelog generator from commits
235. Release notes generator
236. Pre-commit AI check warning
237. Find bugs in recent diff
238. Suggest tests for changed files
239. Branch name suggester from task
240. Stash & restore before risky agent runs
241. Auto-commit checkpoint option
242. Cherry-pick / rebase conflict assistant
243. Bisect helper
244. Submodule awareness
245. GitHub / GitLab PR link parser
246. Issue-to-plan generator
247. Code-owner / reviewer suggester
248. Dead-code detector in diff
249. Security-scan diff before commit
250. Undo last AI-created commit

## 11. Testing & Debugging (251–275)
251. Generate unit tests for active file/function
252. Detect test framework (Jest, Vitest, Pytest, Go test)
253. Run tests & parse pass/fail results
254. Auto-fix failing tests loop
255. Generate mock data & fixtures
256. Edge-case & boundary test suggester
257. E2E test generator (Playwright/Cypress)
258. Coverage gap analyzer
259. Stack-trace / error log explainer
260. Debug console integration
261. Suggest breakpoints for a bug
262. Variable-state analyzer
263. Performance bottleneck profiler hints
264. Memory-leak pattern detector
265. Race-condition detector
266. Flaky-test analyzer
267. Snapshot test updater
268. API contract test generator
269. Load-test script generator
270. Regression test checklist generator
271. Reproduce-bug script generator
272. Lint error batch fixer
273. TypeScript `tsc` error batch fixer
274. Build error analyzer & fixer
275. CI log paste & diagnose

## 12. Terminal & DevOps (276–300)
276. Natural language to shell command (`Ctrl+K` in terminal)
277. Explain terminal error output
278. PowerShell / Bash / Zsh / CMD awareness
279. Dockerfile generator & optimizer
280. `docker-compose.yml` generator
281. GitHub Actions / CI YAML generator
282. Kubernetes manifest helper
283. Nginx / reverse-proxy config helper
284. `.env.example` generator
285. Port conflict resolver (`netstat` / `lsof`)
286. Dependency update & vulnerability fixer
287. Package script explainer (`package.json`)
288. Makefile / Taskfile generator
289. Cron expression builder & explainer
290. SSH / deployment checklist helper
291. Database migration generator (SQL/Prisma)
292. Seed script generator
293. Log-file parser & summarizer
294. Curl-to-code converter (JS/Python)
295. Code-to-curl converter
296. Environment doctor check
297. Build-time optimization hints
298. Bundle-size analyzer hints
299. SSL/CORS error troubleshooter
300. Vercel / Netlify / Cloudflare deploy helper

## 13. Multi-Agent & Workflows (301–325)
301. Planner Agent + Coder Agent split
302. Reviewer Agent pass before final output
303. Subagent delegation for parallel file edits
304. Task checklist / progress tracker UI
305. Step-by-step execution pause/resume
306. Workflow templates (e.g. "Build CRUD", "Migrate API")
307. Background autonomous mode
308. Multi-model panel (compare 2 models side-by-side)
309. Consensus / verification pass
310. Custom workflow YAML/JSON runner
311. Loop-until-tests-pass mode
312. Refactoring pipeline across N files
313. Documentation generation pipeline
314. Codebase audit pipeline (security + perf + style)
315. Dependency upgrade pipeline
316. i18n / localization extraction pipeline
317. Accessibility (a11y) audit pipeline
318. Dead-code cleanup pipeline
319. API-to-SDK client generator pipeline
320. Schema-to-UI form generator pipeline
321. Subagent status & logs viewer
322. Cancel individual subagent
323. Budget/step cap per workflow
324. Save & replay workflows
325. Export workflow report

## 14. MCP & External Integrations (326–350)
326. MCP client (stdio transport)
327. MCP client (SSE / Streamable HTTP transport)
328. MCP server config UI (`mcp.json`)
329. Auto-discover MCP tools & resources
330. MCP tool approval & sandboxing
331. MCP server health & restart button
332. MCP resource `@` mention support
333. MCP prompt templates support
334. GitHub integration (issues, PRs, repos)
335. Linear / Jira ticket reader
336. Notion / Confluence docs reader
337. Figma design-to-code integration
338. PostgreSQL / SQLite schema inspector
339. Supabase / Firebase helper
340. Browser / Playwright preview tool
341. Screenshot-to-code workflow
342. Postman / OpenAPI spec importer
343. GraphQL schema introspector
344. Slack / Discord notification webhook
345. Custom REST webhook tool
346. OAuth / token manager for MCP
347. Per-workspace MCP enable/disable
348. MCP server log viewer
349. Marketplace / registry for MCP servers
350. Fallback when MCP server is offline

## 15. UI / UX & Accessibility (351–375)
351. Theme-native CSS variables (dark/light/high-contrast)
352. Custom brand logo & Activity Bar icon
353. Resizable sidebar & input box
354. Auto-growing textarea
355. Compact vs comfortable density mode
356. Font size & font family customization
357. Smooth auto-scroll with manual-scroll lock
358. Loading skeleton & typing indicator
359. Toast notifications for background completions
360. Sound alert option on task finish
361. Full-screen / editor-tab chat mode
362. Pop-out chat into separate window
363. Keyboard-only navigation (ARIA roles, tabindex)
364. Screen-reader announcements for new replies
365. High-contrast focus rings
366. Collapsible tool-call & skill drawers
367. Drag-and-drop files from Explorer into chat
368. Drag-and-drop images into chat
369. Quick-action chips (`Explain`, `Fix`, `Refactor`)
370. Status bar item (model, RPM, skills count)
371. Welcome / onboarding walkthrough
372. Interactive settings UI inside webview
373. Localization (i18n) support
374. RTL text support
375. Zero-flicker virtualized message list for long chats

## 16. Performance & Reliability (376–400)
376. `esbuild` / `webpack` bundling for fast activation
377. Lazy activation (`onView` / `onCommand`)
378. Sub-50ms extension startup time
379. Webview state serialization (`getState`/`setState`)
380. Debounced file-watcher events
381. Worker threads for AST / indexing
382. Streaming JSON parser for partial tool calls
383. Connection keep-alive / pooling
384. Graceful offline error handling
385. Memory-leak prevention (dispose all listeners)
386. Bounded chat history size in `globalState`
387. Bounded terminal output buffer
388. Chunked file reading for large files
389. CancellationToken support on all VS Code APIs
390. Backpressure handling on fast SSE streams
391. Crash recovery (restore unsent input)
392. Diagnostic / health-check command
393. Verbose debug output channel (`OutputChannel`)
394. Performance timing logs
395. Automatic cleanup of old temp/checkpoint files
396. Throttled UI re-renders (60fps `requestAnimationFrame`)
397. Small VSIX package size (<2 MB)
398. Zero blocking synchronous I/O on extension host
399. Graceful degradation when `git` or `rg` is missing
400. Deterministic state machine for chat turns

## 17. Configuration & Extensibility (401–425)
401. VS Code `contributes.configuration` schema
402. Workspace-level `.vscode/settings.json` overrides
403. Profile export / import (settings + skills + prompts)
404. Custom keybindings (`package.json` `keybindings`)
405. Custom command palette entries
406. Public Extension API (`exports` for other extensions)
407. Plugin hooks (`beforeSend`, `afterResponse`, `beforeEdit`)
408. Custom tool registration API
409. Custom theme / accent color setting
410. Proxy & custom endpoint configuration
411. Ignored paths glob configuration
412. Max context tokens configuration
413. Auto-approve rules configuration
414. Default language / framework hints
415. Feature flags for experimental features
416. Reset-to-defaults command
417. Settings sync compatibility
418. Remote SSH / WSL / DevContainer compatibility
419. VS Code Web (`vscode.dev`) compatibility layer
420. Antigravity IDE compatibility layer
421. Cursor / Windsurf compatibility
422. CLI companion (`tk-agent` CLI)
423. Headless / CI mode
424. Custom system-prompt prefix/suffix
425. Per-language model overrides

## 18. Language & Framework Intelligence (426–450)
426. TypeScript / JavaScript project awareness
427. Python (`venv`, `pyproject.toml`, `pytest`) awareness
428. React / Next.js component & hook patterns
429. Vue / Svelte / Astro awareness
430. Tailwind CSS class helper
431. HTML/CSS responsive layout helper
432. Rust (`Cargo.toml`, `clippy`) awareness
433. Go (`go.mod`, `go test`) awareness
434. Java / Spring Boot / Maven / Gradle awareness
435. C# / .NET awareness
436. C / C++ / CMake awareness
437. Mobile (React Native / Flutter / Android) awareness
438. SQL / Postgres / Supabase awareness
439. GraphQL / REST / gRPC awareness
440. Regex / Cron / Bash / PowerShell awareness
441. LaTeX academic report helper
442. Jupyter Notebook (`.ipynb`) cell support
443. Markdown / MDX documentation helper
444. Monorepo (Turborepo / Nx / pnpm) awareness
445. Browser extension manifest awareness

## 19. Documentation, Onboarding & Collaboration (451–475)
451. Interactive "Getting Started" walkthrough
452. Built-in API key setup wizard
453. Sample prompts for first-time users
454. Inline tooltips & keyboard shortcut hints
455. Comprehensive `README.md` with GIFs/screenshots
456. `CHANGELOG.md` following Keep a Changelog
457. Architecture & contributor guide (`CONTRIBUTING.md`)
458. Issue & PR templates
459. Shareable conversation links / gists
460. Export code review as Markdown report
461. Team prompt/skill pack sharing
462. Onboarding checklist in sidebar
463. "What's New" modal on version update
464. Quick-link to NVIDIA NIM dashboard
465. Feedback / bug-report command (pre-filled system info)
466. Video/docs links for each feature
467. FAQ & troubleshooting guide
468. Rate-limit & 503 explanation banner
469. Keyboard shortcut cheat-sheet modal
470. Live demo workspace generator
471. Code-tour / walkthrough generator
472. Architecture diagram generator (Mermaid)
473. API documentation generator (OpenAPI/JSDoc)
474. README generator for any repo
475. Release announcement generator

## 20. Testing, Packaging & Release (476–500)
476. TypeScript strict mode (`strict: true`)
477. ESLint + Prettier formatting
478. Unit tests (Vitest/Mocha) for agent, skills, tools
479. Mocked NVIDIA API tests
480. Integration tests (`@vscode/test-electron`)
481. Webview UI tests (Playwright)
482. `.vscodeignore` to exclude `src/`, tests, maps
483. `esbuild` production bundle
484. Source maps for debugging
485. Semantic versioning (`semver`)
486. Automated VSIX packaging (`vsce package`)
487. GitHub Actions CI (lint + test + build)
488. Automated GitHub Releases with `.vsix` artifact
489. VS Code Marketplace publishing (`vsce publish`)
490. Open VSX Registry publishing (`ovsx publish`)
491. Extension icon (128x128 PNG) for Marketplace
492. Marketplace badges & categories
493. Automated dependency updates (Dependabot)
494. Security audit (`npm audit`) in CI
495. License file (`MIT` / `Apache-2.0`)
496. Cross-platform testing (Windows, macOS, Linux)
497. Backward-compatibility tests for `globalState`
498. Telemetry-free verification test
499. Bundle-size budget check in CI
500. Post-release smoke test checklist
