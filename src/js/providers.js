// 提供商的 API 格式与内置目录
import { normalizeReasoningEffort, resolveReasoningCapability } from './reasoning.js';

// API 格式决定请求体、认证头和流式解析方式
export const PROVIDER_FORMATS = {
  openai: {
    label: 'OpenAI (Chat Completions API)',
    customName: '自定义 OpenAI',
    endpointSuffix: '/chat/completions',
    defaultPath: '/chat/completions'
  },
  'openai-responses': {
    label: 'OpenAI (Responses API)',
    customName: '自定义 OpenAI Responses',
    endpointSuffix: '/responses',
    defaultPath: '/responses'
  },
  claude: {
    label: 'Anthropic Claude',
    customName: '自定义 Anthropic',
    endpointSuffix: '/messages',
    defaultPath: '/v1/messages'
  }
};

export const DEFAULT_PROVIDER_ID = 'openai';

// 首批国内及聚合提供商（按界面展示顺序）
export const DOMESTIC_PROVIDERS = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    format: 'openai',
    baseUrl: 'https://api.deepseek.com',
    path: '/chat/completions',
    options: { reasoningStyle: 'deepseek' }
  },
  {
    id: 'moonshot',
    name: 'Moonshot',
    format: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    path: '/chat/completions',
    options: { reasoningStyle: 'moonshot' }
  },
  {
    id: 'glm',
    name: 'GLM',
    format: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    path: '/chat/completions',
    options: { reasoningStyle: 'glm' },
    // 智谱没有官方模型列表接口，隐藏获取模型列表按钮
    supportsModelList: false
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    format: 'openai',
    baseUrl: 'https://api.minimax.cn/v1',
    path: '/chat/completions',
    options: { reasoningStyle: 'minimax' }
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    format: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    path: '/chat/completions',
    options: { reasoningStyle: 'openrouter' }
  }
];

// 原始厂商，固定显示在提供商列表下方
export const ORIGINAL_PROVIDERS = [
  {
    id: 'openai',
    name: 'OpenAI (Chat Completions API)',
    format: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    path: '/chat/completions'
  },
  {
    id: 'openai-responses',
    name: 'OpenAI (Responses API)',
    format: 'openai-responses',
    baseUrl: 'https://api.openai.com/v1',
    path: '/responses'
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    format: 'claude',
    baseUrl: 'https://api.anthropic.com',
    path: '/v1/messages'
  }
];

export const BUILTIN_PROVIDERS = [...DOMESTIC_PROVIDERS, ...ORIGINAL_PROVIDERS];

export function getProviderFormat(format) {
  return PROVIDER_FORMATS[format] || null;
}

export function getProviderById(id, customProviders = []) {
  if (typeof id !== 'string') return null;
  return BUILTIN_PROVIDERS.find((provider) => provider.id === id)
    || (Array.isArray(customProviders) ? customProviders.find((provider) => provider.id === id) : null)
    || null;
}

// 非原始提供商当前为 OpenAI Chat 格式时，可单独选择改用 Responses API
export function supportsResponsesApiOption(provider) {
  if (!provider || provider.format !== 'openai') return false;
  return !ORIGINAL_PROVIDERS.some((item) => item.id === provider.id);
}

// 将提供商格式和每个提供商的 Responses 开关合并为实际请求格式
export function getProviderRequestFormat(provider, config = null) {
  if (provider?.format === 'openai' && config?.useResponsesApi === true) return 'openai-responses';
  return provider?.format;
}

export function getActiveProvider(settings) {
  const customProviders = Array.isArray(settings.customProviders) ? settings.customProviders : [];
  return getProviderById(settings.provider, customProviders)
    || getProviderById(DEFAULT_PROVIDER_ID, customProviders);
}

export function getProviderDefaultConfig(provider) {
  const format = getProviderFormat(provider?.format);
  return {
    baseUrl: typeof provider?.baseUrl === 'string' ? provider.baseUrl : '',
    path: typeof provider?.path === 'string' ? provider.path : (format?.defaultPath || ''),
    apiKey: '',
    model: '',
    reasoningModel: '',
    reasoningCapability: null,
    reasoningEffort: '',
    useResponsesApi: false
  };
}

export function getProviderConfig(settings, providerId = settings.provider) {
  const customProviders = Array.isArray(settings.customProviders) ? settings.customProviders : [];
  const provider = getProviderById(providerId, customProviders) || getActiveProvider(settings);
  const defaults = getProviderDefaultConfig(provider);
  const saved = settings.providerConfigs?.[provider.id];

  if (!saved || typeof saved !== 'object') return defaults;

  const model = typeof saved.model === 'string' ? saved.model : defaults.model;
  const storedCapability = saved.reasoningModel === model ? saved.reasoningCapability : null;
  const reasoningCapability = resolveReasoningCapability(provider.id, model, storedCapability);
  const reasoningEffort = normalizeReasoningEffort(saved.reasoningEffort, reasoningCapability);

  return {
    baseUrl: typeof saved.baseUrl === 'string' ? saved.baseUrl : defaults.baseUrl,
    path: typeof saved.path === 'string' ? saved.path : defaults.path,
    apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : defaults.apiKey,
    model,
    reasoningModel: model,
    reasoningCapability,
    reasoningEffort,
    useResponsesApi: saved.useResponsesApi === true
  };
}

export function getActiveProviderConfig(settings) {
  return getProviderConfig(settings, getActiveProvider(settings).id);
}

function createCustomProviderId() {
  const unique = globalThis.crypto?.randomUUID?.()
    || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-${unique}`;
}

export function getUniqueCustomProviderName(format, customProviders = [], excludeId = '') {
  const base = getProviderFormat(format)?.customName || '自定义提供商';
  const names = new Set(
    customProviders
      .filter((provider) => provider.id !== excludeId)
      .map((provider) => provider.name)
  );
  if (!names.has(base)) return base;

  let index = 2;
  while (names.has(`${base} ${index}`)) index++;
  return `${base} ${index}`;
}

export function isProviderNameTaken(name, customProviders = [], excludeId = '') {
  const normalized = String(name || '').trim().toLowerCase();
  if (!normalized) return false;
  if (BUILTIN_PROVIDERS.some((provider) => provider.name.trim().toLowerCase() === normalized)) return true;
  return customProviders.some(
    (provider) => provider.id !== excludeId && provider.name.trim().toLowerCase() === normalized
  );
}

export function createCustomProvider(format, customProviders = [], name = '') {
  if (!getProviderFormat(format)) throw new Error('不支持的 API 格式');

  const customName = typeof name === 'string' ? name.trim() : '';
  if (customName && isProviderNameTaken(customName, customProviders)) {
    throw new Error('提供商名称已存在');
  }

  let id = createCustomProviderId();
  while (getProviderById(id, customProviders)) id = createCustomProviderId();

  return {
    id,
    name: customName || getUniqueCustomProviderName(format, customProviders),
    format
  };
}

export function normalizeCustomProviders(raw) {
  if (!Array.isArray(raw)) return [];

  const seenIds = new Set(BUILTIN_PROVIDERS.map((provider) => provider.id));
  const normalized = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seenIds.has(id) || !getProviderFormat(item.format)) continue;
    seenIds.add(id);

    const name = typeof item.name === 'string' && item.name.trim()
      ? item.name.trim()
      : (getProviderFormat(item.format)?.customName || '自定义提供商');
    normalized.push({ id, name, format: item.format });
  }
  return normalized;
}
