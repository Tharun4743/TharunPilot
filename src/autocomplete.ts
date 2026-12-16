import * as vscode from 'vscode';

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export function registerInlineAutocomplete(
  context: vscode.ExtensionContext,
  getApiKey: () => PromiseLike<string | undefined>
) {
  let debounceTimer: NodeJS.Timeout | undefined;

  const provider: vscode.InlineCompletionItemProvider = {
    async provideInlineCompletionItems(document, position, _ctx, token) {
      const cfg = vscode.workspace.getConfiguration('nvidiaAgent');
      if (!cfg.get<boolean>('autocompleteEnabled', true)) return [];
      const model = cfg.get<string>('autocompleteModel', 'qwen/qwen4-35b-a3b');
      const apiKey = await getApiKey();
      if (!apiKey) return [];

      if (debounceTimer) clearTimeout(debounceTimer);

      const textBefore = document.getText(
        new vscode.Range(new vscode.Position(Math.max(0, position.line - 20), 0), position)
      );
      if (textBefore.trim().length < 3) return [];

      return new Promise((resolve) => {
        debounceTimer = setTimeout(async () => {
          if (token.isCancellationRequested) return resolve([]);
          try {
            const res = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                model,
                messages: [
                  {
                    role: 'system',
                    content: 'Complete the code at the cursor. Return ONLY the raw completion text, no markdown, no explanation.'
                  },
                  { role: 'user', content: textBefore }
                ],
                max_tokens: 64,
                temperature: 0.1
              })
            });
            if (!res.ok || token.isCancellationRequested) return resolve([]);
            const data: any = await res.json();
            const completion = (data.choices?.[0]?.message?.content || '').replace(/^```[\w]*\n?|```$/g, '');
            if (!completion.trim()) return resolve([]);
            resolve([new vscode.InlineCompletionItem(completion, new vscode.Range(position, position))]);
          } catch {
            resolve([]);
          }
        }, 300);
      });
    }
  };

  context.subscriptions.push(
    vscode.languages.registerInlineCompletionItemProvider({ pattern: '**' }, provider)
  );
}
