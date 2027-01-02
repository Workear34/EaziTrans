import { makeCapability } from '../reasoning.js';
import { registerProvider } from './index.js';
import { OpenAIProvider } from './openai-chat-completions.js';

export class GLMProvider extends OpenAIProvider {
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

registerProvider('glm', GLMProvider);

export function getGLMReasoningCapability(modelId) {
  const model = String(modelId || '').trim().toLowerCase();
  if (!model) return null;

  if (/^glm-5\.[34](?:$|-)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'high', 'max'],
      defaultEffort: 'max',
      canDisable: false,
      mandatory: true
    });
  }
  if (/^glm-5\.2(?:$|-)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'max',
      canDisable: true,
      mandatory: false
    });
  }
  if (/^glm-5/.test(model) || /^glm-4\.[5-7]/.test(model)) {
    return makeCapability({ supported: true, canDisable: true, mandatory: false });
  }
  return null;
}

export const glmProvider = {
  id: 'glm',
  name: 'GLM',
  group: 'domestic',
  format: 'openai',
  baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  path: '/chat/completions',
  supportsModelList: false,
  getReasoningCapability: getGLMReasoningCapability
};

export default glmProvider;
