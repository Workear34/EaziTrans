import { registerProvider } from './index.js';
import { OpenAIProvider } from './openai-chat-completions.js';

export class OpenRouterProvider extends OpenAIProvider {
  applyReasoning(body, effort) {
    if (!effort) return;
    if (effort === 'off') {
      body.reasoning = { enabled: false };
    } else if (effort === 'on') {
      body.reasoning = { enabled: true };
    } else {
      body.reasoning = { effort };
    }
  }
}

registerProvider('openrouter', OpenRouterProvider);

export const openrouterProvider = {
  id: 'openrouter',
  name: 'OpenRouter',
  group: 'domestic',
  format: 'openai',
  baseUrl: 'https://openrouter.ai/api/v1',
  path: '/chat/completions'
};

export default openrouterProvider;
