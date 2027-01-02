// Import our custom CSS
import '../scss/styles.scss'

import Range from 'bootstrap/js/dist/range.js'
import { settings, loadSettings, saveSettings, resetSettings, DEFAULT_SETTINGS, clampFileChunkChars } from './settings.js';
import { showToast, setButtonLoading, applyTheme, initThemeListener, Dialog } from './ui.js';
import { createProvider, resolveEndpointUrl } from './api/index.js';
import {
  getReasoningEffortLabel,
  getReasoningEffortOptions,
  isSlowReasoningEffort,
  normalizeReasoningEffort,
  resolveReasoningCapability
} from './reasoning.js';
import {
  DEFAULT_PROVIDER_ID,
  DOMESTIC_PROVIDERS,
  ORIGINAL_PROVIDERS,
  PROVIDER_FORMATS,
  createCustomProvider,
  getActiveProvider,
  getProviderById,
  getProviderConfig,
  getProviderRequestFormat,
  getUniqueCustomProviderName,
  isProviderNameTaken,
  supportsResponsesApiOption
} from './providers.js';

// 导入提供商适配器（触发注册）
import './api/openai.js';
import './api/responses.js';
import './api/claude.js';

// 项目版本：v0.4.0-4（43e0cc1 · 2026-11-09）
// 版本号取自最近的 tag，-N 为距该 tag 的提交数；git 信息缺失时自动省略
const versionSuffix = __GIT_COUNT__ && __GIT_COUNT__ !== '0' ? `-${__GIT_COUNT__}` : '';
const gitInfo = [__GIT_COMMIT__, __GIT_DATE__].filter(Boolean).join(' · ');
document.getElementById('version').textContent =
    `${__APP_VERSION__}${versionSuffix}${gitInfo ? `（${gitInfo}）` : ''}`;

function renderProviderOptions(selectedId = settings.provider) {
  const select = document.getElementById('provider');
  const fragment = document.createDocumentFragment();
  const groups = [
    { label: '国内与聚合提供商', providers: DOMESTIC_PROVIDERS },
    { label: '原始厂商', providers: ORIGINAL_PROVIDERS },
    { label: '自定义提供商', providers: Array.isArray(settings.customProviders) ? settings.customProviders : [] }
  ];

  for (const group of groups) {
    if (!group.providers.length) continue;
    const optgroup = document.createElement('optgroup');
    optgroup.label = group.label;
    for (const provider of group.providers) {
      const option = document.createElement('option');
      option.value = provider.id;
      option.textContent = provider.name;
      optgroup.appendChild(option);
    }
    fragment.appendChild(optgroup);
  }

  select.replaceChildren(fragment);
  select.value = getProviderById(selectedId, settings.customProviders) ? selectedId : settings.provider;
}

function getCurrentReasoningCapability() {
  const providerId = settings.provider;
  const model = document.getElementById('model').value.trim();
  const raw = settings.providerConfigs[providerId] || {};
  const storedCapability = raw.reasoningModel === model ? raw.reasoningCapability : null;
  return resolveReasoningCapability(providerId, model, storedCapability);
}

function renderReasoningControls() {
  const group = document.getElementById('reasoningGroup');
  const select = document.getElementById('reasoningEffort');
  const capability = getCurrentReasoningCapability();
  const options = getReasoningEffortOptions(capability);

  if (!options.length) {
    group.classList.add('d-none');
    select.replaceChildren();
    select.value = '';
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const option of options) {
    const element = document.createElement('option');
    element.value = option.value;
    element.textContent = option.label;
    fragment.appendChild(element);
  }
  select.replaceChildren(fragment);

  const raw = settings.providerConfigs[settings.provider] || {};
  select.value = normalizeReasoningEffort(raw.reasoningEffort, capability);
  group.classList.remove('d-none');

  if (capability.canDisable === false) {
    document.getElementById('reasoningHelp').textContent =
      '该模型不能关闭思考，默认使用最低档；中及以上强度可能导致翻译时间明显变长。';
  } else if (!options.some((option) => option.value === 'off')) {
    document.getElementById('reasoningHelp').textContent =
      '该模型未提供关闭选项，默认使用最低档；中及以上强度可能导致翻译时间明显变长。';
  } else if (capability.efforts?.length) {
    document.getElementById('reasoningHelp').textContent =
      '默认关闭思考；中及以上强度可能导致翻译时间明显变长。';
  } else {
    document.getElementById('reasoningHelp').textContent = '默认关闭思考；开启后模型会返回思考过程。';
  }
}

function updateResponsesApiControls() {
  const provider = getProviderById(
    document.getElementById('provider').value,
    settings.customProviders
  );
  const supported = supportsResponsesApiOption(provider);
  document.getElementById('responsesApiGroup').classList.toggle('d-none', !supported);
  if (!supported) document.getElementById('useResponsesApi').checked = false;
}

function writeProviderFormConfig(config) {
  document.getElementById('baseUrl').value = config.baseUrl;
  document.getElementById('apiPath').value = config.path;
  document.getElementById('apiKey').value = config.apiKey;
  document.getElementById('model').value = config.model;
  document.getElementById('useResponsesApi').checked = config.useResponsesApi === true;
  renderReasoningControls();
  updateResponsesApiControls();
}

function readProviderFormConfig() {
  const model = document.getElementById('model').value.trim();
  const capability = getCurrentReasoningCapability();
  return {
    baseUrl: document.getElementById('baseUrl').value.trim(),
    path: document.getElementById('apiPath').value.trim(),
    apiKey: document.getElementById('apiKey').value.trim(),
    model,
    reasoningModel: model,
    reasoningCapability: capability,
    reasoningEffort: normalizeReasoningEffort(document.getElementById('reasoningEffort').value, capability),
    useResponsesApi: document.getElementById('useResponsesApi').checked
  };
}

function saveCurrentProviderForm() {
  const providerId = settings.provider;
  if (getProviderById(providerId, settings.customProviders)) {
    settings.providerConfigs[providerId] = readProviderFormConfig();
  }
}

function isCustomProvider(providerId) {
  return Array.isArray(settings.customProviders)
    && settings.customProviders.some((provider) => provider.id === providerId);
}

function updateProviderActions() {
  const selectedId = document.getElementById('provider').value;
  const editable = isCustomProvider(selectedId);
  document.getElementById('editProviderBtn').classList.toggle('d-none', !editable);
  document.getElementById('deleteProviderBtn').classList.toggle('d-none', !editable);
}

function updateModelFetchControls() {
  const provider = getProviderById(document.getElementById('provider').value, settings.customProviders);
  const supported = provider?.supportsModelList !== false;
  document.getElementById('fetchModelsBtn').classList.toggle('d-none', !supported);
  document.getElementById('modelFetchHint').textContent = supported
    ? '输入要使用的模型名称，或点击右侧的列表按钮从 API 获取并选择'
    : '输入要使用的模型名称';
}

// 将已加载的设置填充到表单
function initSettingsForm() {
  const providerId = getActiveProvider(settings).id;
  settings.provider = providerId;
  renderProviderOptions(providerId);
  writeProviderFormConfig(getProviderConfig(settings, providerId));
  document.getElementById('systemPrompt').value = settings.systemPrompt;
  document.getElementById('promptTemplate').value = settings.promptTemplate;
  document.getElementById('theme').value = settings.theme;
  document.getElementById('autoTranslate').checked = settings.autoTranslate;
  document.getElementById('autoCopy').checked = settings.autoCopy;
  document.getElementById('fileChunkMode').value = settings.fileChunkMode;
  document.getElementById('fileChunkChars').value = settings.fileChunkChars;
  syncChunkRange();

  updateProviderActions();
  updateModelFetchControls();
  syncChunkControls();
  applyTheme(settings.theme);
}

// 同步 Range 组件的数值气泡，并桥接 Sass 源码与插件写入的填充令牌
function syncChunkRange() {
  const input = document.getElementById('fileChunkChars');
  const wrapper = input.closest('.form-range');
  const range = Range.getOrCreateInstance(wrapper);

  range.update();
  syncChunkRangeFill(wrapper);
}

function syncChunkRangeFill(wrapper = document.getElementById('fileChunkChars').closest('.form-range')) {
  const fill = wrapper.style.getPropertyValue('--bs-range-fill') || '0';
  wrapper.style.setProperty('--range-fill', fill);
}

// 分块方式与字数互相影响：选「不分块」时隐藏字数上限（该设置无效）并给出警告
function syncChunkControls() {
  const whole = document.getElementById('fileChunkMode').value === 'whole';
  document.getElementById('chunkCharsGroup').classList.toggle('d-none', whole);
  document.getElementById('fileChunkChars').disabled = whole;
  document.getElementById('fileChunkWarning').classList.toggle('d-none', !whole);
  // 从隐藏切回可见时气泡宽度为 0，重新同步一次数值气泡位置
  if (!whole) syncChunkRange();
}

// 收集当前表单值并保存
function collectAndSave() {
  settings.provider = document.getElementById('provider').value;
  saveCurrentProviderForm();
  settings.systemPrompt = document.getElementById('systemPrompt').value;
  settings.promptTemplate = document.getElementById('promptTemplate').value;
  settings.theme = document.getElementById('theme').value;
  settings.autoTranslate = document.getElementById('autoTranslate').checked;
  settings.autoCopy = document.getElementById('autoCopy').checked;
  settings.fileChunkMode = document.getElementById('fileChunkMode').value;
  settings.fileChunkChars = clampFileChunkChars(document.getElementById('fileChunkChars').value);

  saveSettings();
  showToast('设置已保存');
}

// 模型列表
let availableModels = [];

function formatContextLength(value) {
  if (!value) return '未知';
  if (value % 1048576 === 0) return `${value / 1048576}M`;
  if (value % 1000000 === 0) return `${value / 1000000}M`;
  if (value % 1000 === 0) return `${value / 1000}K`;
  if (value % 1024 === 0) return `${value / 1024}K`;
  if (value >= 1000000) return `${(value / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(value);
}

function renderModelList(filter = '') {
  const query = filter.trim().toLowerCase();
  const currentModel = document.getElementById('model').value.trim();
  const matches = availableModels.filter((model) => {
    if (!query) return true;
    return model.id.toLowerCase().includes(query) || model.name.toLowerCase().includes(query);
  });

  const list = document.getElementById('modelList');
  const fragment = document.createDocumentFragment();
  for (const model of matches) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'list-group-item list-group-item-action d-flex align-items-center gap-3';

    const info = document.createElement('span');
    info.className = 'flex-grow-1 min-w-0';
    const heading = document.createElement('span');
    heading.className = 'model-name-row';
    const primary = document.createElement('span');
    primary.className = 'text-break';
    primary.textContent = model.name;
    heading.appendChild(primary);

    if (model.name && model.name !== model.id) {
      const idBadge = document.createElement('span');
      idBadge.className = 'badge badge-subtle theme-primary model-id-badge';
      idBadge.textContent = model.id;
      heading.appendChild(idBadge);
    }
    info.appendChild(heading);

    const fields = [];
    if (model.vendor) fields.push(['厂商', model.vendor]);
    if (model.releasedAt) fields.push(['发布', model.releasedAt]);
    if (model.contextLength) fields.push(['上下文', formatContextLength(model.contextLength)]);
    if (model.thinking !== null && model.thinking !== undefined) {
      fields.push(['思考', model.thinking ? '支持' : '不支持']);
    }

    if (fields.length) {
      const meta = document.createElement('span');
      meta.className = 'small fg-secondary model-meta';
      for (const [label, value] of fields) {
        const field = document.createElement('span');
        field.textContent = `${label}：${value}`;
        field.title = field.textContent;
        if (label === '上下文') {
          field.title = `上下文长度：${model.contextLength.toLocaleString('en-US')} tokens`;
        }
        meta.appendChild(field);
      }
      info.appendChild(meta);
    }
    item.appendChild(info);

    if (model.id === currentModel) {
      item.setAttribute('aria-current', 'true');
      const check = document.createElement('i');
      check.className = 'bi bi-check-lg fg-primary align-self-start mt-1';
      check.setAttribute('aria-hidden', 'true');
      item.appendChild(check);
    }

    item.addEventListener('click', () => {
      const providerId = settings.provider;
      const raw = settings.providerConfigs[providerId] || {};
      raw.model = model.id;
      raw.reasoningModel = model.id;
      raw.reasoningCapability = model.reasoning || null;
      settings.providerConfigs[providerId] = raw;
      document.getElementById('model').value = model.id;
      renderReasoningControls();
      collectAndSave();
      modelListDialog.hide();
    });
    fragment.appendChild(item);
  }
  list.replaceChildren(fragment);
  list.classList.toggle('d-none', matches.length === 0);
  document.getElementById('modelListEmpty').classList.toggle('d-none', matches.length > 0);
  document.getElementById('modelListCount').textContent =
    `共 ${availableModels.length} 个模型${query ? `，匹配 ${matches.length} 个` : ''}`;
}

async function fetchModelList() {
  const baseUrl = document.getElementById('baseUrl').value.trim();
  const path = document.getElementById('apiPath').value.trim();
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!baseUrl) return showToast('请先填写 BASE URL');
  if (!path) return showToast('请先填写 API 路径');
  try {
    new URL(baseUrl);
  } catch {
    return showToast('BASE URL 格式不正确');
  }
  if (!apiKey) return showToast('请先填写 API 密钥');

  const button = document.getElementById('fetchModelsBtn');
  setButtonLoading(button);
  try {
    const providerDef = getProviderById(
      document.getElementById('provider').value,
      settings.customProviders
    );
    if (!providerDef) throw new Error('提供商不存在');
    const provider = createProvider(
      getProviderRequestFormat(providerDef, {
        useResponsesApi: document.getElementById('useResponsesApi').checked
      }),
      providerDef.options
    );
    const models = await provider.listModels({ baseUrl, path, apiKey });
    if (!models.length) return showToast('API 未返回可用模型');

    availableModels = models;
    document.getElementById('modelSearch').value = '';
    renderModelList();
    document.getElementById('modelList').scrollTop = 0;
    modelListDialog.show();
  } catch (e) {
    console.error(e);
    showToast(`获取模型列表失败：${e.message || e}`);
  } finally {
    setButtonLoading(button, false);
  }
}

// 重置确认对话框
const resetDialog = new Dialog(document.getElementById('resetDialog'));
const modelListDialog = new Dialog(document.getElementById('modelListDialog'));
const apiTestDialog = new Dialog(document.getElementById('apiTestDialog'));
const reasoningWarningDialog = new Dialog(document.getElementById('reasoningWarningDialog'));
const providerFormatDialog = new Dialog(document.getElementById('providerFormatDialog'));
const deleteProviderDialog = new Dialog(document.getElementById('deleteProviderDialog'));
const resetBtn = document.getElementById('resetSettingsBtn');
const confirmResetBtn = document.getElementById('confirmResetBtn');
let providerModalMode = 'add';
let editingProviderId = '';
let pendingDeleteProviderId = '';

function openAddProviderModal() {
  saveCurrentProviderForm();
  providerModalMode = 'add';
  editingProviderId = '';
  document.getElementById('providerFormatDialogLabel').textContent = '添加提供商';
  document.getElementById('providerNameInput').value = '';
  document.getElementById('providerFormatSelect').value = 'openai';
  document.getElementById('saveProviderFormatBtn').textContent = '添加';
  providerFormatDialog.show();
}

function openEditProviderModal() {
  const provider = getActiveProvider(settings);
  if (!provider || !isCustomProvider(provider.id)) return;

  saveCurrentProviderForm();
  providerModalMode = 'edit';
  editingProviderId = provider.id;
  document.getElementById('providerFormatDialogLabel').textContent = '编辑提供商';
  document.getElementById('providerNameInput').value = provider.name;
  document.getElementById('providerFormatSelect').value = provider.format;
  document.getElementById('saveProviderFormatBtn').textContent = '保存';
  providerFormatDialog.show();
}

function nextEndpointPath(currentPath, oldFormat, newFormat) {
  const oldSuffix = PROVIDER_FORMATS[oldFormat]?.endpointSuffix || '';
  const newSuffix = PROVIDER_FORMATS[newFormat]?.endpointSuffix || '';
  const path = String(currentPath || '').trim();

  if (oldSuffix && newSuffix && path.endsWith(oldSuffix)) {
    const prefix = path.slice(0, -oldSuffix.length);
    if (prefix) return prefix + newSuffix;
  }
  return PROVIDER_FORMATS[newFormat]?.defaultPath || '';
}

function saveProviderFormat() {
  const format = document.getElementById('providerFormatSelect').value;
  if (!PROVIDER_FORMATS[format]) return showToast('请选择 API 格式');

  if (providerModalMode === 'add') {
    saveCurrentProviderForm();
    const name = document.getElementById('providerNameInput').value.trim();
    if (name && isProviderNameTaken(name, settings.customProviders)) {
      return showToast('提供商名称已存在');
    }
    const provider = createCustomProvider(format, settings.customProviders, name);
    settings.customProviders.push(provider);
    settings.providerConfigs[provider.id] = {
      baseUrl: '',
      path: PROVIDER_FORMATS[format].defaultPath,
      apiKey: '',
      model: '',
      useResponsesApi: false
    };
    settings.provider = provider.id;
    renderProviderOptions(provider.id);
    writeProviderFormConfig(getProviderConfig(settings, provider.id));
    saveSettings();
    updateProviderActions();
    updateModelFetchControls();
    providerFormatDialog.hide();
    showToast('已添加提供商');
    return;
  }

  const provider = settings.customProviders.find((item) => item.id === editingProviderId);
  if (!provider) {
    providerFormatDialog.hide();
    return showToast('提供商不存在');
  }

  saveCurrentProviderForm();
  const name = document.getElementById('providerNameInput').value.trim()
    || getUniqueCustomProviderName(format, settings.customProviders, provider.id);
  if (isProviderNameTaken(name, settings.customProviders, provider.id)) {
    return showToast('提供商名称已存在');
  }
  provider.name = name;
  if (provider.format !== format) {
    const oldFormat = provider.format;
    const current = getProviderConfig(settings, provider.id);
    provider.format = format;
    settings.providerConfigs[provider.id] = {
      ...current,
      useResponsesApi: false,
      path: nextEndpointPath(current.path, oldFormat, format)
    };
    renderProviderOptions(provider.id);
    writeProviderFormConfig(getProviderConfig(settings, provider.id));
  }
  saveSettings();
  updateProviderActions();
  updateModelFetchControls();
  providerFormatDialog.hide();
  showToast('已更新提供商');
}

function openDeleteProviderModal() {
  const provider = getActiveProvider(settings);
  if (!provider || !isCustomProvider(provider.id)) return;

  pendingDeleteProviderId = provider.id;
  document.getElementById('deleteProviderMessage').textContent =
    `确定删除“${provider.name}”？它的 BASE URL、路径、密钥和模型配置也会一起删除。`;
  deleteProviderDialog.show();
}

function confirmDeleteProvider() {
  const provider = settings.customProviders.find((item) => item.id === pendingDeleteProviderId);
  if (!provider) {
    deleteProviderDialog.hide();
    return;
  }

  const wasActive = settings.provider === provider.id;
  settings.customProviders = settings.customProviders.filter((item) => item.id !== provider.id);
  delete settings.providerConfigs[provider.id];
  pendingDeleteProviderId = '';

  if (wasActive) settings.provider = DEFAULT_PROVIDER_ID;
  renderProviderOptions(settings.provider);
  writeProviderFormConfig(getProviderConfig(settings, settings.provider));
  saveSettings();
  updateProviderActions();
  updateModelFetchControls();
  deleteProviderDialog.hide();
  showToast('已删除提供商');
}

function showReasoningWarning(effort) {
  document.getElementById('reasoningWarningMessage').textContent =
    `已选择「${getReasoningEffortLabel(effort)}」思考强度。中及以上强度会消耗更多 token，并明显增加翻译等待时间。`;
  reasoningWarningDialog.show();
}

async function testApi() {
  const baseUrl = document.getElementById('baseUrl').value.trim();
  const path = document.getElementById('apiPath').value.trim();
  const apiKey = document.getElementById('apiKey').value.trim();
  const model = document.getElementById('model').value.trim();
  if (!baseUrl) return showToast('请先填写 BASE URL');
  if (!path) return showToast('请先填写 API 路径');
  if (!apiKey) return showToast('请先填写 API 密钥');
  if (!model) return showToast('请先填写模型名称');
  try {
    new URL(baseUrl);
  } catch {
    return showToast('BASE URL 格式不正确');
  }

  const button = document.getElementById('testApiBtn');
  const status = document.getElementById('apiTestStatus');
  const result = document.getElementById('apiTestResult');
  status.textContent = '正在发送短文本测试请求…';
  result.textContent = '';
  result.classList.add('d-none');
  apiTestDialog.show();
  setButtonLoading(button);

  try {
    const providerDef = getProviderById(document.getElementById('provider').value, settings.customProviders);
    if (!providerDef) throw new Error('提供商不存在');
    const formConfig = readProviderFormConfig();
    const provider = createProvider(getProviderRequestFormat(providerDef, formConfig), providerDef.options);
    const endpointUrl = resolveEndpointUrl(formConfig.baseUrl, formConfig.path);
    const requestConfig = { ...settings, ...formConfig };
    const res = await fetch(endpointUrl, provider.buildRequest('Hello', 'en', 'zh-hans', requestConfig));

    if (!res.ok) {
      let message = `请求失败（HTTP ${res.status}）`;
      try {
        const err = await res.json();
        message = err?.error?.message || err?.message || message;
      } catch {
        // 非 JSON 错误体，保留默认提示
      }
      throw new Error(message);
    }

    let content = '';
    let reasoning = '';
    for await (const event of provider.stream(res)) {
      if (event.type === 'text') content += event.text;
      else if (event.type === 'reasoning') reasoning += event.text;
    }

    if (content.trim()) {
      status.textContent = 'API 正常，模型返回：';
      result.textContent = content.trim();
      result.classList.remove('d-none');
    } else if (reasoning) {
      status.textContent = 'API 正常，但模型只返回了思考内容，没有返回译文。';
    } else {
      status.textContent = 'API 正常，但模型没有返回文本。';
    }
  } catch (e) {
    console.error(e);
    status.textContent = '测试失败：';
    result.textContent = e.message || String(e);
    result.classList.remove('d-none');
  } finally {
    setButtonLoading(button, false);
  }
}

// 将所有设置恢复为默认并回填表单
function resetForm() {
  resetSettings();
  initSettingsForm();
  applyTheme(settings.theme);
  showToast('已重置所有设置');
}

// 只替换标准端点后缀；自定义路径保持不动，由用户自行确认
function switchEndpointForResponsesApi(path, enabled) {
  const current = String(path || '').trim();
  const fromSuffix = enabled ? '/chat/completions' : '/responses';
  const toSuffix = enabled ? '/responses' : '/chat/completions';
  if (!current) return toSuffix;
  if (current.endsWith(fromSuffix)) return current.slice(0, -fromSuffix.length) + toSuffix;
  return current;
}

function bindEvents() {
  // 防止表单内按 Enter 触发默认提交导致页面刷新
  document.querySelectorAll('form').forEach((form) => {
    form.addEventListener('submit', (e) => e.preventDefault());
  });

  // 所有输入/选择改动即自动保存
  const autoSaveFields = [
    'baseUrl',
    'apiPath',
    'apiKey',
    'model',
    'systemPrompt',
    'promptTemplate',
    'theme',
    'autoTranslate',
    'autoCopy',
    'fileChunkMode',
    'fileChunkChars'
  ];

  // 文本编辑防抖计时器
  const saveTimeout = {};

  for (const id of autoSaveFields) {
    const el = document.getElementById(id);
    const isText = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text');
    const eventType = isText ? 'input' : 'change';
    el.addEventListener(eventType, () => {
      // 文本输入防抖：停止编辑 1 秒后才保存
      if (isText) {
        clearTimeout(saveTimeout[id]);
        saveTimeout[id] = setTimeout(() => collectAndSave(), 1000);
      } else {
        collectAndSave();
      }
      if (id === 'theme') applyTheme(document.getElementById('theme').value);
      if (id === 'fileChunkMode') syncChunkControls();
    });
  }

  document.getElementById('fileChunkChars').addEventListener('input', () => syncChunkRangeFill());

  document.getElementById('model').addEventListener('input', renderReasoningControls);
  document.getElementById('reasoningEffort').addEventListener('change', (e) => {
    if (isSlowReasoningEffort(e.target.value)) showReasoningWarning(e.target.value);
    collectAndSave();
  });
  document.getElementById('useResponsesApi').addEventListener('change', (e) => {
    const pathInput = document.getElementById('apiPath');
    const before = pathInput.value.trim();
    const after = switchEndpointForResponsesApi(before, e.target.checked);
    pathInput.value = after;
    pathInput.placeholder = e.target.checked ? '/responses' : '/chat/completions';
    const expectedSuffix = e.target.checked ? '/responses' : '/chat/completions';
    if (before && after === before && !before.endsWith(expectedSuffix)) {
      showToast('请确认 API 路径与所选 API 类型匹配');
    }
    collectAndSave();
  });

  // 切换提供商时保存当前表单，并回填目标提供商自己的配置
  document.getElementById('provider').addEventListener('change', () => {
    saveCurrentProviderForm();
    const providerId = document.getElementById('provider').value;
    settings.provider = providerId;
    writeProviderFormConfig(getProviderConfig(settings, providerId));
    saveSettings();
    updateProviderActions();
    updateModelFetchControls();
    showToast('设置已保存');
  });

  // BASE URL 失焦时校验 URL 格式
  document.getElementById('baseUrl').addEventListener('blur', () => {
    const baseUrl = document.getElementById('baseUrl').value.trim();
    if (!baseUrl) return;
    try {
      new URL(baseUrl);
    } catch {
      showToast('BASE URL 格式不正确');
    }
  });

  // 从 API 获取模型列表并在对话框中展示
  document.getElementById('fetchModelsBtn').addEventListener('click', fetchModelList);
  document.getElementById('testApiBtn').addEventListener('click', testApi);
  document.getElementById('modelSearch').addEventListener('input', (e) => renderModelList(e.target.value));

  // 添加、编辑和删除自定义提供商
  document.getElementById('addProviderBtn').addEventListener('click', openAddProviderModal);
  document.getElementById('editProviderBtn').addEventListener('click', openEditProviderModal);
  document.getElementById('deleteProviderBtn').addEventListener('click', openDeleteProviderModal);
  document.getElementById('saveProviderFormatBtn').addEventListener('click', saveProviderFormat);
  document.getElementById('confirmDeleteProviderBtn').addEventListener('click', confirmDeleteProvider);

  // 重置所有设置
  resetBtn.addEventListener('click', () => resetDialog.show());
  confirmResetBtn.addEventListener('click', () => {
    resetDialog.hide();
    resetForm();
  });

  // 单独恢复 System Prompt / User Prompt 为默认值
  document.getElementById('resetSystemPromptBtn').addEventListener('click', () => {
    document.getElementById('systemPrompt').value = DEFAULT_SETTINGS.systemPrompt;
    collectAndSave();
  });
  document.getElementById('resetPromptTemplateBtn').addEventListener('click', () => {
    document.getElementById('promptTemplate').value = DEFAULT_SETTINGS.promptTemplate;
    collectAndSave();
  });
}

loadSettings();
initSettingsForm();
initThemeListener(settings);
bindEvents();
