<div align="center">
  <img src="media/icon.png" alt="TharunPilot Icon" width="80" />
  <h1>TharunPilot</h1>
  <p><strong>A lightweight, Antigravity-style AI coding agent for VS Code &amp; Antigravity IDE</strong></p>
</div>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=Tharun4743.tharun"><img src="https://img.shields.io/badge/VS%20Code%20Marketplace-v1.0.42-2563EB" alt="Marketplace Version" /></a>
  <a href="https://open-vsx.org/extension/Tharun4743/tharun"><img src="https://img.shields.io/open-vsx/dt/Tharun4743/tharun?color=10B981&label=Downloads" alt="Downloads" /></a>
  <a href="https://open-vsx.org/extension/Tharun4743/tharun"><img src="https://img.shields.io/open-vsx/v/Tharun4743/tharun?color=8B5CF6&label=Open%20VSX" alt="Open VSX" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Tharun4743/TharunPilot/main/media/screenshot.png" alt="TharunPilot in action — AI agent chat panel with tool timeline, mode switcher, and live streaming" width="100%" />
</p>

---

## ✨ Why TharunPilot?

TharunPilot is **not just another chat sidebar** — it's a real coding agent that works *inside* your project. It reads files, edits code, runs terminal commands, and shows you exactly what it's doing through a clean tool timeline with **approval cards** before anything touches your code.

- 🤖 **Agent Modes** — Chat / Plan / Act / Review, each with distinct behavior
- 🛡️ **Approval Cards with Risk Badges** — Allow once / Always allow / Deny, right in the chat
- 🎨 **Theme-Aware UI** — Uses native VS Code theme variables; looks perfect in dark *and* light mode
- 📄 **Real Markdown + Syntax Highlighting** — Powered by marked + highlight.js, XSS-safe rendering
- ⚡ **Live Streaming** — Rendered markdown streams in real time with a "Jump to latest ↓" pill
- 🔌 **Any OpenAI-Compatible API** — NVIDIA NIM, Groq, OpenRouter, local Ollama, and more
- 🧠 **Antigravity `SKILL.md` Support** — Auto-discovers and loads skills from your configured directories

---

## 🚀 Key Features

### 🤖 Agent Modes
Switch between **Chat** (conversation), **Plan** (read-only architecture discussion), **Act** (full tool execution), and **Review** (code analysis) — the mode switcher changes actual agent behavior, not just the UI.

### 🛡️ Safe & Transparent Tool Execution
Every file write, edit, and terminal command appears as a rich timeline card with icons, live command output, and mini-diffs. Approve with **risk badges** (🟢 safe / 🟡 caution / 🔴 destructive) or let `autoApproveTools` run freely.

### 📎 Multimodal Context
- Attach screenshots/images via `Ctrl+V` paste, drag-and-drop, or `+` → Upload Image
- Workspace context with `@` mentions: `@file`, `@folder`, `@git`, `@terminal`, `@output`, `@web`
- Real fuzzy `@file` search with instant results

### 📝 File Review & Checkpoints
Native `vscode.diff` **Review**, **Accept all** / **Reject all** pending changes bar, `Ctrl+I` inline diff edits, and per-turn **Undo at this point**.

### 💬 Session Management
Auto-generated session titles, pin / rename / delete, and full-text search across all your conversations.

### ⌨️ Editor Intelligence
- Inline ghost-text autocomplete
- `Ctrl+I` inline diff edits
- `Ctrl+L` explain selection
- Diagnostics Quick Fixes
- Conventional Commit message generation

### 🔑 Multi-Key Load Balancing & Secure Credentials
Store one or multiple API keys (comma- or newline-separated) in VS Code `SecretStorage` with automatic round-robin load balancing and masked status display.

### 📊 Live Status Bar
Merged model + usage indicator showing active model, RPM, and token counts at a glance.

---

## 📦 Quick Start

1. Press **`Ctrl+Alt+T`** (`Cmd+Alt+T` on macOS) or click the **Tharun** icon in the Activity Bar.
2. Open **`⋯` → API Key** (or run **`Tharun: Set API Key`** from the Command Palette) and save your API key(s).
3. Pick a model from the composer dropdown, choose your mode, and start chatting.

---

## ⚙️ Commands

| Command | Description |
| :--- | :--- |
| `Tharun: Set API Key` | Save one or more API keys securely in `SecretStorage` |
| `Tharun: Select Model` | Pick the active model |
| `Tharun: Refresh Antigravity Skills` | Re-scan `SKILL.md` directories |
| `Tharun: Explain Selection` | Explain the currently selected code |
| `Tharun: Fix / Refactor Selection` | Fix or refactor the selected code |
| `Tharun: Generate Commit Message` | Generate a commit message in Source Control |
| `Tharun: Inline Edit (Ctrl+I)` | Edit code inline with a diff preview |
| `Tharun: Ask in Editor` | Ask a question directly from the editor |
| `Tharun: Open Chat (Ctrl+Alt+T)` | Open / focus the Tharun agent panel |

---

## ⌨️ Keyboard Shortcuts

| Shortcut (Windows/Linux) | Shortcut (macOS) | Action |
| :--- | :--- | :--- |
| `Ctrl+Alt+T` | `Cmd+Alt+T` | Open / Focus **Tharun** |
| `Ctrl+I` | `Cmd+I` | Inline Edit (`vscode.diff`) |
| `Ctrl+L` | `Cmd+L` | Explain Selection |

---

## 🔧 Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `tharun.defaultModel` | `qwen/qwen4-35b-a3b` | Default model ID |
| `tharun.autocompleteEnabled` | `true` | Enable inline ghost-text autocomplete |
| `tharun.autocompleteModel` | `qwen/qwen4-35b-a3b` | Model for inline autocomplete |
| `tharun.autoApproveTools` | `false` | Auto-approve file writes and commands |
| `tharun.temperature` | `0.2` | Sampling temperature (0 = deterministic, 1 = creative) |
| `tharun.skillsPaths` | `~/.gemini/config/skills`, ... | Directories to scan for `SKILL.md` files |

---

## 🗺️ Roadmap

- [ ] Semantic codebase search (`@codebase` with embeddings)
- [ ] MCP server support (external tool providers)
- [ ] Git suite: `/review`, PR description generator, changelog
- [ ] Test loop: generate → run → auto-fix → re-run
- [ ] Checkpoint persistence with time-travel timeline
- [ ] Prompt library (`.tharun/prompts/*.md`)

See the [CHANGELOG](CHANGELOG.md) for release history.

---

## 🤝 Support & Feedback

- ⭐ **Star the repo** on [GitHub](https://github.com/Tharun4743/TharunPilot) if TharunPilot helps your workflow
- 📝 **Leave a review** on [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=Tharun4743.tharun) or [Open VSX](https://open-vsx.org/extension/Tharun4743/tharun)
- 🐛 **Report bugs or request features** in [GitHub Issues](https://github.com/Tharun4743/TharunPilot/issues)
- 💖 **Sponsor** at [GitHub Sponsors](https://github.com/sponsors/Tharun4743)

---

## 📄 License

MIT — see [LICENSE](LICENSE).