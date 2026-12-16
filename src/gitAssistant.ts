import { execSync } from 'child_process';
import { runAgentTurn } from './agent';

export function getBranchDiff(workspaceRoot: string, base = 'main'): string {
  try {
    return execSync(`git diff ${base}...HEAD`, { cwd: workspaceRoot, encoding: 'utf8' }).slice(0, 8000);
  } catch {
    return '';
  }
}

export async function generatePrDescription(apiKey: string, model: string, workspaceRoot: string): Promise<string> {
  const diff = getBranchDiff(workspaceRoot);
  if (!diff) return 'No branch diff found against main.';
  const { reply } = await runAgentTurn({
    apiKey,
    model,
    activeSkills: [],
    messages: [{ role: 'user', content: `Generate a clear GitHub PR title and description for this diff:\n\n${diff}` }]
  });
  return reply;
}

export async function reviewBranchDiff(apiKey: string, model: string, workspaceRoot: string): Promise<string> {
  const diff = getBranchDiff(workspaceRoot);
  if (!diff) return 'No branch diff found.';
  const { reply } = await runAgentTurn({
    apiKey,
    model,
    activeSkills: [],
    messages: [{ role: 'user', content: `Review this git diff for bugs, security issues, and improvements:\n\n${diff}` }]
  });
  return reply;
}
