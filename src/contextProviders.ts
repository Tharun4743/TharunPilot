import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

export async function resolveContextMention(query: string, workspaceRoot?: string): Promise<{ name: string; text: string } | null> {
  const q = query.trim();
  if (q.startsWith('@git') && workspaceRoot) {
    try {
      const status = execSync('git status -s', { cwd: workspaceRoot, encoding: 'utf8' });
      const diff = execSync('git diff', { cwd: workspaceRoot, encoding: 'utf8' });
      return { name: '@git', text: `Status:\n${status}\n\nDiff:\n${diff.slice(0, 6000)}` };
    } catch {
      return { name: '@git', text: 'Not a git repository or no changes.' };
    }
  }

  if (q.startsWith('@folder') && workspaceRoot) {
    const entries = fs.readdirSync(workspaceRoot, { withFileTypes: true })
      .filter((e) => e.name !== 'node_modules' && e.name !== '.git')
      .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
    return { name: '@folder', text: entries.join('\n') };
  }

  if (q.startsWith('@web ')) {
    const url = q.slice(5).trim();
    try {
      const res = await fetch(url);
      const html = await res.text();
      const text = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return { name: url, text: text.slice(0, 6000) };
    } catch (err: any) {
      return { name: url, text: `Fetch error: ${err.message}` };
    }
  }

  if (q.startsWith('@file ') && workspaceRoot) {
    const rel = q.slice(6).trim();
    const full = path.resolve(workspaceRoot, rel);
    if (full.startsWith(path.resolve(workspaceRoot)) && fs.existsSync(full)) {
      return { name: rel, text: fs.readFileSync(full, 'utf8').slice(0, 8000) };
    }
  }

  return null;
}

export async function pickWorkspaceFile(): Promise<{ name: string; text: string } | null> {
  const files = await vscode.workspace.findFiles('**/*', '{**/node_modules/**,**/.git/**,**/out/**}', 200);
  const picked = await vscode.window.showQuickPick(
    files.map((f) => vscode.workspace.asRelativePath(f)),
    { placeHolder: 'Select a file to attach as context' }
  );
  if (!picked) return null;
  const uri = files.find((f) => vscode.workspace.asRelativePath(f) === picked);
  if (!uri) return null;
  const doc = await vscode.workspace.openTextDocument(uri);
  return { name: picked, text: doc.getText().slice(0, 8000) };
}
