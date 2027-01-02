// 各 API 格式的显示信息与端点规则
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

export function getProviderFormat(format) {
  return PROVIDER_FORMATS[format] || null;
}

// 非原始提供商当前为 OpenAI Chat 格式时，可单独选择改用 Responses API
export function supportsResponsesApiOption(provider) {
  return provider?.format === 'openai' && provider?.group !== 'original';
}

// 返回实际使用的适配器：内置提供商按自身 ID，自定义提供商按 API 格式
export function getProviderAdapter(provider, config = null) {
  if (!provider) return '';
  if (provider.format === 'openai' && config?.useResponsesApi === true) {
    return 'openai-responses';
  }
  return provider.group ? provider.id : provider.format;
}
