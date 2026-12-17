<div align="center">
  <img src="media/icon.png" alt="TharunPilot Icon" width="72" />
  <h1>TharunPilot (Tharun)</h1>
</div>

[![Open VSX Version](https://img.shields.io/open-vsx/v/Tharun4743/tharun?color=2563EB&label=Open%20VSX)](https://open-vsx.org/extension/Tharun4743/tharun)
[![Open VSX Downloads](https://img.shields.io/open-vsx/dt/Tharun4743/tharun?color=10B981&label=Downloads)](https://open-vsx.org/extension/Tharun4743/tharun)
[![GitHub Stars](https://img.shields.io/github/stars/Tharun4743/TharunPilot?style=flat&color=0F172A)](https://github.com/Tharun4743/TharunPilot)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE.txt)

**A lightweight, Antigravity-style AI coding agent for VS Code & Antigravity IDE**, supporting multiple LLM providers with streaming tool execution, multimodal image/file attachments, and dynamic `SKILL.md` skill loading.

- **VS Code Marketplace:** https://marketplace.visualstudio.com/items?itemName=Tharun4743.tharun
- **Open VSX:** https://open-vsx.org/extension/Tharun4743/tharun
- **Repository:** https://github.com/Tharun4743/TharunPilot

---

## Key Features

- **Antigravity-Style Chat & Live Activity:** Minimal `#090909` dark UI, streaming responses, syntax-highlighted code blocks with Copy/Insert/Diff, and collapsible `Worked for Xs` tool execution timelines.
- **Multimodal Attachments:** Attach screenshots/images (`Ctrl+V` paste, drag-and-drop, or `+` → Upload Image) and workspace context (`Active File`, `Problems`, `Terminal`) with individual `×` removal.
- **File Review & Checkpoints:** Native `vscode.diff` **Review**, **Accept all** / **Reject all** pending changes bar, and per-turn **Undo at this point**.
- **`@` Mentions & `/` Skills:** Type `@` for `@file`, `@folder`, `@git`, `@terminal`, `@output`, `@web`, or `/` for built-in commands and auto-discovered `SKILL.md` skills (persisted across reloads).
- **Editor Intelligence:** Inline ghost-text autocomplete, `Ctrl+I` inline diff edits, `Ctrl+L` explain selection, diagnostics Quick Fixes, and Conventional Commit generation.
- **Multi-Key Load Balancing & Secure Credentials:** Store one or multiple API keys (comma- or newline-separated) in VS Code `SecretStorage` with automatic round-robin load balancing and masked status display.

---

## Quick Start

1. Press **`Ctrl+Alt+T`** (`Cmd+Alt+T` on macOS) or click the **Tharun** icon in the Activity Bar.
2. Open **`⋯` → API Key** (or run **`Tharun: Set API Key`** from the Command Palette) and save your API key(s).
3. Pick a model from the composer dropdown and start chatting.

---

## Commands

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

---

## Keyboard Shortcuts

| Shortcut (Windows/Linux) | Shortcut (macOS) | Action |
| :--- | :--- | :--- |
| `Ctrl+Alt+T` | `Cmd+Alt+T` | Open / Focus **Tharun** |
| `Ctrl+I` | `Cmd+I` | Inline Edit (`vscode.diff`) |
| `Ctrl+L` | `Cmd+L` | Explain Selection |

---

## Support & Feedback

- ⭐ **Star the repo** on [GitHub](https://github.com/Tharun4743/TharunPilot) if TharunPilot helps your workflow
- 📝 **Leave a review** on [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=Tharun4743.tharun) or [Open VSX](https://open-vsx.org/extension/Tharun4743/tharun)
- 🐛 **Report bugs or request features** in [GitHub Issues](https://github.com/Tharun4743/TharunPilot/issues)
- 💖 **Sponsor** at [GitHub Sponsors](https://github.com/sponsors/Tharun4743)

---

## License

MIT — see [LICENSE.txt](LICENSE.txt).
