import { Provider, registerProvider } from './index.js';
import { langMap } from '../languages.js';

export class ClaudeProvider extends Provider {
  static modelsCursorParam = 'after_id';
  static modelsPageLimit = 1000;

  getHeaders(config) {
    return {
      'x-api-key': config.apiKey,
      'anthropic-version': '2026-10-21'
    };
  }

  applyReasoning(body, config) {
    const effort = config.reasoningEffort;
    if (!effort) return;

    const modes = config.reasoningCapability?.thinkingModes || [];
    if (effort === 'off') {
      if (modes.includes('disabled')) body.thinking = { type: 'disabled' };
      return;
    }

    if (modes.includes('adaptive')) {
      body.thinking = { type: 'adaptive' };
    } else if (modes.includes('enabled')) {
      body.thinking = { type: 'enabled', budget_tokens: 4096 };
    }

    if (effort !== 'on') body.output_config = { effort };
    if (body.thinking) body.max_tokens = 16384;
  }

  buildRequest(text, srcLang, tgtLang, config) {
    const sourceLang = langMap[srcLang] || srcLang;
    const targetLang = langMap[tgtLang] || tgtLang;

    const systemPrompt = config.systemPrompt
      .replace(/{source_lang}/g, sourceLang)
      .replace(/{target_lang}/g, targetLang);

    const userPrompt = config.promptTemplate
      .replace(/{source_lang}/g, sourceLang)
      .replace(/{target_lang}/g, targetLang)
      .replace(/{text}/g, text);

    const body = {
      model: config.model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt }
      ],
      stream: true
    };
    this.applyReasoning(body, config);

    return {
      method: 'POST',
      headers: {
        ...this.getHeaders(config),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    };
  }

  async *stream(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7).trim();
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (!data) continue;

          try {
            const json = JSON.parse(data);

            if (currentEvent === 'content_block_delta') {
              if (json.delta?.type === 'text_delta' && json.delta.text) {
                yield { type: 'text', text: json.delta.text };
              } else if (json.delta?.type === 'thinking_delta' && json.delta.thinking) {
                yield { type: 'reasoning', text: json.delta.thinking };
              }
            } else if (currentEvent === 'message_stop') {
              return;
            }
            // ignore ping, message_start, content_block_start, content_block_stop, message_delta
          } catch {
            // skip malformed JSON
          }

          currentEvent = '';
        }
      }
    }
  }
}

registerProvider('claude', ClaudeProvider);

export const claudeProvider = {
  id: 'claude',
  name: 'Anthropic Claude',
  group: 'original',
  format: 'claude',
  baseUrl: 'https://api.anthropic.com',
  path: '/v1/messages'
};

export default claudeProvider;
