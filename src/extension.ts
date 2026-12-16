import * as vscode from 'vscode';
import * as fs from 'fs';
import { loadAntigravitySkills, AntigravitySkill } from './skillsLoader';
import { fetchNvidiaModels, runAgentTurn, ChatMessage, lastSnapshots } from './agent';
import { registerInlineAutocomplete } from './autocomplete';
import { registerInlineEdit } from './inlineEdit';
import { resolveContextMention } from './contextProviders';

const SECRET_KEY = 'tharun.apiKey';

export function activate(context: vscode.ExtensionContext) {
  let skills: AntigravitySkill[] = loadAntigravitySkills(
    vscode.workspace.getConfiguration('nvidiaAgent').get<string[]>('skillsPaths', [])
  );
  let selectedSkillNames = new Set<string>();
  let currentModel = vscode.workspace.getConfiguration('nvidiaAgent').get<string>('defaultModel', 'qwen/qwen4-35b-a3b');
  let sessions: { id: string; title: string; messages: ChatMessage[] }[] = context.globalState.get('tharun.sessions', []);
  let activeSessionId: string = context.globalState.get('tharun.activeSessionId', '');
  if (!activeSessionId || !sessions.find((s) => s.id === activeSessionId)) {
    const legacy = context.globalState.get<ChatMessage[]>('tharun.chatHistory', []);
    activeSessionId = String(Date.now());
    sessions.unshift({ id: activeSessionId, title: legacy[0]?.content?.slice(0, 28) || 'New Chat', messages: legacy });
  }
  let chatHistory: ChatMessage[] = sessions.find((s) => s.id === activeSessionId)?.messages || [];
  const saveSessions = async () => {
    const s = sessions.find((x) => x.id === activeSessionId);
    if (s) {
      s.messages = chatHistory.slice(-40);
      if (s.title === 'New Chat' && s.messages[0]?.content) s.title = s.messages[0].content.slice(0, 28);
    }
    await context.globalState.update('tharun.sessions', sessions.slice(0, 20));
    await context.globalState.update('tharun.activeSessionId', activeSessionId);
  };
  let activeAbort: AbortController | null = null;

  let activeView: vscode.WebviewView | undefined;
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = 'tharun.selectModel';
  statusBar.text = `$(sparkle) Tharun: ${currentModel.split('/').pop()}`;
  statusBar.tooltip = 'Click to switch NVIDIA NIM model';
  statusBar.show();
  context.subscriptions.push(statusBar);

  const provider = new (class implements vscode.WebviewViewProvider {
    resolveWebviewView(webviewView: vscode.WebviewView) {
      activeView = webviewView;
      webviewView.webview.options = { enableScripts: true };
      webviewView.webview.html = getWebviewHtml();

      webviewView.webview.onDidReceiveMessage(async (msg) => {
        if (msg.type === 'init') {
          const apiKey = await context.secrets.get(SECRET_KEY);
          let models = [currentModel];
          if (apiKey) {
            try { models = await fetchNvidiaModels(apiKey); } catch { }
          }
          webviewView.webview.postMessage({
            type: 'state',
            hasKey: Boolean(apiKey),
            model: currentModel,
            models,
            skills: skills.map((s) => ({ name: s.name, description: s.description })),
            selectedSkills: Array.from(selectedSkillNames),
            history: chatHistory,
            sessions: sessions.map((s) => ({ id: s.id, title: s.title })),
            activeSessionId
          });
        } else if (msg.type === 'setModel') {
          currentModel = msg.model;
        } else if (msg.type === 'toggleSkill') {
          if (selectedSkillNames.has(msg.name)) selectedSkillNames.delete(msg.name);
          else selectedSkillNames.add(msg.name);
        } else if (msg.type === 'setApiKey') {
          await vscode.commands.executeCommand('tharun.setApiKey');
          const apiKey = await context.secrets.get(SECRET_KEY);
          let models = [currentModel];
          if (apiKey) {
            try { models = await fetchNvidiaModels(apiKey); } catch { }
          }
          webviewView.webview.postMessage({ type: 'keyUpdated', hasKey: Boolean(apiKey), models });
        } else if (msg.type === 'clearChat') {
          chatHistory = [];
          await saveSessions();
        } else if (msg.type === 'undoLastEdit') {
          if (lastSnapshots.size === 0) {
            webviewView.webview.postMessage({ type: 'error', text: 'No edits to undo.' });
            return;
          }
          for (const [filePath, prev] of lastSnapshots.entries()) {
            if (prev === null) fs.rmSync(filePath, { force: true });
            else fs.writeFileSync(filePath, prev, 'utf8');
          }
          const count = lastSnapshots.size;
          lastSnapshots.clear();
          webviewView.webview.postMessage({ type: 'reply', text: `Reverted ${count} file(s) to pre-edit snapshot.` });
        } else if (msg.type === 'newChat') {
          activeSessionId = String(Date.now());
          chatHistory = [];
          sessions.unshift({ id: activeSessionId, title: 'New Chat', messages: [] });
          await saveSessions();
          webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((s) => ({ id: s.id, title: s.title })), activeSessionId, history: [] });
        } else if (msg.type === 'switchSession') {
          activeSessionId = msg.id;
          chatHistory = sessions.find((s) => s.id === activeSessionId)?.messages || [];
          await saveSessions();
          webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((s) => ({ id: s.id, title: s.title })), activeSessionId, history: chatHistory });
        } else if (msg.type === 'deleteSession') {
          sessions = sessions.filter((s) => s.id !== activeSessionId);
          if (sessions.length === 0) {
            activeSessionId = String(Date.now());
            sessions.push({ id: activeSessionId, title: 'New Chat', messages: [] });
          } else {
            activeSessionId = sessions[0].id;
          }
          chatHistory = sessions[0].messages;
          await saveSessions();
          webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((s) => ({ id: s.id, title: s.title })), activeSessionId, history: chatHistory });
        } else if (msg.type === 'exportChat') {
          const md = chatHistory
            .filter((h) => h.role === 'user' || h.role === 'assistant')
            .map((h) => `## ${h.role === 'user' ? 'You' : 'TK Agent'}\n\n${h.content || ''}`)
            .join('\n\n---\n\n');
          const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content: md || '# Empty Chat' });
          await vscode.window.showTextDocument(doc);
        } else if (msg.type === 'getContext') {
          const editor = vscode.window.activeTextEditor;
          if (!editor) {
            webviewView.webview.postMessage({ type: 'contextData', error: 'No active file open.' });
            return;
          }
          const sel = editor.selection;
          const text = sel.isEmpty ? editor.document.getText() : editor.document.getText(sel);
          const name = editor.document.fileName.split(/[\\/]/).pop() || 'file';
          webviewView.webview.postMessage({ type: 'contextData', name, text: text.slice(0, 8000) });
        } else if (msg.type === 'getProblems') {
          const diags = vscode.languages.getDiagnostics()
            .flatMap(([uri, list]) => list.map((d) => `${vscode.workspace.asRelativePath(uri)}:${d.range.start.line + 1}: ${d.message}`));
          if (diags.length === 0) {
            webviewView.webview.postMessage({ type: 'contextData', error: 'No workspace problems found.' });
          } else {
            webviewView.webview.postMessage({ type: 'contextData', name: `Problems (${diags.length})`, text: diags.slice(0, 40).join('\n') });
          }
        } else if (msg.type === 'insertCode') {
          const editor = vscode.window.activeTextEditor;
          if (editor) {
            editor.edit((eb) => eb.insert(editor.selection.active, msg.code));
          } else {
            const doc = await vscode.workspace.openTextDocument({ content: msg.code });
            await vscode.window.showTextDocument(doc);
          }
        } else if (msg.type === 'diffCode') {
          const editor = vscode.window.activeTextEditor;
          if (!editor) {
            const doc = await vscode.workspace.openTextDocument({ content: msg.code });
            await vscode.window.showTextDocument(doc);
            return;
          }
          const rightDoc = await vscode.workspace.openTextDocument({ language: editor.document.languageId, content: msg.code });
          await vscode.commands.executeCommand('vscode.diff', editor.document.uri, rightDoc.uri, 'TK Agent: Active File ↔ Proposed');
        } else if (msg.type === 'stopChat') {
          activeAbort?.abort();
          activeAbort = null;
        } else if (msg.type === 'sendChat') {
          const apiKey = await context.secrets.get(SECRET_KEY);
          if (!apiKey) {
            webviewView.webview.postMessage({ type: 'error', text: 'Please click "Key" to set your NVIDIA NIM API key first.' });
            return;
          }

          const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
          const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath;
          const activeSkills = skills.filter((s) => selectedSkillNames.has(s.name));
          let userText = msg.text;
          const mentionMatch = userText.match(/@(git|folder|web\s+\S+|file\s+\S+)/);
          if (mentionMatch) {
            const resolved = await resolveContextMention(mentionMatch[0], workspaceRoot);
            if (resolved) userText += `\n\n[Context ${resolved.name}]:\n\`\`\`\n${resolved.text}\n\`\`\``;
          }
          chatHistory.push({ role: 'user', content: userText });

          activeAbort = new AbortController();
          try {
            const { reply, toolLogs } = await runAgentTurn({
              apiKey,
              model: currentModel,
              workspaceRoot,
              activeFile,
              activeSkills,
              messages: chatHistory,
              temperature: vscode.workspace.getConfiguration('nvidiaAgent').get<number>('temperature', 0.2),
              signal: activeAbort.signal,
              confirmTool: async (name, args) => {
                const auto = vscode.workspace.getConfiguration('nvidiaAgent').get<boolean>('autoApproveTools', true);
                if (auto) return true;
                const choice = await vscode.window.showWarningMessage(
                  `TK Agent wants to run ${name}(${JSON.stringify(args).slice(0, 80)})`,
                  'Allow',
                  'Deny'
                );
                return choice === 'Allow';
              },
              onToken: (chunk) => {
                webviewView.webview.postMessage({ type: 'token', chunk });
              },
              onToolCall: (log) => {
                webviewView.webview.postMessage({ type: 'toolLog', log });
              }
            });
            chatHistory.push({ role: 'assistant', content: reply });
            await saveSessions();
            webviewView.webview.postMessage({ type: 'reply', text: reply, toolLogs });
          } catch (err: any) {
            const message = err.name === 'AbortError' ? 'Stopped.' : err.message;
            webviewView.webview.postMessage({ type: 'error', text: message });
          } finally {
            activeAbort = null;
          }
        }
      });
    }
  })();

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('nvidiaAgent.chatView', provider, {
      webviewOptions: { retainContextWhenHidden: true }
    }),
    vscode.languages.registerCodeActionsProvider('*', {
      provideCodeActions(document, _range, context) {
        if (context.diagnostics.length === 0) return [];
        const action = new vscode.CodeAction('Fix with TK Agent', vscode.CodeActionKind.QuickFix);
        action.command = {
          command: 'tharun.fixDiagnostic',
          title: 'Fix with TK Agent',
          arguments: [document, context.diagnostics[0]]
        };
        return [action];
      }
    })
  );
  registerInlineAutocomplete(context, () => context.secrets.get(SECRET_KEY));
  registerInlineEdit(context, () => context.secrets.get(SECRET_KEY), () => currentModel);

  context.subscriptions.push(
    vscode.commands.registerCommand('tharun.setApiKey', async () => {
      const key = await vscode.window.showInputBox({
        prompt: 'Enter your NVIDIA NIM API Key (nvapi-...)',
        password: true,
        ignoreFocusOut: true
      });
      if (key) {
        await context.secrets.store(SECRET_KEY, key.trim());
        vscode.window.showInformationMessage('NVIDIA API Key saved securely.');
      }
    }),
    vscode.commands.registerCommand('tharun.selectModel', async () => {
      const apiKey = await context.secrets.get(SECRET_KEY);
      if (!apiKey) {
        vscode.window.showWarningMessage('Set your NVIDIA API Key first.');
        return;
      }
      const models = await fetchNvidiaModels(apiKey);
      const picked = await vscode.window.showQuickPick(models, { placeHolder: 'Select NVIDIA NIM model' });
      if (picked) {
        currentModel = picked;
        vscode.window.showInformationMessage(`NVIDIA Agent model set to ${picked}`);
      }
    }),
    vscode.commands.registerCommand('tharun.refreshSkills', () => {
      skills = loadAntigravitySkills(
        vscode.workspace.getConfiguration('nvidiaAgent').get<string[]>('skillsPaths', [])
      );
      vscode.window.showInformationMessage(`Loaded ${skills.length} Antigravity skills.`);
    }),
    vscode.commands.registerCommand('tharun.generateCommit', async () => {
      const apiKey = await context.secrets.get(SECRET_KEY);
      if (!apiKey) return vscode.window.showWarningMessage('Set your NVIDIA API Key first.');
      const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!root) return;
      const { execSync } = require('child_process');
      let diff = '';
      try { diff = execSync('git diff --staged', { cwd: root, encoding: 'utf8' }).trim(); } catch {}
      if (!diff) { try { diff = execSync('git diff', { cwd: root, encoding: 'utf8' }).trim(); } catch {} }
      if (!diff) return vscode.window.showInformationMessage('No git changes found.');
      const { reply } = await runAgentTurn({
        apiKey,
        model: currentModel,
        activeSkills: [],
        messages: [{ role: 'user', content: `Write a concise Conventional Commit message (1 line) for this diff:\n\n${diff.slice(0, 4000)}` }]
      });
      const gitExt = vscode.extensions.getExtension('vscode.git')?.exports;
      const repo = gitExt?.getAPI(1)?.repositories?.[0];
      if (repo) repo.inputBox.value = reply.replace(/^```[\s\S]*?\n|```$/g, '').trim();
    }),
    vscode.commands.registerCommand('tharun.ask', async () => {
      const apiKey = await context.secrets.get(SECRET_KEY);
      if (!apiKey) return vscode.window.showWarningMessage('Run "Tharun: Set API Key" first.');
      const prompt = await vscode.window.showInputBox({ prompt: 'Ask Tharun' });
      if (!prompt) return;
      const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath;
      const { reply } = await runAgentTurn({
        apiKey,
        model: currentModel,
        workspaceRoot,
        activeFile,
        activeSkills: [],
        messages: [{ role: 'user', content: prompt }]
      });
      const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content: `# Tharun\n\n**Prompt:** ${prompt}\n\n---\n\n${reply}` });
      await vscode.window.showTextDocument(doc);
    }),
    vscode.commands.registerCommand('tharun.explainSelection', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const text = editor.document.getText(editor.selection);
      if (!text) return;
      await vscode.commands.executeCommand('nvidiaAgent.chatView.focus');
      activeView?.webview.postMessage({ type: 'prefill', text: `Explain this code:\n\`\`\`\n${text}\n\`\`\`` });
    }),
    vscode.commands.registerCommand('tharun.fixDiagnostic', async (doc: vscode.TextDocument, diag: vscode.Diagnostic) => {
      await vscode.commands.executeCommand('nvidiaAgent.chatView.focus');
      const lineText = doc.lineAt(diag.range.start.line).text;
      activeView?.webview.postMessage({
        type: 'prefill',
        text: `Fix this error on line ${diag.range.start.line + 1}: "${diag.message}"\n\`\`\`\n${lineText}\n\`\`\``
      });
    }),
    vscode.commands.registerCommand('tharun.fixSelection', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const text = editor.document.getText(editor.selection);
      if (!text) return;
      await vscode.commands.executeCommand('nvidiaAgent.chatView.focus');
      activeView?.webview.postMessage({ type: 'prefill', text: `Fix and refactor this code:\n\`\`\`\n${text}\n\`\`\`` });
    })
  );
}

export function deactivate() { }

function getWebviewHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; }
  body {
    font-family: var(--vscode-font-family);
    color: var(--vscode-foreground);
    background: var(--vscode-sideBar-background);
    margin: 0;
    display: flex;
    flex-direction: column;
    height: 100vh;
    font-size: 12px;
  }
  .header {
    padding: 8px 10px;
    border-bottom: 1px solid var(--vscode-panel-border);
    display: flex;
    gap: 6px;
    align-items: center;
    background: var(--vscode-sideBarSectionHeader-background, transparent);
  }
  select {
    flex: 1;
    min-width: 0;
    background: var(--vscode-dropdown-background);
    color: var(--vscode-dropdown-foreground);
    border: 1px solid var(--vscode-dropdown-border);
    padding: 5px 8px;
    border-radius: 6px;
    font-size: 11px;
    outline: none;
  }
  .btn {
    background: var(--vscode-button-secondaryBackground, #2a2d2e);
    color: var(--vscode-button-secondaryForeground, #fff);
    border: 1px solid var(--vscode-panel-border);
    padding: 5px 8px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 11px;
    font-weight: 500;
  }
  .btn:hover { opacity: 0.9; }
  .btn-accent {
    background: #76b900;
    color: #000;
    border: none;
    font-weight: 600;
  }
  .btn-accent:hover { background: #86d100; }
  .skills-drawer {
    display: none;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--vscode-panel-border);
    background: var(--vscode-editor-background);
    max-height: 180px;
  }
  .skills-drawer.open { display: flex; }
  .skills-search {
    width: 100%;
    padding: 5px 8px;
    border-radius: 5px;
    border: 1px solid var(--vscode-input-border);
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    font-size: 11px;
    outline: none;
  }
  .skills-list {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    overflow-y: auto;
  }
  .skill-chip {
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 12px;
    border: 1px solid var(--vscode-panel-border);
    cursor: pointer;
    opacity: 0.75;
    transition: all 0.15s ease;
  }
  .skill-chip:hover { opacity: 1; border-color: #76b900; }
  .skill-chip.active { background: #76b900; color: #000; opacity: 1; font-weight: 600; border-color: #76b900; }
  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .msg {
    padding: 9px 11px;
    border-radius: 8px;
    line-height: 1.45;
    word-break: break-word;
  }
  .msg.user {
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
    align-self: flex-end;
    max-width: 88%;
    border-bottom-right-radius: 2px;
  }
  .msg.assistant {
    background: var(--vscode-editor-background);
    border: 1px solid var(--vscode-panel-border);
    border-bottom-left-radius: 2px;
  }
  .code-wrap {
    margin: 8px 0;
    border: 1px solid var(--vscode-panel-border);
    border-radius: 6px;
    overflow: hidden;
    background: #111113;
  }
  .code-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 4px 8px;
    background: #1c1c20;
    border-bottom: 1px solid var(--vscode-panel-border);
    font-size: 10px;
    color: var(--vscode-descriptionForeground);
  }
  .code-actions { display: flex; gap: 4px; }
  .code-btn {
    background: transparent;
    color: var(--vscode-foreground);
    border: 1px solid var(--vscode-panel-border);
    border-radius: 4px;
    padding: 2px 6px;
    font-size: 10px;
    cursor: pointer;
  }
  .code-btn:hover { border-color: #76b900; color: #76b900; }
  .msg pre {
    padding: 8px;
    margin: 0;
    overflow-x: auto;
    font-family: Consolas, monospace;
    font-size: 11px;
  }
  .msg-footer {
    display: flex;
    justify-content: flex-end;
    margin-top: 6px;
    padding-top: 4px;
    border-top: 1px solid rgba(128,128,128,0.12);
  }
  .msg code { font-family: Consolas, monospace; font-size: 11px; background: rgba(128,128,128,0.18); padding: 1px 4px; border-radius: 3px; }
  .msg pre code { background: transparent; padding: 0; }
  .tool-log {
    font-family: Consolas, monospace;
    font-size: 11px;
    color: var(--vscode-descriptionForeground);
    padding: 4px 8px;
    border-left: 2px solid #76b900;
    background: rgba(118, 185, 0, 0.06);
    border-radius: 0 4px 4px 0;
  }
  .thinking {
    font-size: 11px;
    color: #76b900;
    padding: 4px 8px;
    display: none;
    align-items: center;
    gap: 6px;
  }
  .thinking.active { display: flex; }
  .input-area {
    padding: 8px 10px;
    border-top: 1px solid var(--vscode-panel-border);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  textarea {
    width: 100%;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border);
    border-radius: 6px;
    padding: 8px;
    font-family: inherit;
    font-size: 12px;
    resize: none;
    outline: none;
  }
  textarea:focus { border-color: #76b900; }
  .input-actions { display: flex; justify-content: space-between; align-items: center; }
</style>
</head>
<body>
  <div class="header" style="justify-content:space-between;">
    <div style="display:flex; align-items:center; gap:6px; font-weight:600; font-size:12px;">
      <svg width="18" height="18" viewBox="0 0 128 128" fill="none"><rect width="128" height="128" rx="28" fill="#141417"/><rect x="4" y="4" width="120" height="120" rx="24" stroke="#76b900" stroke-width="6"/><path d="M26 42H62M44 42V88" stroke="#fff" stroke-width="11" stroke-linecap="round"/><path d="M74 42V88M74 65L98 42M74 65L100 88" stroke="#76b900" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>Tharun</span>
    </div>
    <div style="display:flex; gap:4px;">
      <button id="btn-new" class="btn" title="New Chat">+ New</button>
      <button id="btn-skills" class="btn">Skills (0)</button>
      <button id="btn-key" class="btn" title="Set NVIDIA API Key">Key</button>
      <button id="btn-export" class="btn" title="Export Chat to Markdown">Export</button>
      <button id="btn-undo" class="btn" title="Revert Last Agent Edit">Undo</button>
      <button id="btn-clear" class="btn" title="Clear Chat">Clear</button>
    </div>
  </div>
  <div class="header" style="padding-top:6px; padding-bottom:6px; gap:4px;">
    <select id="session-select" style="max-width:110px;" title="Chat Sessions"></select>
    <button id="btn-del-session" class="btn" title="Delete Current Session">×</button>
    <select id="model-select"></select>
  </div>

  <div id="skills-drawer" class="skills-drawer">
    <input id="skills-search" class="skills-search" type="text" placeholder="Filter Antigravity skills..." />
    <div id="skills-list" class="skills-list"></div>
  </div>

  <div id="messages" class="messages"></div>
  <div id="thinking" class="thinking">● Thinking...</div>

  <div class="input-area">
    <div style="display:flex; gap:4px; flex-wrap:wrap;">
      <button class="code-btn" onclick="quickPrompt('Explain this code clearly')">Explain</button>
      <button class="code-btn" onclick="quickPrompt('Find and fix any bugs in this code')">Fix Bugs</button>
      <button class="code-btn" onclick="quickPrompt('Refactor this code for better readability and performance')">Refactor</button>
      <button class="code-btn" onclick="vscode.postMessage({type:'getContext'})">+ Active File</button>
      <button class="code-btn" onclick="vscode.postMessage({type:'getProblems'})">+ Problems</button>
    </div>
    <div id="ctx-chip" style="display:none; font-size:11px; color:#76b900;"></div>
    <textarea id="input" rows="2" placeholder="Ask Tharun (Enter to send, Shift+Enter for newline)..."></textarea>
    <div class="input-actions">
      <span id="status-hint" style="font-size:11px; opacity:0.65;">NVIDIA NIM</span>
      <div style="display:flex; gap:6px;">
        <button id="btn-stop" class="btn" style="display:none;">Stop</button>
        <button id="btn-send" class="btn btn-accent">Send</button>
      </div>
    </div>
  </div>

<script>
  const vscode = acquireVsCodeApi();
  const modelSelect = document.getElementById('model-select');
  const sessionSelect = document.getElementById('session-select');
  const skillsDrawer = document.getElementById('skills-drawer');
  const skillsList = document.getElementById('skills-list');
  const skillsSearch = document.getElementById('skills-search');
  const btnSkills = document.getElementById('btn-skills');
  const messagesEl = document.getElementById('messages');
  const thinkingEl = document.getElementById('thinking');
  const inputEl = document.getElementById('input');
  const sendBtn = document.getElementById('btn-send');
  const stopBtn = document.getElementById('btn-stop');

  let allSkills = [];
  let selectedSkills = new Set();

  function escapeHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  let codeStore = [];
  let attachedContext = null;
  window.copyCode = (idx, btn) => {
    navigator.clipboard.writeText(codeStore[idx] || '');
    if (btn) { btn.textContent = 'Copied!'; setTimeout(() => btn.textContent = 'Copy', 1200); }
  };
  window.insertCode = (idx, btn) => {
    vscode.postMessage({ type: 'insertCode', code: codeStore[idx] || '' });
    if (btn) { btn.textContent = 'Inserted!'; setTimeout(() => btn.textContent = 'Insert', 1200); }
  };
  window.diffCode = (idx) => {
    vscode.postMessage({ type: 'diffCode', code: codeStore[idx] || '' });
  };
  window.copyMsg = (btn, idx) => {
    navigator.clipboard.writeText(codeStore[idx] || '');
    btn.textContent = 'Copied!';
    setTimeout(() => btn.textContent = 'Copy', 1200);
  };
  window.quickPrompt = (text) => {
    inputEl.value = text;
    inputEl.focus();
  };

  function formatText(text) {
    const blocks = [];
    let processed = text.replace(/\`\`\`(\\w*)\\r?\\n([\\s\\S]*?)\`\`\`/g, (_, lang, code) => {
      const idx = codeStore.length;
      codeStore.push(code.trimEnd());
      const token = '@@CODEBLOCK_' + idx + '@@';
      blocks.push({ token, html: '<div class="code-wrap"><div class="code-head"><span>' + escapeHtml(lang || 'code') + '</span><div class="code-actions"><button class="code-btn" onclick="copyCode(' + idx + ', this)">Copy</button><button class="code-btn" onclick="insertCode(' + idx + ', this)">Insert</button><button class="code-btn" onclick="diffCode(' + idx + ')">Diff</button></div></div><pre><code>' + escapeHtml(code.trimEnd()) + '</code></pre></div>' });
      return token;
    });

    let html = escapeHtml(processed);
    html = html.replace(/^### (.*)$/gm, '<strong style="font-size:12px;">$1</strong>');
    html = html.replace(/^## (.*)$/gm, '<strong style="font-size:13px;">$1</strong>');
    html = html.replace(/^# (.*)$/gm, '<strong style="font-size:14px;">$1</strong>');
    html = html.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
    html = html.replace(/\`([^\`]+)\`/g, '<code>$1</code>');
    html = html.replace(/\\n/g, '<br/>');
    for (const b of blocks) {
      html = html.replace(b.token, b.html);
    }
    return html;
  }

  function addMsg(role, text) {
    const d = document.createElement('div');
    d.className = 'msg ' + role;
    if (role === 'assistant') {
      const msgIdx = codeStore.length;
      codeStore.push(text);
      d.innerHTML = formatText(text) + '<div class="msg-footer"><button class="code-btn" onclick="copyMsg(this, ' + msgIdx + ')">Copy</button></div>';
    } else {
      d.innerHTML = escapeHtml(text).replace(/\\n/g, '<br/>');
    }
    messagesEl.appendChild(d);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderSkills(filter = '') {
    skillsList.innerHTML = '';
    const q = filter.toLowerCase();
    allSkills.filter(s => s.name.toLowerCase().includes(q)).forEach(s => {
      const chip = document.createElement('span');
      chip.className = 'skill-chip' + (selectedSkills.has(s.name) ? ' active' : '');
      chip.textContent = s.name;
      chip.title = s.description;
      chip.onclick = () => {
        if (selectedSkills.has(s.name)) selectedSkills.delete(s.name);
        else selectedSkills.add(s.name);
        btnSkills.textContent = 'Skills (' + selectedSkills.size + ')';
        renderSkills(skillsSearch.value);
        vscode.postMessage({ type: 'toggleSkill', name: s.name });
      };
      skillsList.appendChild(chip);
    });
  }

  function setBusy(busy) {
    sendBtn.disabled = busy;
    stopBtn.style.display = busy ? 'inline-block' : 'none';
    thinkingEl.classList.toggle('active', busy);
  }

  let streamingEl = null;
  let streamingText = '';

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'state' || m.type === 'keyUpdated') {
      if (m.models) {
        modelSelect.innerHTML = '';
        m.models.forEach(id => {
          const o = document.createElement('option');
          o.value = id; o.textContent = id;
          if (id === m.model) o.selected = true;
          modelSelect.appendChild(o);
        });
      }
      if (m.skills) {
        allSkills = m.skills;
        selectedSkills = new Set(m.selectedSkills || []);
        btnSkills.textContent = 'Skills (' + selectedSkills.size + ')';
        renderSkills();
      }
      if (m.sessions) {
        sessionSelect.innerHTML = '';
        m.sessions.forEach(s => {
          const o = document.createElement('option');
          o.value = s.id; o.textContent = s.title;
          if (s.id === m.activeSessionId) o.selected = true;
          sessionSelect.appendChild(o);
        });
      }
      if (m.history && messagesEl.children.length === 0) {
        m.history.forEach(h => {
          if (h.role === 'user' || h.role === 'assistant') addMsg(h.role, h.content || '');
        });
      }
      if (m.type === 'state' && !m.hasKey) {
        addMsg('assistant', 'Click "Key" above to set your NVIDIA NIM API key (nvapi-...).');
      }
      } else if (m.type === 'contextData') {
        if (m.error) {
          addMsg('assistant', m.error);
        } else {
          attachedContext = { name: m.name, text: m.text };
          const chip = document.getElementById('ctx-chip');
          chip.style.display = 'block';
          chip.textContent = '📎 Attached: ' + m.name + ' (click to remove)';
          chip.onclick = () => { attachedContext = null; chip.style.display = 'none'; };
        }
      } else if (m.type === 'toolLog') {
      const d = document.createElement('div');
      d.className = 'tool-log';
      d.textContent = '⚙ ' + m.log.tool + '(' + JSON.stringify(m.log.args) + ')';
      messagesEl.appendChild(d);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (m.type === 'sessions') {
      sessionSelect.innerHTML = '';
      m.sessions.forEach(s => {
        const o = document.createElement('option');
        o.value = s.id; o.textContent = s.title;
        if (s.id === m.activeSessionId) o.selected = true;
        sessionSelect.appendChild(o);
      });
      messagesEl.innerHTML = '';
      (m.history || []).forEach(h => {
        if (h.role === 'user' || h.role === 'assistant') addMsg(h.role, h.content || '');
      });
    } else if (m.type === 'prefill') {
      inputEl.value = m.text;
      inputEl.focus();
    } else if (m.type === 'token') {
      if (!streamingEl) {
        streamingEl = document.createElement('div');
        streamingEl.className = 'msg assistant';
        messagesEl.appendChild(streamingEl);
      }
      streamingText += m.chunk;
      streamingEl.textContent = streamingText;
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (m.type === 'reply') {
      if (streamingEl) { streamingEl.remove(); streamingEl = null; streamingText = ''; }
      addMsg('assistant', m.text);
      setBusy(false);
    } else if (m.type === 'error') {
      if (streamingEl) { streamingEl.remove(); streamingEl = null; streamingText = ''; }
      addMsg('assistant', 'Error: ' + m.text);
      setBusy(false);
    }
  });

  btnSkills.onclick = () => skillsDrawer.classList.toggle('open');
  skillsSearch.oninput = () => renderSkills(skillsSearch.value);
  modelSelect.onchange = () => vscode.postMessage({ type: 'setModel', model: modelSelect.value });
  sessionSelect.onchange = () => vscode.postMessage({ type: 'switchSession', id: sessionSelect.value });
  document.getElementById('btn-del-session').onclick = () => vscode.postMessage({ type: 'deleteSession' });
  document.getElementById('btn-new').onclick = () => vscode.postMessage({ type: 'newChat' });
  document.getElementById('btn-key').onclick = () => vscode.postMessage({ type: 'setApiKey' });
  document.getElementById('btn-export').onclick = () => vscode.postMessage({ type: 'exportChat' });
  document.getElementById('btn-undo').onclick = () => vscode.postMessage({ type: 'undoLastEdit' });
  document.getElementById('btn-clear').onclick = () => { messagesEl.innerHTML = ''; vscode.postMessage({ type: 'clearChat' }); };
  stopBtn.onclick = () => { vscode.postMessage({ type: 'stopChat' }); setBusy(false); };

  let reqTimestamps = [];
  function updateRpm() {
    const now = Date.now();
    reqTimestamps = reqTimestamps.filter(t => now - t < 60000);
    document.getElementById('status-hint').textContent = 'NVIDIA NIM • ' + reqTimestamps.length + '/40 RPM';
  }
  setInterval(updateRpm, 5000);
  updateRpm();

  function send() {
    let text = inputEl.value.trim();
    if (!text) return;
    if (text === '/explain') text = 'Explain the active file or selection clearly.';
    else if (text === '/fix') text = 'Find and fix any bugs or issues in the active file or selection.';
    else if (text === '/test') text = 'Write comprehensive unit tests for the active file or selection.';
    else if (text === '/commit') text = 'Run git diff and generate a concise Conventional Commit message.';
    inputEl.value = '';
    addMsg('user', text);
    if (attachedContext) {
      text += '\\n\\n[Attached ' + attachedContext.name + ']:\\n\\\`\\\`\\\`\\n' + attachedContext.text + '\\n\\\`\\\`\\\`';
      attachedContext = null;
      document.getElementById('ctx-chip').style.display = 'none';
    }
    setBusy(true);
    reqTimestamps.push(Date.now());
    updateRpm();
    vscode.postMessage({ type: 'sendChat', text });
  }
  sendBtn.onclick = send;
  inputEl.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };

  vscode.postMessage({ type: 'init' });
</script>
</body>
</html>`;
}
