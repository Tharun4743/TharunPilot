import * as fs from 'fs';
import * as path from 'path';
import { startCommand } from './terminalManager';
import { runAgentTurn } from './agent';

export function detectTestCommand(workspaceRoot: string): string | null {
  const pkgPath = path.join(workspaceRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg.scripts?.test) return 'npm test';
      if (pkg.devDependencies?.vitest) return 'npx vitest run';
      if (pkg.devDependencies?.jest) return 'npx jest';
    } catch {}
  }
  if (fs.existsSync(path.join(workspaceRoot, 'pytest.ini')) || fs.existsSync(path.join(workspaceRoot, 'pyproject.toml'))) {
    return 'pytest';
  }
  return null;
}

export async function runAndAutoFixTests(apiKey: string, model: string, workspaceRoot: string): Promise<string> {
  const cmd = detectTestCommand(workspaceRoot);
  if (!cmd) return 'No test framework detected.';

  const task = await startCommand(cmd, workspaceRoot, false);
  if (task.exitCode === 0) return `All tests passed (${cmd}).`;

  const { reply } = await runAgentTurn({
    apiKey,
    model,
    workspaceRoot,
    activeSkills: [],
    messages: [{ role: 'user', content: `Tests failed running \`${cmd}\`. Fix the failing code or tests:\n\n${task.output.slice(-4000)}` }]
  });
  return reply;
}
