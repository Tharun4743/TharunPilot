export type ProviderId = 'nvidia' | 'openai' | 'anthropic' | 'gemini' | 'ollama';

export interface ProviderConfig {
  id: ProviderId;
  baseUrl: string;
  defaultModel: string;
}

export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  nvidia: { id: 'nvidia', baseUrl: 'https://integrate.api.nvidia.com/v1', defaultModel: 'qwen/qwen4-35b-a3b' },
  openai: { id: 'openai', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  anthropic: { id: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', defaultModel: 'claude-3-5-sonnet-latest' },
  gemini: { id: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.5-flash' },
  ollama: { id: 'ollama', baseUrl: 'http://localhost:11434/v1', defaultModel: 'qwen2.5-coder' }
};

export function getProviderConfig(id: ProviderId = 'nvidia'): ProviderConfig {
  return PROVIDERS[id] || PROVIDERS.nvidia;
}
