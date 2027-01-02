import { makeCapability } from '../reasoning.js';
import { registerProvider } from './index.js';
import { OpenAIProvider } from './openai-chat-completions.js';

export class MoonshotProvider extends OpenAIProvider {
  applyReasoning(body, effort) {
    if (!effort) return;
    if (effort === 'off') {
      body.thinking = { type: 'disabled' };
    } else if (effort === 'on') {
      body.thinking = { type: 'enabled' };
    } else {
      body.reasoning_effort = effort;
    }
  }
}

registerProvider('moonshot', MoonshotProvider);

export function getMoonshotReasoningCapability(modelId) {
  const model = String(modelId || '').trim().toLowerCase();
  if (!model) return null;

  if (/^kimi-k3\.2-flash(?:$|-)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'max',
      canDisable: false,
      mandatory: true
    });
  }
  if (/^kimi-k3(?:\.1-pro(?:-highspeed)?)?(?:$|-)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'high', 'max'],
      defaultEffort: 'max',
      canDisable: false,
      mandatory: true
    });
  }
  if (/^kimi-k2\.7-code(?:$|-)/.test(model)) {
    return makeCapability({ supported: true, canDisable: false, mandatory: true });
  }
  if (/^kimi-k2\.6(?:$|-)/.test(model)) {
    return makeCapability({ supported: true, canDisable: true, mandatory: false });
  }
  return null;
}

export const moonshotProvider = {
  id: 'moonshot',
  name: 'Moonshot',
  group: 'domestic',
  format: 'openai',
  baseUrl: 'https://api.moonshot.cn/v1',
  path: '/chat/completions',
  getReasoningCapability: getMoonshotReasoningCapability
};

export default moonshotProvider;
