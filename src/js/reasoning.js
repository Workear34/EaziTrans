// 思考能力、强度档位与请求参数辅助

const EFFORT_RANK = {
  minimal: 1,
  low: 2,
  medium: 3,
  high: 4,
  xhigh: 5,
  max: 6
};

const EFFORT_LABELS = {
  minimal: '最低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '超高',
  max: '最高'
};

export function getReasoningEffortLabel(value) {
  if (value === 'off') return '关闭';
  if (value === 'on') return '开启';
  return EFFORT_LABELS[value] || value;
}

function supportValue(value) {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && typeof value.supported === 'boolean') return value.supported;
  return null;
}

function normalizeEfforts(values) {
  if (!Array.isArray(values)) return [];
  const unique = new Set();
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const effort = value.trim().toLowerCase();
    if (!effort || effort === 'none') continue;
    unique.add(effort);
  }
  return [...unique].sort((a, b) => (EFFORT_RANK[a] ?? 99) - (EFFORT_RANK[b] ?? 99));
}

function normalizeThinkingModes(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value) => typeof value === 'string'))];
}

function makeCapability({
  supported = null,
  efforts = [],
  defaultEffort = null,
  canDisable = null,
  mandatory = null,
  thinkingModes = []
} = {}) {
  const normalizedEfforts = normalizeEfforts(efforts);
  const normalizedDefault = typeof defaultEffort === 'string' && defaultEffort.toLowerCase() !== 'none'
    ? defaultEffort.toLowerCase()
    : null;
  const normalizedCanDisable = typeof canDisable === 'boolean' ? canDisable : null;
  const normalizedMandatory = typeof mandatory === 'boolean'
    ? mandatory
    : (normalizedCanDisable === false ? true : null);

  return {
    supported,
    efforts: normalizedEfforts,
    defaultEffort: normalizedDefault,
    canDisable: normalizedCanDisable,
    mandatory: normalizedMandatory,
    thinkingModes: normalizeThinkingModes(thinkingModes)
  };
}

function genericThinkingSupport(item) {
  for (const value of [
    item.supports_reasoning, item.support_reasoning, item.supportsReasoning,
    item.supports_thinking, item.support_thinking, item.supportsThinking
  ]) {
    if (typeof value === 'boolean') return value;
  }

  for (const value of [supportValue(item.reasoning), supportValue(item.thinking)]) {
    if (value !== null) return value;
  }

  const capabilities = item.capabilities;
  if (Array.isArray(capabilities)) {
    const names = capabilities.map((value) => typeof value === 'string' ? value.toLowerCase() : '');
    if (names.includes('reasoning') || names.includes('thinking')) return true;
  } else if (capabilities && typeof capabilities === 'object') {
    for (const key of ['reasoning', 'thinking']) {
      if (key in capabilities) {
        const value = supportValue(capabilities[key]);
        if (value !== null) return value;
      }
    }
  }

  if (Array.isArray(item.supported_parameters)) {
    const params = item.supported_parameters.map((value) => String(value).toLowerCase());
    return params.includes('reasoning') || params.includes('reasoning_effort') || params.includes('thinking');
  }
  return null;
}

// 从模型列表响应提取思考能力；没有相关信息时返回 null
export function getReasoningInfo(item) {
  if (!item || typeof item !== 'object') return null;

  // DeepSeek：effort.supported_levels
  if (item.effort && Array.isArray(item.effort.supported_levels)) {
    return makeCapability({
      supported: true,
      efforts: item.effort.supported_levels,
      defaultEffort: item.effort.default_level,
      canDisable: true,
      mandatory: false
    });
  }

  // OpenRouter：reasoning.supported_efforts / mandatory
  if (item.reasoning && typeof item.reasoning === 'object' && !Array.isArray(item.reasoning)) {
    const reasoning = item.reasoning;
    if (
      Array.isArray(reasoning.supported_efforts)
      || 'supported_efforts' in reasoning
      || typeof reasoning.mandatory === 'boolean'
      || typeof reasoning.default_enabled === 'boolean'
      || typeof reasoning.supported === 'boolean'
    ) {
      if (reasoning.supported === false) {
        return makeCapability({ supported: false });
      }
      const mandatory = reasoning.mandatory === true;
      const canDisable = !mandatory;
      const efforts = reasoning.supported_efforts === null
        ? ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']
        : reasoning.supported_efforts;
      return makeCapability({
        supported: true,
        efforts,
        defaultEffort: reasoning.default_effort,
        canDisable,
        mandatory
      });
    }
  }

  // Anthropic：capabilities.thinking / capabilities.effort
  const capabilities = item.capabilities;
  if (capabilities && typeof capabilities === 'object' && !Array.isArray(capabilities)) {
    const thinking = capabilities.thinking;
    const effort = capabilities.effort;
    if (thinking || effort) {
      const thinkingSupported = supportValue(thinking) === true;
      const effortSupported = supportValue(effort) === true;
      const efforts = [];
      for (const level of ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']) {
        if (supportValue(effort?.[level]) === true) efforts.push(level);
      }

      const thinkingModes = [];
      if (thinking?.types && typeof thinking.types === 'object') {
        for (const [mode, value] of Object.entries(thinking.types)) {
          if (supportValue(value) === true) thinkingModes.push(mode);
        }
      }

      const canDisable = supportValue(thinking?.types?.disabled);
      return makeCapability({
        supported: thinkingSupported || effortSupported,
        efforts,
        canDisable,
        thinkingModes
      });
    }
  }

  const supported = genericThinkingSupport(item);
  if (supported === null) return null;
  return makeCapability({ supported });
}

// 部分提供商的模型列表没有档位信息，按厂商公开文档兜底
export function getStaticReasoningCapability(providerId, modelId) {
  const model = String(modelId || '').trim().toLowerCase();
  if (!model) return null;

  if (providerId === 'deepseek' && /^deepseek(?:-|$)/.test(model)) {
    return makeCapability({
      supported: true,
      efforts: ['low', 'high', 'max'],
      defaultEffort: 'high',
      canDisable: true,
      mandatory: false
    });
  }

  if (providerId === 'moonshot') {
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
  }

  if (providerId === 'glm') {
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
  }

  if (providerId === 'minimax') {
    if (
      /^minimax-m4(?:$|-)/.test(model)
      || /^minimax-m3\.1-flash(?:$|-)/.test(model)
      || model === 'minimax-internal-model'
    ) {
      return makeCapability({
        supported: true,
        efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
        defaultEffort: 'max',
        canDisable: false,
        mandatory: true
      });
    }
    if (/^minimax-m3(?:$|-)/.test(model)) {
      return makeCapability({ supported: true, canDisable: true, mandatory: false });
    }
    if (/^deepseek-flash(?:$|-)/.test(model)) {
      return makeCapability({
        supported: true,
        efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
        defaultEffort: 'high',
        canDisable: true,
        mandatory: false
      });
    }
  }

  if (providerId === 'openai' || providerId === 'openai-responses') {
    const match = /^gpt-6(?:\.\d+)?-(astra|sol|terra|luna)(?:$|-)/.exec(model);
    if (match) {
      const optional = match[1] === 'terra' || match[1] === 'luna';
      return makeCapability({
        supported: true,
        efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
        defaultEffort: 'medium',
        canDisable: optional,
        mandatory: !optional
      });
    }
  }

  return null;
}

function mergeReasoningCapabilities(api, fallback) {
  if (!api && !fallback) return null;

  const supported = api?.supported ?? fallback?.supported ?? null;
  if (supported === false) return makeCapability({ supported: false });

  const efforts = api?.efforts?.length ? api.efforts : (fallback?.efforts || []);
  const canDisable = api?.canDisable ?? fallback?.canDisable ?? null;
  const mandatory = api?.mandatory ?? fallback?.mandatory ?? (canDisable === false ? true : null);
  const thinkingModes = api?.thinkingModes?.length ? api.thinkingModes : (fallback?.thinkingModes || []);

  return makeCapability({
    supported,
    efforts,
    defaultEffort: api?.defaultEffort ?? fallback?.defaultEffort ?? null,
    canDisable,
    mandatory,
    thinkingModes
  });
}

export function resolveReasoningCapability(providerId, modelId, storedCapability = null) {
  return mergeReasoningCapabilities(
    storedCapability && typeof storedCapability === 'object' ? storedCapability : null,
    getStaticReasoningCapability(providerId, modelId)
  );
}

export function getReasoningEffortOptions(capability) {
  if (!capability || capability.supported !== true) return [];

  const options = [];
  if (capability.canDisable === true) {
    options.push({ value: 'off', label: getReasoningEffortLabel('off') });
  }

  if (capability.efforts?.length) {
    for (const effort of capability.efforts) {
      options.push({ value: effort, label: getReasoningEffortLabel(effort) });
    }
  } else if (capability.canDisable === true) {
    options.push({ value: 'on', label: '开启（默认）' });
  }

  return options;
}

export function getDefaultReasoningEffort(capability) {
  const options = getReasoningEffortOptions(capability);
  if (!options.length) return '';
  if (options.some((option) => option.value === 'off')) return 'off';
  const level = options.find((option) => option.value !== 'on');
  return level ? level.value : options[0].value;
}

export function normalizeReasoningEffort(value, capability) {
  const options = getReasoningEffortOptions(capability);
  if (options.some((option) => option.value === value)) return value;
  return getDefaultReasoningEffort(capability);
}

export function isSlowReasoningEffort(value) {
  return (EFFORT_RANK[value] ?? 0) >= EFFORT_RANK.medium;
}
