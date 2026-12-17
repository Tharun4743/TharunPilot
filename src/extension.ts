import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { loadAntigravitySkills, AntigravitySkill } from './skillsLoader';
import { fetchNvidiaModels, runAgentTurn, ChatMessage, lastSnapshots, getUsageStats } from './agent';
import { registerInlineAutocomplete } from './autocomplete';
import { registerInlineEdit } from './inlineEdit';
import { resolveContextMention } from './contextProviders';
import { semanticSearch } from './indexer';
import { runPlannedWorkflow } from './orchestrator';

const SECRET_KEY = 'tharun.apiKey';
const usageStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
usageStatusBar.text = '$(pulse) Tharun: 0 RPM | 0 / 128,000 tok';
usageStatusBar.tooltip = 'Tharun session RPM & token usage';
usageStatusBar.show();

function updateUsageStatusBar(apiKey = '', model = '') {
  const { rpm, promptTokens, completionTokens, totalTokens, tokenLimit } = getUsageStats(apiKey);
  const shortModel = model ? model.split('/').pop() : 'Tharun';
  usageStatusBar.text = `$(pulse) ${shortModel} • ${rpm} RPM • ${totalTokens.toLocaleString()} / ${tokenLimit.toLocaleString()} tok`;
  usageStatusBar.tooltip = `Model: ${model || 'default'}\nRequests/min: ${rpm}\nPrompt: ${promptTokens.toLocaleString()} | Completion: ${completionTokens.toLocaleString()} | Total: ${totalTokens.toLocaleString()} / ${tokenLimit.toLocaleString()}`;
}

export function activate(context: vscode.ExtensionContext) {
  let skills: AntigravitySkill[] = loadAntigravitySkills(
    vscode.workspace.getConfiguration('nvidiaAgent').get<string[]>('skillsPaths', [])
  );
  let selectedSkillNames = new Set<string>(context.globalState.get<string[]>('tharun.selectedSkills', []));
  let currentModel = vscode.workspace.getConfiguration('nvidiaAgent').get<string>('defaultModel', 'qwen/qwen4-35b-a3b');
  let sessions: { id: string; title: string; messages: ChatMessage[] }[] = context.workspaceState.get('tharun.sessions', []);
  let activeSessionId: string = context.workspaceState.get('tharun.activeSessionId', '');
  if (!activeSessionId || !sessions.find((s) => s.id === activeSessionId)) {
    activeSessionId = String(Date.now());
    sessions.unshift({ id: activeSessionId, title: 'New Chat', messages: [] });
  }
  let chatHistory: ChatMessage[] = sessions.find((s) => s.id === activeSessionId)?.messages || [];
  const saveSessions = async () => {
    const s = sessions.find((x) => x.id === activeSessionId);
    if (s) {
      s.messages = chatHistory.slice(-40);
      if (s.title === 'New Chat' && s.messages[0]?.content) {
        const c = s.messages[0].content;
        s.title = typeof c === 'string' ? c.slice(0, 28) : 'Image Chat';
      }
    }
    await context.workspaceState.update('tharun.sessions', sessions.slice(0, 20));
    await context.workspaceState.update('tharun.activeSessionId', activeSessionId);
  };
  let activeAbort: AbortController | null = null;
  const sessionAlwaysAllowed = new Set<string>();
  const pendingApprovals = new Map<string, (ok: boolean) => void>();
  let keyCursor = 0;
  const parseKeys = (raw?: string) => (raw || '').split(/[\r\n,]+/).map((k) => k.trim()).filter(Boolean);
  const savedCp = context.workspaceState.get<Array<{ historyIndex: number; snapshots: [string, string | null][] }>>('tharun.checkpoints', []);
  const turnCheckpoints: Array<{ historyIndex: number; snapshots: Map<string, string | null> }> = savedCp.map((c) => ({
    historyIndex: c.historyIndex,
    snapshots: new Map(c.snapshots || [])
  }));
  const saveCheckpoints = () => context.workspaceState.update(
    'tharun.checkpoints',
    turnCheckpoints.slice(-15).map((c) => ({ historyIndex: c.historyIndex, snapshots: Array.from(c.snapshots.entries()) }))
  );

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
          if (typeof msg.enabled === 'boolean') {
            if (msg.enabled) selectedSkillNames.add(msg.name);
            else selectedSkillNames.delete(msg.name);
          } else {
            if (selectedSkillNames.has(msg.name)) selectedSkillNames.delete(msg.name);
            else selectedSkillNames.add(msg.name);
          }
          await context.globalState.update('tharun.selectedSkills', Array.from(selectedSkillNames));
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
        } else if (msg.type === 'saveApiKey') {
          const raw = String(msg.key || '').trim();
          const keys = parseKeys(raw);
          if (keys.length === 0) {
            webviewView.webview.postMessage({ type: 'apiKeyStatus', ok: false, message: 'API key cannot be empty.' });
            return;
          }
          await context.secrets.store(SECRET_KEY, keys.join('\n'));
          const masked = keys.length > 1 ? `${keys.length} keys (${keys[0].slice(0, 6)}...)` : `${keys[0].slice(0, 8)}...${keys[0].slice(-4)}`;
          let models: string[] = [];
          try { models = await fetchNvidiaModels(keys[0]); } catch { }
          webviewView.webview.postMessage({ type: 'apiKeyStatus', ok: true, masked, message: `Saved ${keys.length} API key(s) with load balancing.` });
          webviewView.webview.postMessage({ type: 'keyUpdated', hasKey: true, models, model: currentModel });
        } else if (msg.type === 'getApiKeyStatus') {
          const keys = parseKeys(await context.secrets.get(SECRET_KEY));
          const masked = keys.length > 1 ? `${keys.length} keys (${keys[0].slice(0, 6)}...)` : (keys[0] ? `${keys[0].slice(0, 8)}...${keys[0].slice(-4)}` : '');
          webviewView.webview.postMessage({ type: 'apiKeyStatus', ok: keys.length > 0, masked, message: keys.length > 0 ? `Configured (${keys.length} key${keys.length > 1 ? 's' : ''})` : 'Not configured' });
        } else if (msg.type === 'pinSession') {
          const s = sessions.find((x) => x.id === (msg.id || activeSessionId)) as any;
          if (s) {
            s.pinned = !s.pinned;
            sessions.sort((a: any, b: any) => Number(!!b.pinned) - Number(!!a.pinned));
            await saveSessions();
            webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((x: any) => ({ id: x.id, title: x.title, pinned: !!x.pinned })), activeSessionId, history: chatHistory });
          }
        } else if (msg.type === 'renameSession') {
          const s = sessions.find((x) => x.id === (msg.id || activeSessionId));
          if (s && msg.title) {
            s.title = String(msg.title).trim().slice(0, 48) || s.title;
            await saveSessions();
            webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((x) => ({ id: x.id, title: x.title })), activeSessionId, history: chatHistory });
          }
        } else if (msg.type === 'exportSession') {
          const s = sessions.find((x) => x.id === activeSessionId);
          const md = `# ${s?.title || 'Conversation'} (${activeSessionId})\n\n` + chatHistory.map((m) => `### ${m.role.toUpperCase()}\n${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}`).join('\n\n---\n\n');
          const doc = await vscode.workspace.openTextDocument({ content: md, language: 'markdown' });
          await vscode.window.showTextDocument(doc);
        } else if (msg.type === 'compactSession') {
          if (chatHistory.length > 6) {
            const kept = chatHistory.slice(-6);
            const summaryMsg: ChatMessage = { role: 'assistant', content: `[Compacted ${chatHistory.length - 6} earlier messages to save context]` };
            chatHistory = [summaryMsg, ...kept];
            await saveSessions();
            webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((x) => ({ id: x.id, title: x.title })), activeSessionId, history: chatHistory });
          }
        } else if (msg.type === 'searchFiles') {
          const q = String(msg.query || '').toLowerCase();
          const uris = await vscode.workspace.findFiles('**/*', '**/{node_modules,.git,out,dist}/**', 100);
          const files = uris
            .map((u) => vscode.workspace.asRelativePath(u).replace(/\\/g, '/'))
            .filter((f) => !q || f.toLowerCase().includes(q))
            .slice(0, 20);
          webviewView.webview.postMessage({ type: 'fileSearchResults', files });
        } else if (msg.type === 'approvalResponse') {
          const resolve = pendingApprovals.get(String(msg.id || ''));
          if (resolve) {
            pendingApprovals.delete(String(msg.id || ''));
            if (msg.always && msg.tool) sessionAlwaysAllowed.add(String(msg.tool));
            resolve(Boolean(msg.allow));
          }
        } else if (msg.type === 'openFile') {
          const targetPath = String(msg.path || '');
          const wsRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
          const abs = path.resolve(path.isAbsolute(targetPath) ? targetPath : path.join(wsRoot, targetPath));
          const rootResolved = path.resolve(wsRoot);
          if (wsRoot && (abs === rootResolved || abs.startsWith(rootResolved + path.sep)) && fs.existsSync(abs)) {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(abs));
            await vscode.window.showTextDocument(doc);
          }
        } else if (msg.type === 'rejectFileChange') {
          const targetPath = String(msg.path || '');
          for (let i = turnCheckpoints.length - 1; i >= 0; i--) {
            if (turnCheckpoints[i].snapshots.has(targetPath)) {
              const prev = turnCheckpoints[i].snapshots.get(targetPath);
              if (prev === null || prev === undefined) fs.rmSync(targetPath, { force: true });
              else fs.writeFileSync(targetPath, prev, 'utf8');
              turnCheckpoints[i].snapshots.delete(targetPath);
              break;
            }
          }
          webviewView.webview.postMessage({ type: 'fileChangeResolved', path: targetPath, action: 'rejected' });
        } else if (msg.type === 'reviewFileChange') {
          const targetPath = String(msg.path || '');
          let prevText = '';
          for (let i = turnCheckpoints.length - 1; i >= 0; i--) {
            if (turnCheckpoints[i].snapshots.has(targetPath)) {
              prevText = turnCheckpoints[i].snapshots.get(targetPath) ?? '';
              break;
            }
          }
          const leftDoc = await vscode.workspace.openTextDocument({ content: prevText });
          const rightUri = vscode.Uri.file(targetPath);
          await vscode.commands.executeCommand('vscode.diff', leftDoc.uri, rightUri, `Review: ${path.basename(targetPath)}`);
        } else if (msg.type === 'undoToTurn') {
          const idx = typeof msg.turnIndex === 'number' ? msg.turnIndex : turnCheckpoints.length - 1;
          if (idx < 0 || idx >= turnCheckpoints.length) {
            webviewView.webview.postMessage({ type: 'reply', text: 'Nothing to undo at this point.' });
            return;
          }
          const targetHistoryIndex = turnCheckpoints[idx].historyIndex;
          for (let i = turnCheckpoints.length - 1; i >= idx; i--) {
            for (const [filePath, prev] of turnCheckpoints[i].snapshots.entries()) {
              if (prev === null) fs.rmSync(filePath, { force: true });
              else fs.writeFileSync(filePath, prev, 'utf8');
            }
          }
          turnCheckpoints.length = idx;
          await saveCheckpoints();
          chatHistory.length = Math.max(0, targetHistoryIndex);
          await saveSessions();
          webviewView.webview.postMessage({ type: 'sessions', sessions: sessions.map((s) => ({ id: s.id, title: s.title })), activeSessionId, history: chatHistory });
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
          const targetId = msg.id || activeSessionId;
          sessions = sessions.filter((s) => s.id !== targetId);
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
        } else if (msg.type === 'getTerminal') {
          const term = vscode.window.activeTerminal;
          if (!term) {
            webviewView.webview.postMessage({ type: 'contextData', error: 'No active terminal found.' });
          } else {
            try {
              await vscode.commands.executeCommand('workbench.action.terminal.copySelection');
              const clip = (await vscode.env.clipboard.readText()).trim();
              if (!clip) {
                webviewView.webview.postMessage({ type: 'contextData', error: 'No terminal text selected. Select text in the terminal first.' });
              } else {
                webviewView.webview.postMessage({ type: 'contextData', name: `Terminal (${term.name})`, text: clip.slice(0, 8000) });
              }
            } catch {
              webviewView.webview.postMessage({ type: 'contextData', error: 'Unable to read terminal selection.' });
            }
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
          const keys = parseKeys(await context.secrets.get(SECRET_KEY));
          if (keys.length === 0) {
            webviewView.webview.postMessage({ type: 'error', text: 'Please open Settings / API Key to set your API key(s) first.' });
            return;
          }
          const apiKey = keys[keyCursor++ % keys.length];

          const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
          const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath;
          const activeSkills = skills.filter((s) => selectedSkillNames.has(s.name));
          let userText = msg.text || '';
          const mentionMatch = userText.match(/@(git|folder|terminal|output|web\s+\S+|file\s+\S+)/);
          if (mentionMatch) {
            const resolved = await resolveContextMention(mentionMatch[0], workspaceRoot);
            if (resolved) userText += `\n\n[Context ${resolved.name}]:\n\`\`\`\n${resolved.text}\n\`\`\``;
          }
          if (userText.includes('@codebase') && workspaceRoot) {
            try {
              const keysForSearch = parseKeys(await context.secrets.get(SECRET_KEY));
              if (keysForSearch[0]) {
                const hits = await semanticSearch(keysForSearch[0], workspaceRoot, userText.replace(/@codebase/g, '').trim() || 'architecture', 5);
                if (hits.length > 0) {
                  userText += '\n\n[Context @codebase]:\n' + hits.map((h) => `// ${h.file}:${h.startLine}\n${h.text}`).join('\n---\n');
                }
              }
            } catch { }
          }
          const images: string[] = Array.isArray(msg.images) ? msg.images : [];
          if (images.length > 0) {
            const contentParts: any[] = [];
            if (userText.trim()) contentParts.push({ type: 'text', text: userText });
            for (const url of images) {
              contentParts.push({ type: 'image_url', image_url: { url } });
            }
            chatHistory.push({ role: 'user', content: contentParts });
          } else {
            chatHistory.push({ role: 'user', content: userText });
          }
          await saveSessions();
          const immediateTitle = sessions.find((s) => s.id === activeSessionId)?.title;
          if (immediateTitle && immediateTitle !== 'New Chat') {
            webviewView.webview.postMessage({ type: 'sessionTitle', title: immediateTitle });
          }

          const turnStartIdx = Math.max(0, chatHistory.length - 1);
          lastSnapshots.clear();
          activeAbort = new AbortController();
          try {
            const { reply, toolLogs } = msg.mode === 'review'
              ? await (async () => {
                  const res = await runPlannedWorkflow({
                    apiKey,
                    model: currentModel,
                    workspaceRoot,
                    activeSkills,
                    goal: typeof chatHistory[chatHistory.length - 1]?.content === 'string'
                      ? (chatHistory[chatHistory.length - 1].content as string)
                      : 'Review and improve the workspace',
                    signal: activeAbort.signal,
                    onStage: (stage, status) => {
                      webviewView.webview.postMessage({ type: 'token', chunk: `\n\n**[${stage}]** ${status}\n` });
                    }
                  });
                  return { reply: `### Plan\n${res.plan}\n\n### Implementation\n${res.implementation}\n\n### Review\n${res.review}`, toolLogs: [] };
                })()
              : await runAgentTurn({
              apiKey,
              apiKeys: keys,
              model: currentModel,
              workspaceRoot,
              activeFile,
              activeSkills,
              messages: chatHistory,
              temperature: vscode.workspace.getConfiguration('nvidiaAgent').get<number>('temperature', 0.2),
              signal: activeAbort.signal,
              confirmTool: async (name, args) => {
                const auto = vscode.workspace.getConfiguration('nvidiaAgent').get<boolean>('autoApproveTools', true);
                if (auto || sessionAlwaysAllowed.has(name)) return true;
                const reqId = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 6);
                const risk = name === 'run_command' ? 'high' : (name === 'write_file' || name === 'edit_file' ? 'medium' : 'low');
                webviewView.webview.postMessage({ type: 'approvalRequest', id: reqId, tool: name, args, risk });
                return await new Promise<boolean>((resolve) => {
                  pendingApprovals.set(reqId, resolve);
                });
              },
              onToken: (chunk) => {
                webviewView.webview.postMessage({ type: 'token', chunk });
              },
              onToolCall: (log) => {
                webviewView.webview.postMessage({ type: 'toolLog', log });
              }
            });
            updateUsageStatusBar(apiKey, currentModel);
            webviewView.webview.postMessage({ type: 'usageStats', ...getUsageStats(apiKey) });
            turnCheckpoints.push({ historyIndex: turnStartIdx, snapshots: new Map(lastSnapshots) });
            await saveCheckpoints();
            const turnIndex = turnCheckpoints.length - 1;
            const fileChanges = Array.from(lastSnapshots.entries()).map(([filePath, prev]) => {
              const prevLines = prev ? prev.split(/\r?\n/).length : 0;
              const currLines = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8').split(/\r?\n/).length : 0;
              const added = Math.max(0, currLines - prevLines);
              const removed = Math.max(0, prevLines - currLines);
              const rel = workspaceRoot ? path.relative(workspaceRoot, filePath).replace(/\\/g, '/') : path.basename(filePath);
              return { path: filePath, name: path.basename(filePath), rel, added, removed };
            });
            chatHistory.push({ role: 'assistant', content: reply });
            await saveSessions();
            const activeTitle = sessions.find((s) => s.id === activeSessionId)?.title || 'New Chat';
            webviewView.webview.postMessage({ type: 'reply', text: reply, toolLogs, turnIndex, fileChanges, title: activeTitle });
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
        prompt: 'Enter your API Key(s) (comma or newline separated)',
        password: true,
        ignoreFocusOut: true
      });
      if (key) {
        const keys = parseKeys(key);
        if (keys.length === 0) return;
        await context.secrets.store(SECRET_KEY, keys.join('\n'));
        vscode.window.showInformationMessage(`Saved ${keys.length} API key(s) securely.`);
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
        vscode.window.showInformationMessage(`Tharun model set to ${picked}`);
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

  // package.json declares nvidiaAgent.* command IDs; alias them to the tharun.* implementations
  const commandAliases: [string, string][] = [
    ['nvidiaAgent.setApiKey', 'tharun.setApiKey'],
    ['nvidiaAgent.selectModel', 'tharun.selectModel'],
    ['nvidiaAgent.refreshSkills', 'tharun.refreshSkills'],
    ['nvidiaAgent.explainSelection', 'tharun.explainSelection'],
    ['nvidiaAgent.fixSelection', 'tharun.fixSelection'],
    ['nvidiaAgent.generateCommit', 'tharun.generateCommit'],
    ['nvidiaAgent.inlineEdit', 'tharun.inlineEdit']
  ];
  for (const [aliasId, targetId] of commandAliases) {
    context.subscriptions.push(vscode.commands.registerCommand(aliasId, async (...args: any[]) => {
      return vscode.commands.executeCommand(targetId, ...args);
    }));
  }

  // Dedicated command so the Ctrl+Alt+T keybinding works even when the terminal has focus
  // (registered in terminal.integrated.commandsToSkipShell via package.json).
  context.subscriptions.push(vscode.commands.registerCommand('nvidiaAgent.openChat', async () => {
    await vscode.commands.executeCommand('nvidiaAgent.chatView.focus');
  }));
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
    font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
    color: var(--vscode-editor-foreground);
    background: var(--vscode-sideBar-background);
    margin: 0;
    display: flex;
    flex-direction: column;
    height: 100vh;
    font-size: 12px;
    overflow: hidden;
  }
  .overflow-menu {
    position: absolute;
    top: 38px;
    right: 10px;
    background: #141414;
    border: 1px solid #292929;
    border-radius: 6px;
    padding: 4px;
    display: none;
    flex-direction: column;
    gap: 2px;
    min-width: 170px;
    z-index: 40;
  }
  .overflow-menu.open { display: flex; }
  .overflow-item {
    background: transparent;
    border: none;
    color: #E5E5E5;
    text-align: left;
    padding: 6px 8px;
    border-radius: 4px;
    font-size: 12px;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .overflow-item:hover { background: #1C1C1C; }
  .settings-drawer {
    display: none;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    background: #141414;
    border-bottom: 1px solid #292929;
  }
  .settings-drawer.open { display: flex; }
  .file-changes-card {
    border: 1px solid #292929;
    border-radius: 6px;
    background: #141414;
    font-size: 11px;
    overflow: hidden;
  }
  .file-changes-hdr {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 8px;
    background: #1C1C1C;
    border-bottom: 1px solid #292929;
  }
  .file-change-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 5px 8px;
    border-bottom: 1px solid #292929;
    gap: 6px;
  }
  .file-change-row:last-child { border-bottom: none; }
  .history-drawer { position:fixed; top:0; left:0; bottom:0; width:240px; max-width:82vw; z-index:60; display:none; flex-direction:column; gap:8px; padding:10px; background:#0d0d0d; border-right:1px solid #292929; box-shadow:4px 0 20px rgba(0,0,0,0.6); }
  .history-drawer.open { display:flex; }
  .history-item { display:flex; justify-content:space-between; align-items:center; padding:5px 8px; border-radius:4px; cursor:pointer; font-size:12px; color:#A0A0A0; }
  .history-item:hover, .history-item.active { background:var(--vscode-list-hoverBackground); color:var(--vscode-editor-foreground); }
  .empty-state { display:flex; flex-direction:column; gap:10px; padding:20px 12px; color:#A0A0A0; }
  .empty-prompt { text-align:left; background:var(--vscode-input-background); border:1px solid var(--vscode-panel-border); color:var(--vscode-editor-foreground); padding:7px 10px; border-radius:6px; font-size:12px; cursor:pointer; }
  .empty-prompt:hover { background:#191919; border-color:#76b900; }
  .pending-bar { display:none; justify-content:space-between; align-items:center; padding:6px 10px; background:#141414; border-top:1px solid #292929; font-size:11px; gap:6px; }
  .pending-bar.active { display:flex; }
  .worked-for { border:1px solid #292929; border-radius:6px; background:#111111; font-size:11px; margin:2px 0; }
  .worked-for summary { cursor:pointer; padding:5px 8px; color:#A0A0A0; list-style:none; user-select:none; }
  .worked-for summary:hover { color:#E5E5E5; }
  .worked-for-list { padding:4px 8px 6px; border-top:1px solid #292929; display:flex; flex-direction:column; gap:4px; }
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: #2e2e2e; border-radius: 3px; }
  ::-webkit-scrollbar-thumb:hover { background: #444; }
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
    font-size: 13px;
    line-height: 1.55;
    font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
    word-break: break-word;
  }
  .msg.user {
    background: #14532d;
    color: #f0fdf4;
    align-self: flex-end;
    max-width: 88%;
    border-bottom-right-radius: 2px;
  }
  .msg.assistant {
    background: var(--vscode-editor-background);
    border: 1px solid var(--vscode-panel-border);
    border-bottom-left-radius: 2px;
  }
  .msg.assistant code {
    background: #1f1f1f;
    color: #e8c574;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 12px;
  }
  .msg.assistant strong {
    color: #ffffff;
    font-weight: 600;
  }
  .msg.assistant ul, .msg.assistant ol {
    margin: 6px 0;
    padding-left: 18px;
  }
  .msg.assistant li {
    margin: 3px 0;
  }
  .blink-caret { display: inline-block; animation: blinkCaret 1s steps(2, start) infinite; color: #4ade80; margin-left: 2px; }
  @keyframes blinkCaret { to { visibility: hidden; } }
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
    max-width: 100%;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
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
  .dot-pulse { display: inline-flex; gap: 3px; align-items: center; }
  .dot-pulse span { width: 5px; height: 5px; border-radius: 50%; background: #76b900; animation: agyPulse 1.2s infinite ease-in-out; }
  .dot-pulse span:nth-child(2) { animation-delay: 0.2s; }
  .dot-pulse span:nth-child(3) { animation-delay: 0.4s; }
  @keyframes agyPulse { 0%, 80%, 100% { opacity: 0.25; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.1); } }
  .tool-row { border: 1px solid var(--vscode-panel-border); border-radius: 6px; background: rgba(255,255,255,0.02); font-size: 11px; overflow: hidden; }
  .tool-row summary { cursor: pointer; padding: 5px 8px; color: var(--vscode-descriptionForeground); list-style: none; display: flex; align-items: center; gap: 6px; user-select: none; }
  .tool-row summary:hover { color: var(--vscode-foreground); background: rgba(255,255,255,0.03); }
  .tool-row pre { margin: 0; padding: 6px 8px; border-top: 1px solid var(--vscode-panel-border); font-family: Consolas, monospace; font-size: 10px; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; color: var(--vscode-descriptionForeground); }
  .input-card { position: relative; border: 1px solid #242424; border-radius: 20px; background: #111111; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
  .input-card:focus-within { border-color: #3a3a3a; }
  .input-card textarea { border: none !important; background: transparent !important; padding: 2px 0 !important; outline: none; color: var(--vscode-editor-foreground); }
  .img-thumb-wrap { position: relative; display: inline-block; width: 44px; height: 44px; }
  .img-thumb { width: 44px; height: 44px; object-fit: cover; border-radius: 8px; border: 1px solid #292929; display: block; }
  .img-remove-btn { position: absolute; top: -6px; right: -6px; width: 18px; height: 18px; border-radius: 50%; background: #252525; color: #ffffff; border: 1px solid #3a3a3a; font-size: 11px; line-height: 1; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 10; padding: 0; }
  .img-remove-btn:hover { background: #3a3a3a; }
  .img-divider { display: none; border-bottom: 1px solid #242424; margin: 2px 0; }
  .plus-menu { position: absolute; bottom: 44px; left: 8px; background: var(--vscode-editorWidget-background, #1e1e1e); border: 1px solid var(--vscode-panel-border); border-radius: 8px; padding: 4px; display: none; flex-direction: column; gap: 2px; min-width: 150px; z-index: 20; box-shadow: 0 4px 16px rgba(0,0,0,0.4); }
  .plus-menu.open { display: flex; }
  .plus-item { background: transparent; border: none; color: var(--vscode-foreground); text-align: left; padding: 5px 8px; border-radius: 5px; font-size: 11px; cursor: pointer; }
  .plus-item:hover { background: rgba(255,255,255,0.08); }
  .slash-menu { position: absolute; bottom: 100%; left: 0; right: 0; margin-bottom: 6px; background: var(--vscode-editorWidget-background, #1e1e1e); border: 1px solid var(--vscode-panel-border); border-radius: 8px; padding: 4px; display: none; flex-direction: column; max-height: 180px; overflow-y: auto; z-index: 30; box-shadow: 0 4px 16px rgba(0,0,0,0.45); }
  .slash-menu.open { display: flex; }
  .slash-item { padding: 5px 8px; border-radius: 5px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
  #model-select option, #model-select optgroup, #mode-select option { background: var(--vscode-dropdown-background, #141414); color: var(--vscode-dropdown-foreground, #E5E5E5); }
  #model-select optgroup { color: #76b900; font-weight: 600; }
  .slash-item:hover, .slash-item.active { background: rgba(118, 185, 0, 0.22); }
  .send-circle { width: 28px; height: 28px; border-radius: 50%; border: none; background: #76b900; color: #090909; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; }
  .send-circle:hover { background: #5c9100; }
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
  <div class="header" style="justify-content:space-between; position:relative; border-bottom-color:#292929;">
    <div style="display:flex; align-items:center; gap:6px; min-width:0; flex:1;">
      <button id="btn-history" class="btn" title="Conversation History" style="background:#111111; border-color:#292929; color:#E5E5E5; padding:3px 6px;">☰</button>
      <svg width="15" height="15" viewBox="0 0 128 128" fill="none" style="flex-shrink:0;"><rect width="128" height="128" rx="28" fill="#141417"/><rect x="4" y="4" width="120" height="120" rx="24" stroke="#76b900" stroke-width="6"/><path d="M26 42H62M44 42V88" stroke="#fff" stroke-width="11" stroke-linecap="round"/><path d="M74 42V88M74 65L98 42M74 65L100 88" stroke="#76b900" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span id="hdr-title" style="font-weight:600; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">New Chat</span>
      <select id="session-select" style="display:none;"></select>
    </div>
    <div style="display:flex; gap:4px; align-items:center; flex-shrink:0;">
      <button id="btn-new" class="btn" title="New Conversation" style="background:#111111; border-color:#292929; color:#E5E5E5;">+</button>
      <button id="btn-more" class="btn" title="More Actions" style="background:#111111; border-color:#292929; color:#E5E5E5;">⋯</button>
    </div>
    <div id="overflow-menu" class="overflow-menu">
      <button id="btn-skills" class="overflow-item"><span>Skills</span><span id="skills-count" style="color:#76b900;">0</span></button>
      <button id="btn-key" class="overflow-item"><span>API Key</span><span style="color:#999999;">NVIDIA NIM</span></button>
      <button id="btn-export" class="overflow-item"><span>Export Chat</span></button>
      <button id="btn-undo" class="overflow-item"><span>Undo Last Edit</span></button>
      <button id="btn-del-session" class="overflow-item"><span>Delete Session</span></button>
      <button id="btn-clear" class="overflow-item" style="color:#f28b82;"><span>Clear Chat</span></button>
    </div>
  </div>

  <div id="history-drawer" class="history-drawer">
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <button id="btn-close-history" class="btn" style="background:transparent; border:none; color:#A0A0A0; font-size:15px; padding:2px 6px;">✕</button>
    </div>
    <button onclick="document.getElementById('history-drawer').classList.remove('open'); vscode.postMessage({type:'newChat'})" style="text-align:left; background:#141414; border:1px solid #292929; color:#E5E5E5; padding:7px 10px; border-radius:6px; font-size:12px; cursor:pointer;">+ &nbsp;New Conversation</button>
    <button onclick="document.getElementById('history-drawer').classList.remove('open'); document.getElementById('btn-skills').click()" style="text-align:left; background:transparent; border:none; color:#A0A0A0; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer;">⊞ &nbsp;Skills</button>
    <div style="font-size:11px; color:#777777; padding:4px 4px 0;">Conversations</div>
    <input id="history-search" type="text" placeholder="Search conversations..." style="background:#141414; color:#E5E5E5; border:1px solid #292929; border-radius:4px; padding:4px 8px; font-size:11px;" />
    <div id="history-list" style="display:flex; flex-direction:column; gap:2px; flex:1; overflow-y:auto;"></div>
    <button onclick="document.getElementById('history-drawer').classList.remove('open'); document.getElementById('btn-key').click()" style="text-align:left; background:transparent; border:none; border-top:1px solid #292929; color:#A0A0A0; padding:8px 6px 2px; font-size:12px; cursor:pointer;">⚙ &nbsp;Settings</button>
  </div>

  <div id="settings-drawer" class="settings-drawer">
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px;">
      <span style="font-weight:600;">NVIDIA NIM API Key</span>
      <span id="key-status-badge" style="color:#999999;">Checking...</span>
    </div>
    <div style="display:flex; gap:6px;">
      <input id="api-key-input" type="password" placeholder="nvapi-..." style="flex:1; background:#090909; color:#E5E5E5; border:1px solid #292929; border-radius:4px; padding:4px 8px; font-size:11px;" />
      <button id="btn-save-key" class="btn" style="background:#1C1C1C; border-color:#76b900; color:#76b900;">Save</button>
    </div>
    <div id="key-feedback" style="font-size:11px; color:#999999;"></div>
  </div>

  <div id="skills-drawer" class="skills-drawer">
    <input id="skills-search" class="skills-search" type="text" placeholder="Filter Antigravity skills..." />
    <div id="skills-list" class="skills-list"></div>
  </div>

  <div id="messages" class="messages" role="log" aria-live="polite" aria-label="Chat messages"></div>
  <button id="jump-latest" style="display:none; position:fixed; bottom:110px; right:18px; z-index:40; background:#1f1f24; color:#e5e5e5; border:1px solid #333; border-radius:999px; padding:4px 10px; font-size:11px; cursor:pointer; box-shadow:0 4px 12px rgba(0,0,0,0.4);">↓ Latest</button>
  <div id="thinking" class="thinking">
    <div class="dot-pulse"><span></span><span></span><span></span></div>
    <span id="thinking-label">Working... 0.0s</span>
  </div>

  <div id="pending-bar" class="pending-bar">
    <span id="pending-label" style="color:#E5E5E5;">0 Files With Changes</span>
    <div style="display:flex; gap:4px;">
      <button id="btn-reject-all" class="code-btn">Reject all</button>
      <button id="btn-accept-all" class="code-btn" style="border-color:#76b900; color:#76b900;">Accept all</button>
    </div>
  </div>

  <div class="input-area">
    <div class="input-card">
      <div id="slash-menu" class="slash-menu"></div>
      <div id="plus-menu" class="plus-menu">
        <button class="plus-item" onclick="closePlus(); document.getElementById('img-file').click()">🖼 Upload Image</button>
        <button class="plus-item" onclick="closePlus(); vscode.postMessage({type:'getContext'})">📄 Active File</button>
        <button class="plus-item" onclick="closePlus(); vscode.postMessage({type:'getProblems'})">⚠ Problems</button>
        <button class="plus-item" onclick="closePlus(); vscode.postMessage({type:'getTerminal'})">❯ Terminal Selection</button>
        <button class="plus-item" onclick="closePlus(); quickPrompt('Explain this code clearly')">💡 Explain</button>
        <button class="plus-item" onclick="closePlus(); quickPrompt('Find and fix any bugs in this code')">🔧 Fix Bugs</button>
      </div>
      <input id="img-file" type="file" accept="image/*" multiple style="position:fixed;left:-9999px;opacity:0;pointer-events:none;" />
      <div id="ctx-chip" style="display:none; font-size:11px; color:#76b900;"></div>
      <div id="img-preview" style="display:none; gap:8px; flex-wrap:wrap; padding-top:4px;"></div>
      <div id="img-divider" class="img-divider"></div>
      <textarea id="input" rows="2" placeholder="Ask anything, @ to mention, / for actions"></textarea>
      <div class="input-actions">
        <div style="display:flex; align-items:center; gap:6px; min-width:0; flex:1;">
          <button id="btn-plus" class="code-btn" title="Attach context or image" style="border-radius:50%; width:24px; height:24px; padding:0; font-size:14px; flex-shrink:0; border-color:#292929; color:#A0A0A0;">+</button>
          <select id="mode-select" title="Agent Mode" style="background:transparent; color:#A0A0A0; border:1px solid #292929; border-radius:4px; font-size:11px; padding:1px 4px; outline:none;">
            <option value="act">Act</option>
            <option value="plan">Plan</option>
            <option value="review">Review</option>
            <option value="chat">Chat</option>
          </select>
          <select id="model-select" style="max-width:180px; background:transparent; color:#A0A0A0; border:none; font-size:11px; padding:2px 4px; outline:none;"></select>
          <span id="usage-pill" style="font-size:11px; color:#777; white-space:nowrap; margin-left:4px;">0 RPM • 0 / 128,000 tok</span>
          <span id="status-hint" style="display:none;"></span>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          <button id="btn-stop" class="btn" style="display:none; background:#252525; border-color:#3a3a3a; color:#E5E5E5;">Stop</button>
          <button id="btn-send" class="send-circle" title="Send" style="width:36px; height:36px; font-size:15px;">➜</button>
        </div>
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
    html = html.replace(/^---+$/gm, '<hr style="border:none; border-top:1px solid #2a2a2e; margin:8px 0;"/>');
    html = html.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
    html = html.replace(/\\*([^*\\n]+)\\*/g, '<em>$1</em>');
    html = html.replace(/\`([^\`]+)\`/g, (_, code) => {
      if ((code.includes('/') || code.includes('\\\\') || /\\.(ts|tsx|js|jsx|json|md|py|css|html|svg|png|yml|yaml|txt)$/i.test(code.trim())) && !code.includes(' ') && !code.includes('*')) {
        return '<code class="file-link" data-path="' + code.trim() + '" style="cursor:pointer; color:#60a5fa; text-decoration:underline;" onclick="vscode.postMessage({type:this.dataset.t,path:this.dataset.path})" data-t="openFile">' + code + '</code>';
      }
      return '<code>' + code + '</code>';
    });
    html = html.replace(/((?:^\\|.+\\|\\r?\\n?)+)/gm, (tbl) => {
      const rows = tbl.trim().split(/\\r?\\n/).filter(r => r.trim().startsWith('|'));
      if (rows.length < 2 || !/^\\|[\\s:-|]+\\|$/.test(rows[1].trim())) return tbl;
      const parseRow = (r) => r.trim().replace(/^\\||\\|$/g, '').split('|').map(c => c.trim());
      const ths = parseRow(rows[0]).map(c => '<th style="text-align:left; padding:6px 8px; border:1px solid #2a2a2e; background:#16161a; color:#fff;">' + c + '</th>').join('');
      const trs = rows.slice(2).map(r => '<tr>' + parseRow(r).map(c => '<td style="padding:6px 8px; border:1px solid #2a2a2e; vertical-align:top;">' + c + '</td>').join('') + '</tr>').join('');
      return '<table style="width:100%; border-collapse:collapse; margin:8px 0; font-size:12px;"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table>';
    });
    html = html.replace(/^[\\-\\*] (.*)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>[\\s\\S]*?<\\/li>)(?:\\r?\\n(?=<li))?/g, '$1');
    html = html.replace(/((?:<li>.*?<\\/li>\\r?\\n?)+)/g, '<ul>$1</ul>');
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
      d.innerHTML = formatText(text) + '<div class="msg-footer" style="display:flex; align-items:center; gap:8px; margin-top:6px;"><button class="code-btn" title="Copy" style="border:none; padding:2px; color:#888; display:inline-flex; align-items:center;" onclick="copyMsg(this, ' + msgIdx + ')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>';
    } else {
      const msgIdx = codeStore.length;
      codeStore.push(text);
      d.innerHTML = escapeHtml(text).replace(/\\n/g, '<br/>') + '<div class="msg-footer" style="display:flex; justify-content:flex-end; margin-top:4px;"><button class="code-btn" title="Copy" style="border:none; padding:2px; color:rgba(240,253,244,0.75); display:inline-flex; align-items:center;" onclick="copyMsg(this, ' + msgIdx + ')"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>';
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
        document.getElementById('skills-count').textContent = selectedSkills.size + '/' + allSkills.length;
        renderSkills(skillsSearch.value);
        vscode.postMessage({ type: 'toggleSkill', name: s.name });
      };
      skillsList.appendChild(chip);
    });
  }

  let turnStartMs = 0;
  let turnTimer = null;
  let activeWorkedEl = null;
  let activeWorkedSummary = null;
  let activeWorkedList = null;
  let currentActionText = 'Working';
  const thinkingLabel = document.getElementById('thinking-label');
  function setBusy(busy) {
    sendBtn.disabled = busy;
    stopBtn.style.display = busy ? 'inline-block' : 'none';
    thinkingEl.classList.toggle('active', busy);
    if (busy) {
      turnStartMs = Date.now();
      currentActionText = 'Working';
      activeWorkedEl = document.createElement('details');
      activeWorkedEl.className = 'worked-for';
      activeWorkedEl.open = true;
      activeWorkedSummary = document.createElement('summary');
      activeWorkedSummary.textContent = 'Working  0s ⌄';
      activeWorkedList = document.createElement('div');
      activeWorkedList.className = 'worked-for-list';
      activeWorkedEl.appendChild(activeWorkedSummary);
      activeWorkedEl.appendChild(activeWorkedList);
      messagesEl.appendChild(activeWorkedEl);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      thinkingLabel.textContent = 'Working... 0.0s';
      if (turnTimer) clearInterval(turnTimer);
      turnTimer = setInterval(() => {
        const s = ((Date.now() - turnStartMs) / 1000).toFixed(0);
        const s1 = ((Date.now() - turnStartMs) / 1000).toFixed(1);
        thinkingLabel.textContent = currentActionText + '... ' + s1 + 's';
        if (activeWorkedSummary) activeWorkedSummary.textContent = currentActionText + '  ' + s + 's ⌄';
      }, 200);
    } else if (turnTimer) {
      clearInterval(turnTimer);
      turnTimer = null;
    }
  }

  let streamingEl = null;
  let streamingText = '';

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'state' || m.type === 'keyUpdated') {
      if (m.models) {
        const modelHint = (id) => {
          const s = id.toLowerCase();
          if (s.includes('vl') || s.includes('omni')) return 'Vision & multimodal';
          if (s.includes('reason')) return 'Deep reasoning';
          if (s.includes('starcoder') || s.includes('coder') || s.includes('laguna')) return 'Code & completion';
          if (s.includes('flash') || s.includes('lightning') || s.includes('bolt') || s.includes('mini') || s.includes('4b')) return 'Fast & lightweight';
          if (s.includes('ultra') || s.includes('550b') || s.includes('pro')) return 'Complex tasks';
          return 'General coding & chat';
        };
        modelSelect.innerHTML = '';
        const groups = new Map();
        const listModels = (m.models && m.models.length) ? m.models : [m.model || 'qwen/qwen4-35b-a3b'];
        listModels.forEach(id => {
          const prefix = id.includes('/') ? id.split('/')[0].toUpperCase() : 'OTHER';
          if (!groups.has(prefix)) groups.set(prefix, []);
          groups.get(prefix).push(id);
        });
        groups.forEach((ids, label) => {
          const og = document.createElement('optgroup');
          og.label = label;
          ids.forEach(id => {
            const o = document.createElement('option');
            o.value = id;
            const shortName = id.includes('/') ? id.split('/').slice(1).join('/') : id;
            o.textContent = shortName + ' — ' + modelHint(id);
            if (id === m.model) o.selected = true;
            og.appendChild(o);
          });
          modelSelect.appendChild(og);
        });
      }
      if (m.skills) {
        allSkills = m.skills;
        selectedSkills = new Set(m.selectedSkills || []);
        document.getElementById('skills-count').textContent = selectedSkills.size + '/' + allSkills.length;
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
          renderImgPreview();
        }
      } else if (m.type === 'toolLog') {
      const t = m.log.tool;
      const a = m.log.args || {};
      if (t === 'edit_file' || t === 'write_file') currentActionText = 'Editing ' + (a.path || 'file');
      else if (t === 'read_file') currentActionText = 'Reading ' + (a.path || 'file');
      else if (t === 'run_command') currentActionText = 'Running ' + String(a.command || 'command').slice(0, 32);
      else if (t === 'grep_search' || t === 'list_files') currentActionText = 'Searching workspace';
      else currentActionText = 'Running ' + t;
      const det = document.createElement('details');
      det.className = 'tool-row';
      const sum = document.createElement('summary');
      const icon = t === 'read_file' ? '📄' : (t === 'edit_file' || t === 'write_file' ? '✏️' : (t === 'run_command' ? '💻' : (t === 'grep_search' || t === 'list_files' ? '🔍' : '⚡')));
      const label = t === 'edit_file' || t === 'write_file' ? 'Edited ' + (a.path || 'file') : (t === 'read_file' ? 'Read ' + (a.path || 'file') : (t === 'run_command' ? 'Ran ' + String(a.command || '').slice(0, 36) : (t === 'grep_search' || t === 'list_files' ? 'Searched ' + (a.query || a.path || 'workspace') : t)));
      sum.textContent = icon + ' ' + label + ' ▸';
      const pre = document.createElement('pre');
      pre.textContent = m.log.result ? String(m.log.result) : JSON.stringify(a, null, 2);
      det.appendChild(sum);
      det.appendChild(pre);
      (activeWorkedList || messagesEl).appendChild(det);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (m.type === 'sessions') {
      allSessions = m.sessions || [];
      const active = allSessions.find(s => s.id === m.activeSessionId);
      document.getElementById('hdr-title').textContent = active ? active.title : 'New Chat';
      renderHistoryDrawer(document.getElementById('history-search').value || '');
      sessionSelect.innerHTML = '';
      allSessions.forEach(s => {
        const o = document.createElement('option');
        o.value = s.id; o.textContent = s.title;
        if (s.id === m.activeSessionId) o.selected = true;
        sessionSelect.appendChild(o);
      });
      messagesEl.innerHTML = '';
      const hist = (m.history || []).filter(h => h.role === 'user' || h.role === 'assistant');
      if (hist.length === 0) {
        renderEmptyState();
      } else {
        hist.forEach(h => {
          const txt = Array.isArray(h.content) ? h.content.map(p => p.text || '[Image]').join(' ') : (h.content || '');
          addMsg(h.role, txt);
        });
      }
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
      const nearBottom = (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight) < 120;
      streamingEl.innerHTML = formatText(streamingText) + '<span class="blink-caret">▍</span>';
      if (nearBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (m.type === 'approvalRequest') {
      const card = document.createElement('div');
      card.className = 'msg assistant';
      card.style.cssText = 'border:1px solid #333; background:#141418; padding:10px; border-radius:8px; display:flex; flex-direction:column; gap:8px;';
      const badge = m.risk === 'high' ? '🔴 High' : (m.risk === 'medium' ? '🟡 Medium' : '🟢 Low');
      const preview = escapeHtml(JSON.stringify(m.args || {}).slice(0, 140));
      card.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;"><strong>Approve <code>' + escapeHtml(m.tool) + '</code>?</strong><span>' + badge + '</span></div>' +
        '<div style="font-size:11px; color:#A0A0A0; font-family:monospace; word-break:break-all;">' + preview + '</div>' +
        '<div style="display:flex; gap:6px;">' +
        '<button class="code-btn ap-once" style="color:#4ade80; border-color:#22543d;">Allow once</button>' +
        '<button class="code-btn ap-always" style="color:#60a5fa; border-color:#1e3a8a;">Always allow</button>' +
        '<button class="code-btn ap-deny" style="color:#f87171; border-color:#7f1d1d;">Deny</button>' +
        '</div>';
      const sendResp = (allow, always) => {
        vscode.postMessage({ type: 'approvalResponse', id: m.id, tool: m.tool, allow, always });
        card.innerHTML = '<div style="font-size:11px; color:#888;">' + (allow ? (always ? '✓ Always allowed ' : '✓ Allowed ') : '✕ Denied ') + '<code>' + escapeHtml(m.tool) + '</code></div>';
      };
      card.querySelector('.ap-once').onclick = () => sendResp(true, false);
      card.querySelector('.ap-always').onclick = () => sendResp(true, true);
      card.querySelector('.ap-deny').onclick = () => sendResp(false, false);
      messagesEl.appendChild(card);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (m.type === 'sessionTitle') {
      if (m.title) document.getElementById('hdr-title').textContent = m.title;
    } else if (m.type === 'reply') {
      if (m.title) document.getElementById('hdr-title').textContent = m.title;
      if (streamingEl) { streamingEl.remove(); streamingEl = null; streamingText = ''; }
      const elapsed = turnStartMs ? ((Date.now() - turnStartMs) / 1000).toFixed(0) : null;
      if (activeWorkedEl && activeWorkedSummary) {
        activeWorkedSummary.textContent = 'Worked for ' + (elapsed || '0') + 's >';
        activeWorkedEl.open = false;
        activeWorkedEl = null;
        activeWorkedSummary = null;
        activeWorkedList = null;
      }
      addMsg('assistant', m.text);
      if (Array.isArray(m.fileChanges) && m.fileChanges.length > 0) {
        const fcCard = document.createElement('div');
        fcCard.className = 'file-changes-card';
        const hdr = document.createElement('div');
        hdr.className = 'file-changes-hdr';
        hdr.innerHTML = '<span>Changed ' + m.fileChanges.length + ' file(s)</span>';
        const hdrBtns = document.createElement('div');
        hdrBtns.style.cssText = 'display:flex; gap:4px;';
        const accAll = document.createElement('button');
        accAll.className = 'code-btn';
        accAll.textContent = 'Accept all';
        accAll.onclick = () => fcCard.remove();
        const rejAll = document.createElement('button');
        rejAll.className = 'code-btn';
        rejAll.textContent = 'Reject all';
        rejAll.onclick = () => {
          m.fileChanges.forEach(fc => vscode.postMessage({ type: 'rejectFileChange', path: fc.path }));
          fcCard.remove();
        };
        hdrBtns.appendChild(accAll);
        hdrBtns.appendChild(rejAll);
        hdr.appendChild(hdrBtns);
        fcCard.appendChild(hdr);
        m.fileChanges.forEach(fc => {
          const row = document.createElement('div');
          row.className = 'file-change-row';
          row.innerHTML = '<span style="display:flex; align-items:center; gap:6px; overflow:hidden; white-space:nowrap;" title="' + fc.rel + '"><span class="fc-open" style="background:#1f1f1f; border:1px solid #2e2e2e; border-radius:4px; padding:1px 6px; cursor:pointer; color:#e5e5e5; overflow:hidden; text-overflow:ellipsis;">' + fc.name + '</span> <span style="color:#4ade80; font-weight:600;">+' + fc.added + '</span> <span style="color:#f87171; font-weight:600;">-' + fc.removed + '</span></span>';
          const openEl = row.querySelector('.fc-open');
          if (openEl) openEl.onclick = () => vscode.postMessage({ type: 'openFile', path: fc.path });
          const rBtns = document.createElement('div');
          rBtns.style.cssText = 'display:flex; gap:4px; flex-shrink:0;';
          const rev = document.createElement('button');
          rev.className = 'code-btn';
          rev.textContent = 'Review';
          rev.onclick = () => vscode.postMessage({ type: 'reviewFileChange', path: fc.path });
          const rej = document.createElement('button');
          rej.className = 'code-btn';
          rej.textContent = 'Reject';
          rej.onclick = () => { vscode.postMessage({ type: 'rejectFileChange', path: fc.path }); row.remove(); };
          const acc = document.createElement('button');
          acc.className = 'code-btn';
          acc.textContent = 'Accept';
          acc.style.color = '#4ade80';
          acc.onclick = () => row.remove();
          rBtns.appendChild(acc);
          rBtns.appendChild(rev);
          rBtns.appendChild(rej);
          row.appendChild(rBtns);
          fcCard.appendChild(row);
        });
        messagesEl.appendChild(fcCard);
        const pendingBar = document.getElementById('pending-bar');
        document.getElementById('pending-label').textContent = m.fileChanges.length + ' File' + (m.fileChanges.length > 1 ? 's' : '') + ' With Changes';
        pendingBar.classList.add('active');
        document.getElementById('btn-accept-all').onclick = () => { fcCard.remove(); pendingBar.classList.remove('active'); };
        document.getElementById('btn-reject-all').onclick = () => {
          m.fileChanges.forEach(fc => vscode.postMessage({ type: 'rejectFileChange', path: fc.path }));
          fcCard.remove();
          pendingBar.classList.remove('active');
        };
      }
      if (typeof m.turnIndex === 'number') {
        const undoBar = document.createElement('div');
        undoBar.style.cssText = 'display:flex; justify-content:flex-end; margin-top:-4px;';
        const undoBtn = document.createElement('button');
        undoBtn.className = 'code-btn';
        undoBtn.textContent = '↩ Undo at this point';
        undoBtn.onclick = () => vscode.postMessage({ type: 'undoToTurn', turnIndex: m.turnIndex });
        undoBar.appendChild(undoBtn);
        messagesEl.appendChild(undoBar);
      }
      setBusy(false);
    } else if (m.type === 'usageStats') {
      const up = document.getElementById('usage-pill');
      if (up) up.textContent = (m.rpm || 0) + ' RPM • ' + Number(m.totalTokens || 0).toLocaleString() + ' / ' + Number(m.tokenLimit || 128000).toLocaleString() + ' tok';
    } else if (m.type === 'apiKeyStatus') {
      document.getElementById('key-status-badge').textContent = m.ok ? (m.masked || 'Configured') : 'Not configured';
      document.getElementById('key-status-badge').style.color = m.ok ? '#76b900' : '#f28b82';
      document.getElementById('key-feedback').textContent = m.message || '';
    } else if (m.type === 'error') {
      if (streamingEl) { streamingEl.remove(); streamingEl = null; streamingText = ''; }
      addMsg('assistant', 'Error: ' + m.text);
      setBusy(false);
    }
  });

  let allSessions = [];
  const historyDrawer = document.getElementById('history-drawer');
  const historySearch = document.getElementById('history-search');
  const historyList = document.getElementById('history-list');
  function renderHistoryDrawer(filter) {
    const q = (filter || '').toLowerCase();
    historyList.innerHTML = '';
    allSessions.filter(s => s.title.toLowerCase().includes(q)).forEach(s => {
      const row = document.createElement('div');
      row.className = 'history-item' + (s.id === sessionSelect.value ? ' active' : '');
      row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:6px;';
      const titleSpan = document.createElement('span');
      titleSpan.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;';
      titleSpan.textContent = (s.pinned ? '📌 ' : '') + s.title;
      titleSpan.onclick = () => {
        historyDrawer.classList.remove('open');
        vscode.postMessage({ type: 'switchSession', id: s.id });
      };
      const actions = document.createElement('span');
      actions.style.cssText = 'display:flex; gap:4px; flex-shrink:0;';
      const pinBtn = document.createElement('button');
      pinBtn.className = 'code-btn'; pinBtn.textContent = '📌'; pinBtn.title = s.pinned ? 'Unpin' : 'Pin';
      pinBtn.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: 'pinSession', id: s.id }); };
      const renBtn = document.createElement('button');
      renBtn.className = 'code-btn'; renBtn.textContent = '✏️'; renBtn.title = 'Rename';
      renBtn.onclick = (e) => { e.stopPropagation(); const t = prompt('Rename conversation:', s.title); if (t) vscode.postMessage({ type: 'renameSession', id: s.id, title: t }); };
      const delBtn = document.createElement('button');
      delBtn.className = 'code-btn'; delBtn.textContent = '🗑'; delBtn.title = 'Delete';
      delBtn.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: 'deleteSession', id: s.id }); };
      actions.appendChild(pinBtn); actions.appendChild(renBtn); actions.appendChild(delBtn);
      row.appendChild(titleSpan); row.appendChild(actions);
      historyList.appendChild(row);
    });
  }
  function renderEmptyState() {
    const el = document.createElement('div');
    el.className = 'empty-state';
    el.innerHTML = '<div style="font-size:14px; font-weight:600; color:var(--vscode-editor-foreground);">TharunPilot <span style="color:#4ade80; font-size:11px;">TK</span></div>' +
      '<div style="font-size:12px; color:var(--vscode-descriptionForeground);">Lightweight AI coding agent for VS Code &amp; Antigravity IDE. Ask questions, edit files, run commands, or invoke skills.</div>' +
      '<button class="empty-prompt" data-t="setApiKey" onclick="vscode.postMessage({type:this.dataset.t})">🔑 Set API Key (NVIDIA, OpenAI, Gemini, Groq, OpenRouter)</button>' +
      '<button class="empty-prompt" onclick="quickPrompt(\\'Explain the current workspace architecture\\')">Explain the current workspace architecture</button>' +
      '<button class="empty-prompt" onclick="quickPrompt(\\'Find and fix any bugs in the active file\\')">Find and fix any bugs in the active file</button>' +
      '<button class="empty-prompt" onclick="document.getElementById(\\'btn-skills\\').click()">Browse &amp; enable Antigravity Skills</button>';
    messagesEl.appendChild(el);
  }
  document.getElementById('btn-close-history').onclick = () => historyDrawer.classList.remove('open');
  document.getElementById('btn-history').onclick = () => {
    overflowMenu.classList.remove('open');
    settingsDrawer.classList.remove('open');
    skillsDrawer.classList.remove('open');
    historyDrawer.classList.toggle('open');
    renderHistoryDrawer(historySearch.value);
  };
  historySearch.oninput = () => renderHistoryDrawer(historySearch.value);

  const overflowMenu = document.getElementById('overflow-menu');
  const settingsDrawer = document.getElementById('settings-drawer');
  document.getElementById('btn-more').onclick = (e) => { e.stopPropagation(); overflowMenu.classList.toggle('open'); };
  document.addEventListener('click', (e) => {
    if (!overflowMenu.contains(e.target) && e.target.id !== 'btn-more') overflowMenu.classList.remove('open');
  });
  btnSkills.onclick = () => { overflowMenu.classList.remove('open'); settingsDrawer.classList.remove('open'); skillsDrawer.classList.toggle('open'); };
  skillsSearch.oninput = () => renderSkills(skillsSearch.value);
  modelSelect.onchange = () => vscode.postMessage({ type: 'setModel', model: modelSelect.value });
  sessionSelect.onchange = () => vscode.postMessage({ type: 'switchSession', id: sessionSelect.value });
  document.getElementById('btn-del-session').onclick = () => { overflowMenu.classList.remove('open'); vscode.postMessage({ type: 'deleteSession' }); };
  document.getElementById('btn-new').onclick = () => vscode.postMessage({ type: 'newChat' });
  document.getElementById('btn-key').onclick = () => {
    overflowMenu.classList.remove('open');
    skillsDrawer.classList.remove('open');
    settingsDrawer.classList.toggle('open');
    vscode.postMessage({ type: 'getApiKeyStatus' });
  };
  document.getElementById('btn-save-key').onclick = () => {
    const val = document.getElementById('api-key-input').value.trim();
    vscode.postMessage({ type: 'saveApiKey', key: val });
    document.getElementById('api-key-input').value = '';
  };
  document.getElementById('btn-export').onclick = () => { overflowMenu.classList.remove('open'); vscode.postMessage({ type: 'exportChat' }); };
  document.getElementById('btn-undo').onclick = () => { overflowMenu.classList.remove('open'); vscode.postMessage({ type: 'undoLastEdit' }); };
  document.getElementById('btn-clear').onclick = () => { overflowMenu.classList.remove('open'); messagesEl.innerHTML = ''; vscode.postMessage({ type: 'clearChat' }); };
  stopBtn.onclick = () => { vscode.postMessage({ type: 'stopChat' }); setBusy(false); };

  let reqTimestamps = [];
  function updateRpm() {
    const now = Date.now();
    reqTimestamps = reqTimestamps.filter(t => now - t < 60000);
    document.getElementById('status-hint').textContent = 'NVIDIA NIM • ' + reqTimestamps.length + '/40 RPM';
  }
  setInterval(updateRpm, 5000);
  updateRpm();

  let attachedImages = [];
  const imgPreviewEl = document.getElementById('img-preview');
  const imgDividerEl = document.getElementById('img-divider');
  const imgFileEl = document.getElementById('img-file');
  function renderImgPreview() {
    imgPreviewEl.innerHTML = '';
    if (attachedImages.length === 0 && !attachedContext) {
      imgPreviewEl.style.display = 'none';
      imgDividerEl.style.display = 'none';
      return;
    }
    imgPreviewEl.style.display = 'flex';
    imgDividerEl.style.display = 'block';
    if (attachedContext) {
      const wrap = document.createElement('div');
      wrap.className = 'img-thumb-wrap';
      const tile = document.createElement('div');
      tile.className = 'img-thumb';
      tile.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;background:#191919;color:#E5E5E5;font-size:9px;padding:2px;text-align:center;overflow:hidden;';
      tile.title = attachedContext.name;
      tile.innerHTML = '<span style="font-size:14px;">📄</span><span style="max-width:40px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + attachedContext.name + '</span>';
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'img-remove-btn';
      rmBtn.textContent = '×';
      rmBtn.title = 'Remove attachment';
      rmBtn.setAttribute('aria-label', 'Remove attachment');
      rmBtn.onclick = (ev) => { ev.stopPropagation(); attachedContext = null; renderImgPreview(); };
      wrap.appendChild(tile);
      wrap.appendChild(rmBtn);
      imgPreviewEl.appendChild(wrap);
    }
    attachedImages.forEach((url, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'img-thumb-wrap';
      const img = document.createElement('img');
      img.src = url;
      img.className = 'img-thumb';
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'img-remove-btn';
      rmBtn.textContent = '×';
      rmBtn.title = 'Remove attachment';
      rmBtn.setAttribute('aria-label', 'Remove attachment');
      rmBtn.onclick = (ev) => { ev.stopPropagation(); attachedImages.splice(idx, 1); renderImgPreview(); };
      wrap.appendChild(img);
      wrap.appendChild(rmBtn);
      imgPreviewEl.appendChild(wrap);
    });
  }
  function addImageFile(file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        attachedImages.push(reader.result);
        renderImgPreview();
      }
    };
    reader.readAsDataURL(file);
  }
  const plusMenuEl = document.getElementById('plus-menu');
  function closePlus() { plusMenuEl.classList.remove('open'); }
  document.getElementById('btn-plus').onclick = (e) => { e.stopPropagation(); plusMenuEl.classList.toggle('open'); };
  document.addEventListener('click', (e) => {
    if (!plusMenuEl.contains(e.target) && e.target.id !== 'btn-plus') closePlus();
  });

  const slashMenuEl = document.getElementById('slash-menu');
  const builtinCommands = [
    { name: '/plan', desc: 'Create a step-by-step implementation plan' },
    { name: '/explain', desc: 'Explain active file or selection' },
    { name: '/fix', desc: 'Find and fix bugs' },
    { name: '/test', desc: 'Write unit tests' },
    { name: '/commit', desc: 'Generate Conventional Commit' }
  ];
  function renderSlashMenu(filter) {
    const q = filter.toLowerCase();
    const items = [
      ...builtinCommands.filter(c => c.name.includes(q)),
      ...allSkills.filter(s => ('/' + s.name).toLowerCase().includes(q)).map(s => ({ name: '/' + s.name, desc: s.description || 'Skill', skill: s.name }))
    ];
    slashMenuEl.innerHTML = '';
    if (items.length === 0) { slashMenuEl.classList.remove('open'); return; }
    items.slice(0, 12).forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'slash-item' + (i === 0 ? ' active' : '');
      row.innerHTML = '<span><b>' + it.name + '</b></span><span style="opacity:0.65; font-size:10px;">' + it.desc.slice(0, 36) + '</span>';
      row.onclick = () => {
        if (it.skill) {
          vscode.postMessage({ type: 'toggleSkill', name: it.skill, enabled: true });
          inputEl.value = inputEl.value.replace(/\\/\\S*$/, '@' + it.skill + ' ');
        } else {
          inputEl.value = it.name + ' ';
        }
        slashMenuEl.classList.remove('open');
        inputEl.focus();
      };
      slashMenuEl.appendChild(row);
    });
    slashMenuEl.classList.add('open');
  }
  const promptHistory = [];
  let historyIdx = -1;
  const jumpBtn = document.getElementById('jump-latest');
  messagesEl.addEventListener('scroll', () => {
    const dist = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
    jumpBtn.style.display = dist > 80 ? 'block' : 'none';
  });
  jumpBtn.onclick = () => { messagesEl.scrollTop = messagesEl.scrollHeight; jumpBtn.style.display = 'none'; };

  inputEl.addEventListener('input', () => {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + 'px';
    const slashM = inputEl.value.match(/(?:^|\\s)(\\/\\S*)$/);
    const atM = inputEl.value.match(/(?:^|\\s)(@\\S*)$/);
    if (slashM) {
      renderSlashMenu(slashM[1]);
    } else if (atM) {
      const q = atM[1].toLowerCase();
      const mentions = [
        { name: '@file ', desc: 'Attach workspace file' },
        { name: '@folder', desc: 'Attach workspace folder tree' },
        { name: '@git', desc: 'Attach git status & diff' },
        { name: '@terminal', desc: 'Attach terminal selection' },
        { name: '@output', desc: 'Attach output/clipboard' },
        { name: '@web ', desc: 'Fetch URL content' }
      ].filter(x => x.name.includes(q));
      slashMenuEl.innerHTML = '';
      if (mentions.length === 0) { slashMenuEl.classList.remove('open'); return; }
      mentions.forEach((it, i) => {
        const row = document.createElement('div');
        row.className = 'slash-item' + (i === 0 ? ' active' : '');
        row.innerHTML = '<span><b>' + it.name + '</b></span><span style="opacity:0.65; font-size:10px;">' + it.desc + '</span>';
        row.onclick = () => {
          inputEl.value = inputEl.value.replace(/@\\S*$/, it.name);
          slashMenuEl.classList.remove('open');
          inputEl.focus();
        };
        slashMenuEl.appendChild(row);
      });
      slashMenuEl.classList.add('open');
    } else {
      slashMenuEl.classList.remove('open');
    }
  });
  imgFileEl.onchange = () => {
    Array.from(imgFileEl.files || []).forEach(addImageFile);
    imgFileEl.value = '';
  };
  inputEl.addEventListener('paste', (e) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      let handled = false;
      for (const f of files) {
        if (f.type && f.type.startsWith('image/')) { handled = true; addImageFile(f); }
      }
      if (handled) { e.preventDefault(); return; }
    }
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) { e.preventDefault(); addImageFile(f); }
      }
    }
  });
  inputEl.addEventListener('dragover', (e) => { e.preventDefault(); });
  inputEl.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    let hasImg = false;
    for (const f of files) {
      if (f.type && f.type.startsWith('image/')) { hasImg = true; addImageFile(f); }
    }
    if (hasImg) e.preventDefault();
  });

  function send() {
    let text = inputEl.value.trim();
    if (!text && attachedImages.length === 0) return;
    const slashMap = {
      '/plan': 'Create a clear, step-by-step implementation plan for the following request. Do not write code yet, just the plan:',
      '/explain': 'Explain the active file or selection clearly.',
      '/fix': 'Find and fix any bugs or issues in the active file or selection.',
      '/test': 'Write comprehensive unit tests for the active file or selection.',
      '/commit': 'Run git diff and generate a concise Conventional Commit message.'
    };
    const slashMatch = text.match(/^(\\/\\S+)\\s*([\\s\\S]*)$/);
    if (slashMatch && slashMap[slashMatch[1]]) {
      const rest = slashMatch[2].trim();
      text = slashMap[slashMatch[1]] + (rest ? '\\n\\n' + rest : '');
    }
    inputEl.value = '';
    const imgs = attachedImages.slice();
    attachedImages = [];
    renderImgPreview();
    addMsg('user', text || '[Image attached]');
    if (attachedContext) {
      text += '\\n\\n[Attached ' + attachedContext.name + ']:\\n\\\`\\\`\\\`\\n' + attachedContext.text + '\\n\\\`\\\`\\\`';
      attachedContext = null;
      renderImgPreview();
    }
    setBusy(true);
    reqTimestamps.push(Date.now());
    updateRpm();
    vscode.postMessage({ type: 'sendChat', text, images: imgs });
  }
  sendBtn.onclick = send;
  inputEl.onkeydown = (e) => {
    if (e.key === 'ArrowUp' && inputEl.selectionStart === 0 && promptHistory.length > 0) {
      e.preventDefault();
      if (historyIdx < promptHistory.length - 1) historyIdx++;
      inputEl.value = promptHistory[promptHistory.length - 1 - historyIdx];
      return;
    }
    if (e.key === 'ArrowDown' && historyIdx >= 0 && inputEl.selectionStart === inputEl.value.length) {
      e.preventDefault();
      historyIdx--;
      inputEl.value = historyIdx >= 0 ? promptHistory[promptHistory.length - 1 - historyIdx] : '';
      return;
    }
    if (slashMenuEl.classList.contains('open')) {
      const items = Array.from(slashMenuEl.querySelectorAll('.slash-item'));
      let idx = items.findIndex(el => el.classList.contains('active'));
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length) {
          if (idx >= 0) items[idx].classList.remove('active');
          items[(idx + 1) % items.length].classList.add('active');
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length) {
          if (idx >= 0) items[idx].classList.remove('active');
          items[(idx - 1 + items.length) % items.length].classList.add('active');
        }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (idx >= 0 && items[idx]) items[idx].click();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        slashMenuEl.classList.remove('open');
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  vscode.postMessage({ type: 'init' });
</script>
</body>
</html>`;
}
