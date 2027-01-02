// 内置提供商注册与按提供商保存的配置
import { getProviderFormat } from './api/formats.js';
import { normalizeReasoningEffort, resolveReasoningCapability } from './reasoning.js';
import deepseekProvider from './api/deepseek.js';
import glmProvider from './api/glm.js';
import minimaxProvider from './api/minimax.js';
import moonshotProvider from './api/moonshot.js';
import openAIProvider from './api/openai-chat-completions.js';
import openAIResponsesProvider from './api/openai-responses.js';
import openrouterProvider from './api/openrouter.js';
import claudeProvider from './api/claude.js';

export const DEFAULT_PROVIDER_ID = 'openai';

// 首批国内及聚合提供商（按界面展示顺序）
export const DOMESTIC_PROVIDERS = [
  deepseekProvider,
  moonshotProvider,
  glmProvider,
  minimaxProvider,
  openrouterProvider
];

// 原始厂商，固定显示在提供商列表下方
export const ORIGINAL_PROVIDERS = [
  openAIProvider,
  openAIResponsesProvider,
  claudeProvider
];

export const BUILTIN_PROVIDERS = [...DOMESTIC_PROVIDERS, ...ORIGINAL_PROVIDERS];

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
  const reasoningCapability = resolveReasoningCapability(provider, model, storedCapability);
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
