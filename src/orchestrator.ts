import { runAgentTurn } from './agent';
import { AntigravitySkill } from './skillsLoader';

export async function runPlannedWorkflow(params: {
  apiKey: string;
  model: string;
  workspaceRoot?: string;
  activeSkills: AntigravitySkill[];
  goal: string;
  signal?: AbortSignal;
  onStage?: (stage: 'planner' | 'coder' | 'reviewer', status: string) => void;
}): Promise<{ plan: string; implementation: string; review: string }> {
  params.onStage?.('planner', 'running');
  const planRes = await runAgentTurn({
    apiKey: params.apiKey,
    model: params.model,
    activeSkills: params.activeSkills,
    signal: params.signal,
    messages: [{ role: 'user', content: `Create a concise step-by-step implementation plan for:\n${params.goal}` }]
  });
  params.onStage?.('planner', 'done');

  params.onStage?.('coder', 'running');
  const codeRes = await runAgentTurn({
    apiKey: params.apiKey,
    model: params.model,
    workspaceRoot: params.workspaceRoot,
    activeSkills: params.activeSkills,
    signal: params.signal,
    messages: [{ role: 'user', content: `Execute this plan in the workspace:\n${planRes.reply}` }]
  });
  params.onStage?.('coder', 'done');

  params.onStage?.('reviewer', 'running');
  const reviewRes = await runAgentTurn({
    apiKey: params.apiKey,
    model: params.model,
    activeSkills: [],
    signal: params.signal,
    messages: [{ role: 'user', content: `Review this implementation for bugs or missing edge cases:\n${codeRes.reply}` }]
  });
  params.onStage?.('reviewer', 'done');

  return { plan: planRes.reply, implementation: codeRes.reply, review: reviewRes.reply };
}
