# Tharun

[![Open VSX Version](https://img.shields.io/open-vsx/v/Tharun4743/tharun?color=76b900&label=Open%20VSX)](https://open-vsx.org/extension/Tharun4743/tharun)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/Tharun4743/TharunPilot/blob/main/LICENSE)

**Tharun** is a fast, lightweight AI coding agent for **VS Code** and **Antigravity IDE** that works with **any OpenAI compatible API** and your configured **Antigravity `SKILL.md` skills**.

* **Open VSX Marketplace:** https://open-vsx.org/extension/Tharun4743/tharun
* **GitHub Repository:** https://github.com/Tharun4743/TharunPilot
* **Sponsor:** https://github.com/sponsors/Tharun4743

---

## Features

| Category | Capabilities |
| :--- | :--- |
| **Chat & Streaming** | SSE token streaming, Markdown + syntax highlighted code blocks (`Copy`, `Insert`, `Diff`), `Stop` button, multi session history, `Export` to Markdown |
| **Inline Editor** | Debounced ghost text autocomplete (`Tab` to accept), `Ctrl+I` inline edit with `vscode.diff` preview, `Ctrl+L` send selection |
| **Context Mentions** | `@file`, `@folder`, `@git`, `@web`, `+ Active File`, and `+ Problems` diagnostics |
| **Agent Tools** | `list_files`, `find_by_name`, `grep_search`, `read_file` (with secret guard), `write_file`, `edit_file`, `delete_file`, `run_command` (`isDaemon`), `manage_task` |
| **Skills & Workflows** | Auto discovers `SKILL.md` skills, slash commands (`/explain`, `/fix`, `/test`, `/commit`), `.tkagentrules` / `.cursorrules`, Planner → Coder → Reviewer loop |
| **Safety & Control** | Safe Mode (`tharun.autoApproveTools`), destructive command guard, 1 click `Undo` from pre edit snapshots |

---

## Installation

### From Open VSX (Antigravity IDE / VSCodium)
Search for **`Tharun4743.tharun`** in the Extensions panel (`Ctrl+Shift+X`) and click **Install**, or visit:
https://open-vsx.org/extension/Tharun4743/tharun

### From VSIX
1. Download `tharun.vsix` from the repository.
2. Open Extensions (`Ctrl+Shift+X`) → `...` → **Install from VSIX...** → select `tharun.vsix`.

---

## Quick Start

1. Click the **Tharun** icon in the Activity Bar.
2. Click **Key** and enter your API key (OpenAI, Gemini, Anthropic, Ollama, or any OpenAI compatible endpoint).
3. Select a model and start coding.

---

## Keyboard Shortcuts & Commands

* `Ctrl+L` (`Cmd+L` on Mac): **Tharun: Explain Selection**
* `Ctrl+I` (`Cmd+I` on Mac): **Tharun: Inline Edit**
* `/explain`, `/fix`, `/test`, `/commit`: Built in slash commands

---

## License

MIT License — see [LICENSE](LICENSE) for details.
