# Changelog

## [1.0.33] — 2026-12-17
### Fixed
- **Webview & Buttons:** Fixed a script syntax error in the welcome screen so all header buttons (`☰`, `+`, `⋯`), model selector, image upload, and chat work reliably.
- **Mode Dropdown:** Styled **Act / Plan / Review / Chat** options to match your VS Code theme.
- **File Links:** Wildcard globs (like `*.md`) are no longer underlined as clickable file links.

### Added
- **Persistent Checkpoints:** Undo/restore checkpoints are now saved per workspace across reloads.

---

## [1.0.32] — 2026-12-17
- **Real `@codebase` Semantic Search:** Uses embeddings + cosine similarity to find relevant code.
- **Review Mode (`Plan → Code → Review`):** Multi-stage workflow in the mode switcher.

---

## [1.0.31] — 2026-12-17
- **First-Run Setup:** Quick API key setup button right in the welcome screen.
- **Accessibility:** Added `aria-live="polite"` on the chat log.

---

## [1.0.30] — 2026-12-17
- **Conversation Management:** Pin (`📌`), Rename (`✏️`), and Delete (`🗑`) buttons in the Conversations drawer.

---

## [1.0.29] — 2026-12-17
- **Streaming Polish:** Live rendered Markdown while streaming, blinking caret, and smart auto-scroll.
- **Rich Tool Timeline:** Clean icon-labeled tool summaries (`📄`, `✏️`, `💻`, `🔍`, `⚡`).

---

## [1.0.28] — 2026-12-17
- **Theme-Aware UI:** Replaced hardcoded dark colors with VS Code theme CSS variables (works in both Light & Dark themes).
- **In-Chat Approval Cards:** `Allow once` / `Always allow` / `Deny` with `🟢`/`🟡`/`🔴` risk badges.
- **Agent Modes:** Added **Act / Plan / Chat** mode switcher.

---

## [1.0.27] — 2026-12-17
- **Composer Upgrades:** Auto-growing input box, `↑`/`↓` prompt history, `↓ Latest` scroll pill, and real `@file` fuzzy search.
- **Merged Status Bar:** Model, RPM, and provider-aware token budget (`used / total`) in one status bar item.

---

## [1.0.24] — 2026-12-17
- **Bundled Domain Skills:** Added 17 ready-to-use `/slash` skills (`/aiml`, `/fullstack`, `/debug`, `/tdd`, `/plan`, `/review`, etc.).

---

## [1.0.23] — 2026-12-17
- **Multi-Provider Auto-Detection:** Automatic routing for **NVIDIA NIM** (`nvapi-`), **Google Gemini** (`AIza` / `AQ.`), **OpenAI** (`sk-`), **OpenRouter** (`sk-or-`), and **Groq** (`gsk_`).
