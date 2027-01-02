// src/api/responses.js
import { Provider, registerProvider } from './index.js';
import { langMap } from '../settings.js';

export class ResponsesProvider extends Provider {
  getHeaders(config) {
    return {
      'Authorization': `Bearer ${config.apiKey}`
    };
  }

  applyReasoning(body, effort) {
    if (!effort) return;
    if (effort === 'off') {
      body.reasoning = { effort: 'none' };
    } else if (effort === 'on') {
      body.reasoning = { summary: 'auto' };
    } else {
      body.reasoning = { effort, summary: 'auto' };
    }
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
      instructions: systemPrompt,
      input: [
        { role: 'user', content: userPrompt }
      ],
      stream: true
    };
    this.applyReasoning(body, config.reasoningEffort);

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

            if (currentEvent === 'response.output_text.delta') {
              if (typeof json.delta === 'string' && json.delta) {
                yield { type: 'text', text: json.delta };
              }
            } else if (
              currentEvent === 'response.reasoning_summary_text.delta'
              || currentEvent === 'response.reasoning_text.delta'
            ) {
              if (typeof json.delta === 'string' && json.delta) {
                yield { type: 'reasoning', text: json.delta };
              }
            } else if (currentEvent === 'response.completed') {
              return;
            }
            // 忽略 response.created, response.in_progress, output_item.added 等其他事件
          } catch {
            // skip malformed JSON
          }

          currentEvent = '';
        }
      }
    }
  }
}

registerProvider('openai-responses', ResponsesProvider);
