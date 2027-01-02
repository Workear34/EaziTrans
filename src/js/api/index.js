// src/api/index.js

function toPositiveNumber(value) {
  if (typeof value === 'boolean' || value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function getVendorName(item) {
  const candidates = [item.owned_by, item.ownedBy, item.vendor, item.provider, item.organization];
  const raw = candidates.find((value) => typeof value === 'string' && value.trim());
  return raw ? raw.trim() : '';
}

function getReleaseDate(item) {
  const candidates = [item.release_date, item.released_at, item.created_at, item.created, item.published_at];
  for (const value of candidates) {
    if (value === null || value === undefined || value === '') continue;
    if (value === 0 || value === '0') continue;
    let date = null;
    if (typeof value === 'number' || (typeof value === 'string' && /^\d{9,13}$/.test(value))) {
      const timestamp = Number(value);
      date = new Date(timestamp < 1e11 ? timestamp * 1000 : timestamp);
    } else if (typeof value === 'string') {
      date = new Date(value);
    }
    if (date && !Number.isNaN(date.getTime()) && date.getUTCFullYear() >= 2000) {
      return date.toISOString().slice(0, 10);
    }
  }
  return '';
}

function getContextLength(item) {
  const candidates = [
    item.context_length, item.context_window, item.context_window_tokens, item.contextLength,
    item.contextWindow, item.max_context_length, item.max_context_window, item.maxContextLength,
    item.max_model_len, item.max_input_tokens, item.maxInputTokens, item.input_token_limit,
    item.inputTokenLimit, item.top_provider?.context_length, item.limit?.context
  ];
  for (const value of candidates) {
    const n = toPositiveNumber(value);
    if (n !== null) return n;
  }
  return null;
}

function supportedFlag(value) {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && typeof value.supported === 'boolean') return value.supported;
  return null;
}

// 三态：true 支持、false 不支持、null 接口未说明
function getThinkingSupport(item) {
  for (const value of [
    item.supports_reasoning, item.support_reasoning, item.supportsReasoning,
    item.supports_thinking, item.support_thinking, item.supportsThinking
  ]) {
    if (typeof value === 'boolean') return value;
  }

  for (const value of [supportedFlag(item.reasoning), supportedFlag(item.thinking)]) {
    if (value !== null) return value;
  }

  const capabilities = item.capabilities;
  if (Array.isArray(capabilities)) {
    const names = capabilities.map((value) => typeof value === 'string' ? value.toLowerCase() : '');
    if (names.includes('reasoning') || names.includes('thinking')) return true;
  } else if (capabilities && typeof capabilities === 'object') {
    for (const key of ['reasoning', 'thinking']) {
      if (key in capabilities) {
        const value = supportedFlag(capabilities[key]);
        if (value !== null) return value;
      }
    }
  }

  // OpenRouter 的 supported_parameters 是完整支持参数列表，未列出 reasoning 即不支持
  if (Array.isArray(item.supported_parameters)) {
    const params = item.supported_parameters.map((value) => String(value).toLowerCase());
    return params.includes('reasoning') || params.includes('reasoning_effort') || params.includes('thinking');
  }
  return null;
}

export class Provider {
  // 模型列表接口的游标参数名和单页数量（0 表示不发送 limit）
  static modelsCursorParam = 'after';
  static modelsPageLimit = 0;

  constructor(options = {}) {
    this.options = options;
  }

  buildRequest(text, srcLang, tgtLang, config) {
    throw new Error('Not implemented');
  }

  async *stream(response) {
    throw new Error('Not implemented');
  }

  getHeaders(config) {
    return {};
  }

  // 模型列表地址：BASE URL 已含完整端点时先退回根地址，再拼上模型路径
  getModelsUrl(config, after) {
    const baseUrl = String(config.baseUrl || '').trim().replace(/\/+$/, '');
    const endpointPath = normalizeEndpointPath(config.path);
    const root = endpointPath && baseUrl.endsWith(endpointPath)
      ? baseUrl.slice(0, -endpointPath.length)
      : baseUrl;

    const params = new URLSearchParams();
    if (this.constructor.modelsPageLimit) {
      params.set('limit', String(this.constructor.modelsPageLimit));
    }
    if (after) params.set(this.constructor.modelsCursorParam, after);
    const query = params.toString();

    return `${root}${getModelsPath(endpointPath)}${query ? `?${query}` : ''}`;
  }

  // 按各提供商的游标分页拉取完整模型列表，返回模型 ID 及接口提供的元数据
  async listModels(config) {
    const models = new Map();
    let after = '';

    // 最多翻 100 页，避免异常 API 返回重复游标时陷入死循环
    for (let page = 0; page < 100; page++) {
      const response = await fetch(this.getModelsUrl(config, after), {
        headers: this.getHeaders(config)
      });
      if (!response.ok) {
        let message = `请求失败（HTTP ${response.status}）`;
        try {
          const err = await response.json();
          message = err?.error?.message || err?.message || message;
        } catch {
          // 非 JSON 错误体，保留默认提示
        }
        throw new Error(message);
      }

      const data = await response.json();
      const items = Array.isArray(data) ? data : data?.data;
      if (!Array.isArray(items)) {
        throw new Error('API 返回的模型列表格式不正确');
      }

      for (const item of items) {
        const id = item?.id;
        if (typeof id !== 'string' || !id) continue;
        if (!models.has(id)) {
          const name = [item.display_name, item.name].find(
            (value) => typeof value === 'string' && value.trim()
          )?.trim() || id;
          models.set(id, {
            id,
            name,
            vendor: getVendorName(item),
            releasedAt: getReleaseDate(item),
            contextLength: getContextLength(item),
            thinking: getThinkingSupport(item)
          });
        }
      }

      const lastId = data?.last_id || items[items.length - 1]?.id;
      if (data?.has_more !== true || !lastId || lastId === after) break;
      after = lastId;
    }

    return [...models.values()];
  }
}

const providers = {};

export function registerProvider(name, ProviderClass) {
  providers[name] = ProviderClass;
}

export function createProvider(name, options) {
  const ProviderClass = providers[name];
  if (!ProviderClass) {
    throw new Error(`Unknown provider: ${name}`);
  }
  return new ProviderClass(options);
}

export function normalizeEndpointPath(path) {
  const normalized = String(path || '').trim();
  if (!normalized) return '';
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}

// 与聊天端点使用同一路径前缀，替换最后一段得到模型列表端点
export function getModelsPath(endpointPath) {
  const path = normalizeEndpointPath(endpointPath);
  for (const suffix of ['/chat/completions', '/responses', '/messages']) {
    if (path.endsWith(suffix)) {
      return `${path.slice(0, -suffix.length)}/models`;
    }
  }
  return '/models';
}

// 将 BASE URL 与端点路径拼成完整地址。
// 兼容 BASE URL 已含完整端点路径的旧填法，避免重复拼接。
export function resolveEndpointUrl(baseUrl, path) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  const endpointPath = normalizeEndpointPath(path);
  if (!endpointPath) return trimmed;
  return trimmed.endsWith(endpointPath) ? trimmed : trimmed + endpointPath;
}
