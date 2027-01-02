import { Provider, registerProvider } from './index.js';
import { langMap } from '../settings.js';

function getReasoningDetailsText(details) {
  if (!Array.isArray(details)) return '';
  let text = '';
  for (const detail of details) {
    if (!detail || typeof detail !== 'object') continue;
    if (detail.type === 'reasoning.text' && typeof detail.text === 'string') {
      text += detail.text;
    } else if (detail.type === 'reasoning.summary' && typeof detail.summary === 'string') {
      text += detail.summary;
    }
  }
  return text;
}

export class OpenAIProvider extends Provider {
  getHeaders(config) {
    return {
      'Authorization': `Bearer ${config.apiKey}`
    };
  }

  applyReasoning(body, effort) {
    if (!effort) return;

    const style = this.options?.reasoningStyle || 'openai';
    const enabled = effort !== 'off';

    if (style === 'openrouter') {
      if (!enabled) body.reasoning = { enabled: false };
      else if (effort === 'on') body.reasoning = { enabled: true };
      else body.reasoning = { effort };
      return;
    }

    if (style === 'moonshot') {
      if (!enabled) body.thinking = { type: 'disabled' };
      else if (effort === 'on') body.thinking = { type: 'enabled' };
      else body.reasoning_effort = effort;
      return;
    }

    if (style === 'deepseek' || style === 'glm' || style === 'minimax') {
      if (!enabled) {
        body.thinking = { type: 'disabled' };
        return;
      }
      body.thinking = { type: style === 'minimax' ? 'adaptive' : 'enabled' };
      if (effort !== 'on') body.reasoning_effort = effort;
      return;
    }

    if (!enabled) body.reasoning_effort = 'none';
    else if (effort !== 'on') body.reasoning_effort = effort;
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
      messages: [
        { role: 'system', content: systemPrompt },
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

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;
          try {
            const json = JSON.parse(data);
            const delta = json.choices?.[0]?.delta;
            if (!delta) continue;

            const reasoning = typeof delta.reasoning_content === 'string'
              ? delta.reasoning_content
              : (typeof delta.reasoning === 'string' ? delta.reasoning : '');
            if (reasoning) {
              yield { type: 'reasoning', text: reasoning };
            } else {
              const reasoningText = getReasoningDetailsText(delta.reasoning_details);
              if (reasoningText) yield { type: 'reasoning', text: reasoningText };
            }

            const content = delta.content;
            if (typeof content === 'string' && content) {
              yield { type: 'text', text: content };
            }
          } catch {
            // skip malformed JSON lines
          }
        }
      }
    }
  }
}

registerProvider('openai', OpenAIProvider);
