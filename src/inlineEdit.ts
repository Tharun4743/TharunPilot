import * as vscode from 'vscode';
import { runAgentTurn } from './agent';

export function registerInlineEdit(
  context: vscode.ExtensionContext,
  getApiKey: () => PromiseLike<string | undefined>,
  getModel: () => string
) {
  context.subscriptions.push(
    vscode.commands.registerCommand('nvidiaAgent.inlineEdit', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const apiKey = await getApiKey();
      if (!apiKey) return vscode.window.showWarningMessage('Set your NVIDIA API Key first.');

      const instruction = await vscode.window.showInputBox({
        prompt: 'TK Agent Inline Edit: What should I change?',
        placeHolder: 'e.g., Add error handling and JSDoc comments'
      });
      if (!instruction) return;

      const sel = editor.selection;
      const targetText = sel.isEmpty ? editor.document.getText() : editor.document.getText(sel);
      const { reply } = await runAgentTurn({
        apiKey,
        model: getModel(),
        activeSkills: [],
        messages: [
          {
            role: 'user',
            content: `Edit this code according to: "${instruction}". Return ONLY the updated code, no markdown fences.\n\n${targetText}`
          }
        ]
      });

      const updated = reply.replace(/^```[\w]*\n?|```$/g, '').trim();
      const rightDoc = await vscode.workspace.openTextDocument({
        language: editor.document.languageId,
        content: updated
      });
      await vscode.commands.executeCommand('vscode.diff', editor.document.uri, rightDoc.uri, 'TK Agent: Inline Edit Preview');
    })
  );
}
