import { runAgentTurn, ChatMessage } from './agent';
import { AntigravitySkill } from './skillsLoader';

export async function runPlannedWorkflow(params: {
  apiKey: string;
  model: string;
  workspaceRoot?: string;
  activeSkills: AntigravitySkill[];
  goal: string;
}): Promise<{ plan: string; implementation: string; review: string }> {
  const planRes = await runAgentTurn({
    apiKey: params.apiKey,
    model: params.model,
    activeSkills: params.activeSkills,
    messages: [{ role: 'user', content: `Create a concise step-by-step implementation plan for:\n${params.goal}` }]
  });

  const codeRes = await runAgentTurn({
    apiKey: params.apiKey,
    model: params.model,
    workspaceRoot: params.workspaceRoot,
    activeSkills: params.activeSkills,
    messages: [{ role: 'user', content: `Execute this plan in the workspace:\n${planRes.reply}` }]
  });

  const reviewRes = await runAgentTurn({
    apiKey: params.apiKey,
    model: params.model,
    activeSkills: [],
    messages: [{ role: 'user', content: `Review this implementation for bugs or missing edge cases:\n${codeRes.reply}` }]
  });

  return { plan: planRes.reply, implementation: codeRes.reply, review: reviewRes.reply };
}
