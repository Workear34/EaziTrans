import { makeCapability } from '../reasoning.js';
import { registerProvider } from './index.js';
import { OpenAIProvider } from './openai-chat-completions.js';

export class DeepSeekProvider extends OpenAIProvider {
  applyReasoning(body, effort) {
    if (!effort) return;
    if (effort === 'off') {
      body.thinking = { type: 'disabled' };
      return;
    }
    body.thinking = { type: 'enabled' };
    if (effort !== 'on') body.reasoning_effort = effort;
  }
}

registerProvider('deepseek', DeepSeekProvider);

export function getDeepSeekReasoningCapability(modelId) {
  const model = String(modelId || '').trim().toLowerCase();
  if (!model) return null;

  if (/^deepseek(?:-|$)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'high', 'max'],
      defaultEffort: 'high',
      canDisable: true,
      mandatory: false
    });
  }
  return null;
}

export const deepseekProvider = {
  id: 'deepseek',
  name: 'DeepSeek',
  group: 'domestic',
  format: 'openai',
  baseUrl: 'https://api.deepseek.com',
  path: '/chat/completions',
  getReasoningCapability: getDeepSeekReasoningCapability
};

export default deepseekProvider;
