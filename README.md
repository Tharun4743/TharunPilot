<div align="center">
  <img src="media/icon.png" alt="TharunPilot Icon" width="84" />
  <h1>TharunPilot (Tharun AI Coding Agent)</h1>
  <p><b>A lightweight, agentic AI coding assistant for VS Code &amp; Antigravity IDE with streaming tool execution, inline ghost-text autocomplete, and dynamic <code>SKILL.md</code> skill loading.</b></p>
  <p>
    <a href="https://open-vsx.org/extension/Tharun4743/tharun"><img src="https://img.shields.io/open-vsx/v/Tharun4743/tharun?color=76b900&label=Open%20VSX&style=flat-square" alt="Open VSX Version" /></a>
    <a href="https://github.com/Tharun4743/TharunPilot"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" /></a>
    <a href="https://code.visualstudio.com/"><img src="https://img.shields.io/badge/VS_Code_API-%5E1.85.0-007ACC?style=flat-square&logo=visualstudiocode&logoColor=white" alt="VS Code API" /></a>
    <a href="https://github.com/Tharun4743/TharunPilot/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License: MIT" /></a>
  </p>
  <p>
    <a href="https://open-vsx.org/extension/Tharun4743/tharun"><b>Live Marketplace Listing (Open VSX)</b></a> ·
    <a href="https://github.com/Tharun4743/TharunPilot"><b>Source Repository</b></a>
  </p>
</div>

---

## Visual Preview

TharunPilot integrates directly into the VS Code / Antigravity Activity Bar as a dedicated Webview sidebar paired with editor-level inline completions, diff previews, diagnostics Quick Fixes, and SCM commit generation:

```mermaid
flowchart LR
    UI["VS Code Webview & Editor Hooks<br/>(Chat, Ctrl+I Diff, Ghost Text, SCM)"] --> Core["Agent Loop & Orchestrator<br/>(src/agent.ts, src/orchestrator.ts)"]
    Core --> Skills["Antigravity SKILL.md Loader<br/>& Project Rules (.tkagentrules / .cursorrules)"]
    Core --> Context["Context Providers<br/>(@file, @folder, @git, @web, Diagnostics)"]
    Core --> Tools["Sandboxed Workspace Tools<br/>(File I/O, grep_search, Daemon Terminal, 1-Click Undo)"]
    Core --> LLM["NVIDIA NIM & OpenAI-Compatible APIs<br/>(Streaming SSE + Embeddings Indexer)"]
    Core --> MCP["Stdio JSON-RPC MCP Client<br/>(src/mcpClient.ts)"]
```

---

## Existing Solutions & Critical Gaps

- **Vendor-Locked & Cloud-Only Coding Assistants**: Most mainstream IDE assistants tie developers to a single proprietary model backend, preventing seamless switching between NVIDIA NIM, OpenAI, Anthropic, Gemini, or local Ollama endpoints.
- **Lack of Workspace Confinement & Undo Safety**: Many agentic extensions execute file writes or shell commands without strict workspace path confinement, pre-edit file snapshots for 1-click rollback, or interactive approval gates.
- **Disconnected Skill & Context Ecosystems**: Standard extensions rarely support dynamic SKILL.md discovery, project-level .tkagentrules / .cursorrules loading, or unified @file, @folder, @git, @web, and diagnostics context injection alongside stdio MCP servers.

---

## Proposed Solution

TharunPilot provides a lightweight, extensible VS Code and Antigravity IDE extension that unifies streaming agentic chat, inline ghost-text autocomplete, Ctrl+I diff edits, and multi-stage orchestration (Planner → Coder → Reviewer) in a single TypeScript extension. It pairs workspace-confined tool execution and 1-click Undo snapshots with SecretStorage-backed API key management, dynamic SKILL.md loading, semantic workspace indexing, and a stdio JSON-RPC 2.0 MCP client.

---

## Technical Approach & System Architecture

TharunPilot separates IDE UI hooks from the core agent loop, context/skill resolution, sandboxed tool execution, and multi-provider LLM streaming:

`mermaid
flowchart TD
    IDE["VS Code & Antigravity IDE (Webview, Ghost Text, Ctrl+I Diff, SCM)"] --> Ext["Extension Host (src/extension.ts)"]
    Ext --> Agent["Agent Loop & Orchestrator (src/agent.ts, src/orchestrator.ts)"]
    Agent --> Ctx["Context & Rules (src/contextProviders.ts, src/skillsLoader.ts)"]
    Agent --> Tools["Sandboxed Tools & Terminal (src/terminalManager.ts, src/security.ts)"]
    Agent --> Index["Semantic Indexer & Test Runner (src/indexer.ts, src/testRunner.ts)"]
    Agent --> Providers["Multi-Provider SSE & Embeddings (src/providers.ts)"]
    Agent --> MCP["Stdio JSON-RPC 2.0 MCP Client (src/mcpClient.ts)"]
`

---

## Impact

- **Published & Accessible**: Distributed on the Open VSX Registry (Tharun4743.tharun), bringing agentic coding, inline completions, and diff-based editing to both VS Code and Antigravity IDE users.
- **Safer Autonomous Workflows**: Combines SecretStorage credential isolation, token redaction (
vapi-, sk-, ghp_), destructive-command blocking, and pre-edit snapshots so developers can iterate rapidly with 1-click rollback.
- **Provider & Ecosystem Flexibility**: Eliminates single-vendor lock-in by supporting NVIDIA NIM, OpenAI, Anthropic, Gemini, and Ollama alongside Antigravity SKILL.md skills and MCP servers.

---

## Key Features

- **Streaming Agentic Chat & Multi-Session History**: Delivers real-time SSE token streaming in a sidebar Webview with syntax-highlighted code block actions (`Copy`, `Insert`, `Diff`), request cancellation (`Stop`), Markdown chat export, and persistent multi-session storage via `globalState` (`src/extension.ts`, `src/agent.ts`).
- **Sandboxed Workspace Tools & Background Terminal**: Executes `list_files`, `read_file`, `write_file`, `edit_file`, `grep_search`, daemon-capable `run_command`, and `manage_task` (`list`, `status`, `send_input`, `kill`), backed by workspace path confinement and pre-edit file snapshots for 1-click Undo (`src/agent.ts`, `src/terminalManager.ts`).
- **Inline Autocomplete, Diff Edits & Git Assistance**: Provides debounced ghost-text completions (`src/autocomplete.ts`), `Ctrl+I` inline code edits with side-by-side `vscode.diff` previews (`src/inlineEdit.ts`), `Ctrl+L` selection explanations, Quick Fix diagnostic actions, and Conventional Commit message generation (`src/extension.ts`, `src/gitAssistant.ts`).
- **Antigravity Skills, Rules & Context Mentions**: Auto-discovers `SKILL.md` definitions across `~/.gemini/config/skills`, `~/.agents/skills`, `~/.gemini/antigravity/builtin/skills`, and plugin skill directories (`src/skillsLoader.ts`), loads `.tkagentrules` / `.cursorrules`, and resolves `@file`, `@folder`, `@git`, `@web`, active editor selections, and workspace diagnostics (`src/contextProviders.ts`).
- **Multi-Stage Orchestration, Semantic Indexing & MCP Support**: Includes a `Planner → Coder → Reviewer` workflow runner (`src/orchestrator.ts`), cosine-similarity workspace chunk search via NVIDIA embeddings (`src/indexer.ts`), automated test runner/fixer (`src/testRunner.ts`), and a stdio JSON-RPC 2.0 MCP client (`src/mcpClient.ts`).
- **Security Guardrails & Secret Protection**: Stores API keys in VS Code `SecretStorage`, redacts `nvapi-`, `sk-`, and `ghp_` tokens (`src/security.ts`), blocks destructive shell commands, respects `.tkagentignore`, and supports interactive tool approval prompts when `autoApproveTools` is disabled.

---

## Tech Stack

| Layer | Technologies & Modules |
| :--- | :--- |
| **Language & Runtime** | TypeScript `^5.3.3` (`ES2022`, strict mode), Node.js 20, CommonJS |
| **IDE Integration** | VS Code Extension API (`^1.85.0`), WebviewViewProvider, InlineCompletionItemProvider, CodeActionsProvider, `SecretStorage` |
| **AI & Model Providers** | NVIDIA NIM API (`/chat/completions`, `/models`, `/embeddings`), OpenAI-compatible provider registry (`nvidia`, `openai`, `anthropic`, `gemini`, `ollama` in `src/providers.ts`) |
| **Agent & Extensibility** | Tool-calling Agent Loop, Planner/Coder/Reviewer Orchestrator, Antigravity `SKILL.md` Loader, Stdio JSON-RPC 2.0 MCP Client |
| **Build & Packaging** | `tsc`, `esbuild`, Open VSX Registry (`Tharun4743.tharun`) |

---

## Author & Links

<table border="0" itemscope itemtype="https://schema.org/Person">
  <tr>
    <td width="130" align="center" valign="middle">
      <img src="https://github.com/Tharun4743.png" width="105" style="border-radius: 6px;" alt="Tharunkumar K — Full Stack Developer & AI Systems Engineer at V.S.B. Engineering College" title="Tharunkumar K — V.S.B. Engineering College (VSBEC)" itemprop="image" />
    </td>
    <td>
      <h3 itemprop="name">Tharunkumar K</h3>
      <p>
        <b itemprop="jobTitle">Full-Stack Systems Engineer &amp; AI/ML Developer</b> | <b>V.S.B. Engineering College (VSBEC)</b><br/>
        🎓 <b>B.Tech in Information Technology</b> — <b>V.S.B. Engineering College, Karur</b> (Batch 2024–2028)<br/>
        💼 <b>Full-Stack Engineering Intern</b> — <b>Neura Global</b> (Certificate ID: <code>NG/SIP/2026/015</code>) · <b>Software Intern</b> — <b>Infosys Springboard</b><br/>
        🏆 <b>1st Place Winner</b> — <b>Code Thugs 2K26</b> | 🥉 <b>3rd Prize</b> — <b>Neural Minds AI/ML Hackathon</b><br/>
        🇮🇳 <b>National Finalist</b> — <b>Odoo × NMIT 2026 &amp; India Innovates 2026</b> | 🚀 <b>SIH 2025 &amp; 2026 Top 50 Nominee</b>
      </p>
      <p>
        🚀 <b>Flagship Engineering Systems:</b><br/>
        • ⚡ <b>GOAT Code Editor (GOAT-CE)</b> — Real-Time Collaborative Web IDE, WebRTC Voice Mesh &amp; AI &nbsp;<a href="https://github.com/Tharun4743/GOAT-CE"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>&nbsp;<a href="https://goatcode-editor.onrender.com"><img src="https://img.shields.io/badge/Live_Demo-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo" /></a><br/>
        • 🏛️ <b>VSBEC IT Vault (TaskManager)</b> — Institutional Task Governance, Coding Sandbox &amp; LeetCode/GitHub Sync &nbsp;<a href="https://github.com/Tharun4743/taskmanager"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>&nbsp;<a href="https://taskmanagervsbec.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo" /></a><br/>
        <a href="https://tharunkumark4743.netlify.app/"><img src="https://img.shields.io/badge/Portfolio-0284c7?style=flat-square&logo=googlechrome&logoColor=white" alt="Portfolio" /></a>&nbsp;
        <a href="https://github.com/Tharun4743"><img src="https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub" /></a>&nbsp;
        <a href="https://www.linkedin.com/in/tharunkumark4743"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>&nbsp;
        <a href="https://leetcode.com/u/Tharunkumar__K/"><img src="https://img.shields.io/badge/LeetCode-FFA116?style=flat-square&logo=leetcode&logoColor=white" alt="LeetCode" /></a>&nbsp;
        <a href="mailto:tharunkumark42007@gmail.com"><img src="https://img.shields.io/badge/Email-EA4335?style=flat-square&logo=gmail&logoColor=white" alt="Email" /></a>
      </p>
    </td>
  </tr>
</table>

---

## License

Licensed under the **MIT License** — see [LICENSE](LICENSE) for full details.

<!--
SEO & Recruiter Metadata:
Project: TharunPilot (Tharun AI Coding Agent Extension)
Author: Tharunkumar K | B.Tech IT, V.S.B. Engineering College (VSBEC), Karur
Category: AI Developer Tools, VS Code Extension, Autonomous Coding Agent, IDE Productivity
Keywords: TypeScript, VS Code Extension API, Open VSX, NVIDIA NIM, OpenAI-Compatible LLM, SSE Streaming, Inline Autocomplete, Diff Preview, Antigravity SKILL.md, Model Context Protocol (MCP), Semantic Code Indexing, Agentic Tool Calling, Multi-Agent Orchestrator
Marketplace: https://open-vsx.org/extension/Tharun4743/tharun
Repository: https://github.com/Tharun4743/TharunPilot
-->