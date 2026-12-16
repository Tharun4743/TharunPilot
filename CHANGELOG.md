# Changelog

All notable changes to **Tharun** are documented in this file.

## [1.0.4] - 2026-12-16
### Added
* **Core Chat & Streaming:** SSE token streaming, Markdown + syntax highlighted code blocks (`Copy`, `Insert`, `Diff`), `Stop` button, multi session chat history (`+ New`, switch, delete), `Export` to Markdown, and `globalState` persistence.
* **Editor & Git:** Debounced ghost text inline autocomplete (`Tab` to accept), `Ctrl+L` & right click **Explain** / **Fix Selection**, `Ctrl+I` inline edit with `vscode.diff` preview, Quick Fix lightbulb (`Fix with Tharun`), and AI Git Commit Message Generator.
* **Context & Tools:** `@file`, `@folder`, `@git`, `@web`, `+ Active File`, `+ Problems`, `list_files`, `find_by_name`, `grep_search`, `read_file` (with secret guard), `write_file`, `edit_file`, `delete_file`, `run_command` (`isDaemon`), and `manage_task`.
* **Multi Agent, Security & Skills:** Planner → Coder → Reviewer workflow, Antigravity `SKILL.md` auto discovery, slash commands (`/explain`, `/fix`, `/test`, `/commit`), `.tkagentrules` / `.cursorrules`, Safe Mode (`tharun.autoApproveTools`), 1 click `Undo`, and `tharun.temperature` setting.
