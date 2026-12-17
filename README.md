# TharunPilot (`Tharun`)

**A lightweight, Antigravity-style AI coding agent for VS Code & Antigravity IDE**, supporting multiple LLM providers with streaming tool execution, multimodal image/file attachments, and dynamic `SKILL.md` skill loading.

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

## Configuration

| Setting | Default | Description |
| :--- | :--- | :--- |
| `nvidiaAgent.defaultModel` | `"qwen/qwen4-35b-a3b"` | Default model ID |
| `nvidiaAgent.autocompleteEnabled` | `true` | Enable inline ghost-text autocomplete |
| `nvidiaAgent.autocompleteModel` | `"qwen/qwen4-35b-a3b"` | Model ID for inline autocomplete |
| `nvidiaAgent.autoApproveTools` | `true` | Automatically approve `write_file`, `edit_file`, and `run_command` |
| `nvidiaAgent.temperature` | `0.2` | Sampling temperature (`0` = deterministic, `1` = creative) |
| `nvidiaAgent.skillsPaths` | `["~/.gemini/config/skills", "~/.agents/skills", "~/.gemini/antigravity/builtin/skills"]` | Directories to scan for `SKILL.md` files |

---

## License

MIT — see [LICENSE.txt](LICENSE.txt).
