import { makeCapability } from '../reasoning.js';
import { registerProvider } from './index.js';
import { OpenAIProvider } from './openai-chat-completions.js';

export class MiniMaxProvider extends OpenAIProvider {
  applyReasoning(body, effort) {
    if (!effort) return;
    if (effort === 'off') {
      body.thinking = { type: 'disabled' };
      return;
    }
    body.thinking = { type: 'adaptive' };
    if (effort !== 'on') body.reasoning_effort = effort;
  }
}

registerProvider('minimax', MiniMaxProvider);

export function getMiniMaxReasoningCapability(modelId) {
  const model = String(modelId || '').trim().toLowerCase();
  if (!model) return null;

  if (
    /^minimax-m4(?:$|-)/.test(model)
    || /^minimax-m3\.1-flash(?:$|-)/.test(model)
    || model === 'minimax-internal-model'
  ) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'max',
      canDisable: false,
      mandatory: true
    });
  }
  if (/^minimax-m3(?:$|-)/.test(model)) {
    return makeCapability({ supported: true, canDisable: true, mandatory: false });
  }
  if (/^deepseek-flash(?:$|-)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'high',
      canDisable: true,
      mandatory: false
    });
  }
  return null;
}

export const minimaxProvider = {
  id: 'minimax',
  name: 'MiniMax',
  group: 'domestic',
  format: 'openai',
  baseUrl: 'https://api.minimax.cn/v1',
  path: '/chat/completions',
  getReasoningCapability: getMiniMaxReasoningCapability
};

export default minimaxProvider;
