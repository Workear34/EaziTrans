// 提供商的 API 格式与内置目录

// API 格式决定请求体、认证头和流式解析方式
export const PROVIDER_FORMATS = {
  openai: {
    label: 'OpenAI (Chat Completions API)',
    customName: '自定义 OpenAI',
    defaultPath: '/chat/completions'
  },
  'openai-responses': {
    label: 'OpenAI (Responses API)',
    customName: '自定义 OpenAI Responses',
    defaultPath: '/responses'
  },
  claude: {
    label: 'Anthropic Claude',
    customName: '自定义 Anthropic',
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
    // DeepSeek 默认开启思考，翻译时关闭
    options: { disableThinking: true }
  },
  {
    id: 'moonshot',
    name: 'Moonshot',
    format: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    path: '/chat/completions'
  },
  {
    id: 'glm',
    name: 'GLM',
    format: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    path: '/chat/completions'
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    format: 'openai',
    baseUrl: 'https://api.minimax.cn/v1',
    path: '/chat/completions'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    format: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    path: '/chat/completions'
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
    model: ''
  };
}

export function getProviderConfig(settings, providerId = settings.provider) {
  const customProviders = Array.isArray(settings.customProviders) ? settings.customProviders : [];
  const provider = getProviderById(providerId, customProviders) || getActiveProvider(settings);
  const defaults = getProviderDefaultConfig(provider);
  const saved = settings.providerConfigs?.[provider.id];

  if (!saved || typeof saved !== 'object') return defaults;

  return {
    baseUrl: typeof saved.baseUrl === 'string' ? saved.baseUrl : defaults.baseUrl,
    path: typeof saved.path === 'string' ? saved.path : defaults.path,
    apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : defaults.apiKey,
    model: typeof saved.model === 'string' ? saved.model : defaults.model
  };
}

export function getActiveProviderConfig(settings) {
  return getProviderConfig(settings, getActiveProvider(settings).id);
}
