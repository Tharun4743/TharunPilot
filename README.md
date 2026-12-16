# TK Agent — NVIDIA NIM & Antigravity Skills Extension

A fast, lightweight AI coding assistant for **VS Code** and **Antigravity IDE**, powered by **NVIDIA NIM** (`integrate.api.nvidia.com`) and your configured **Antigravity `SKILL.md` skills**.

## Features
- **SSE Token Streaming:** Real-time word-by-word responses.
- **Antigravity Skills Integration:** Auto-discovers `SKILL.md` files from `~/.gemini/config/skills`, `~/.agents/skills`, `~/.gemini/antigravity/builtin/skills`, and plugins.
- **Inline Ghost-Text Autocomplete:** Debounced FIM completions (`nvidiaAgent.autocompleteEnabled`, `nvidiaAgent.autocompleteModel`).
- **Workspace Agent Tools:** `list_files`, `find_by_name`, `grep_search`, `read_file` (with secret/PII guard), `write_file`, `edit_file`, and `run_command` (with destructive command guard).
- **IDE Interactions:** `Ctrl+L` / right-click **Explain** & **Fix Selection**, **Quick-Fix Lightbulb** (`Fix with TK Agent`), **Side-by-Side Diff** (`vscode.diff`), **AI Git Commit Message Generator**, **Multi-Session Chat History**, **Export to Markdown**, and **40 RPM Rate-Limit Counter**.
- **Project Rules:** Auto-loads `.tkagentrules` or `.cursorrules` from the workspace root.

## Install
1. Download `nvidia-agent-extension.vsix` from Releases (or build with `npm run compile`).
2. In VS Code / Antigravity IDE: `Ctrl+Shift+X` → `...` → **Install from VSIX...**.
3. Click **Key** in the **TK Agent** sidebar to enter your `nvapi-...` key.
