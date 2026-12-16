# Tharun

> **Fast, lightweight AI coding agent for VS Code & Antigravity IDE**, powered by **NVIDIA NIM** and your configured **Antigravity `SKILL.md` skills**.

---

## Highlights

| Feature | Description |
| :--- | :--- |
| **SSE Token Streaming** | Real time word by word responses with Stop/Abort support |
| **Antigravity Skills** | Auto discovers `SKILL.md` skills from `~/.gemini/config/skills`, `~/.agents/skills`, and plugins |
| **Inline Autocomplete** | Debounced ghost text FIM completions (`Tab` to accept) |
| **Inline Edit (`Ctrl+I`)** | Edit selected code in place with side by side `vscode.diff` preview |
| **Context Mentions** | `@file`, `@folder`, `@git`, `@web`, `+ Active File`, and `+ Problems` |
| **Workspace Agent Tools** | `list_files`, `find_by_name`, `grep_search`, `read_file`, `write_file`, `edit_file`, `delete_file`, `run_command` (`isDaemon`), `manage_task` |
| **Multi Agent & Security** | Planner → Coder → Reviewer workflow, Safe Mode (`autoApproveTools`), secret guard, and 1 click `Undo` |
| **Git & Testing** | AI Commit Message Generator in Source Control and test auto fix runner |

---

## Quick Start

1. Open the **Tharun** sidebar from the Activity Bar.
2. Click **Key** and paste your NVIDIA NIM API key (`nvapi-...` from `build.nvidia.com`).
3. Pick a model (e.g. `qwen/qwen4-35b-a3b` or `nvidia/nemotron-3.5-lightning-30b-a3b`) and start coding.

## Keyboard Shortcuts

* `Ctrl+L` (`Cmd+L` on Mac): Send selection to **Tharun**
* `Ctrl+I` (`Cmd+I` on Mac): Inline edit with diff preview
* `/explain`, `/fix`, `/test`, `/commit`: Built in slash commands
