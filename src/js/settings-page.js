// Import our custom CSS
import '../scss/styles.scss'

import { settings, loadSettings, saveSettings, resetSettings, DEFAULT_SETTINGS, clampFileChunkChars } from './settings.js';
import { showToast, setButtonLoading, applyTheme, initThemeListener, Modal } from './ui.js';
import { createProvider } from './api/index.js';
import {
  DOMESTIC_PROVIDERS,
  ORIGINAL_PROVIDERS,
  getActiveProvider,
  getProviderById,
  getProviderConfig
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

function writeProviderFormConfig(config) {
  document.getElementById('baseUrl').value = config.baseUrl;
  document.getElementById('apiPath').value = config.path;
  document.getElementById('apiKey').value = config.apiKey;
  document.getElementById('model').value = config.model;
}

function readProviderFormConfig() {
  return {
    baseUrl: document.getElementById('baseUrl').value.trim(),
    path: document.getElementById('apiPath').value.trim(),
    apiKey: document.getElementById('apiKey').value.trim(),
    model: document.getElementById('model').value.trim()
  };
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

  syncChunkControls();
  applyTheme(settings.theme);
}

// 分块方式与字数互相影响：选「不分块」时隐藏字数上限（该设置无效）并给出警告
function syncChunkControls() {
  const whole = document.getElementById('fileChunkMode').value === 'whole';
  document.getElementById('chunkCharsGroup').classList.toggle('d-none', whole);
  document.getElementById('fileChunkChars').disabled = whole;
  document.getElementById('fileChunkWarning').classList.toggle('d-none', !whole);
}

// 收集当前表单值并保存
function collectAndSave() {
  settings.provider = document.getElementById('provider').value;
  settings.providerConfigs[settings.provider] = readProviderFormConfig();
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
    item.className = 'list-group-item list-group-item-action d-flex align-items-center gap-2';

    const info = document.createElement('span');
    info.className = 'flex-grow-1 min-w-0';
    const primary = document.createElement('span');
    primary.className = 'd-block text-break';
    primary.textContent = model.id;
    info.appendChild(primary);

    if (model.name !== model.id) {
      const secondary = document.createElement('small');
      secondary.className = 'd-block text-body-secondary text-break';
      secondary.textContent = model.name;
      info.appendChild(secondary);
    }

    const meta = document.createElement('span');
    meta.className = 'small text-body-secondary model-meta';
    const fields = [
      ['厂商', model.vendor || '未知'],
      ['发布', model.releasedAt || '未知'],
      ['上下文', formatContextLength(model.contextLength)],
      ['思考', model.thinking === null ? '未知' : model.thinking ? '支持' : '不支持']
    ];
    for (const [label, value] of fields) {
      const field = document.createElement('span');
      field.textContent = `${label}：${value}`;
      field.title = field.textContent;
      if (label === '上下文' && model.contextLength) {
        field.title = `上下文长度：${model.contextLength.toLocaleString('en-US')} tokens`;
      }
      meta.appendChild(field);
    }
    info.appendChild(meta);
    item.appendChild(info);

    if (model.id === currentModel) {
      item.setAttribute('aria-current', 'true');
      const check = document.createElement('i');
      check.className = 'bi bi-check-lg text-primary align-self-start mt-1';
      check.setAttribute('aria-hidden', 'true');
      item.appendChild(check);
    }

    item.addEventListener('click', () => {
      document.getElementById('model').value = model.id;
      collectAndSave();
      modelListModal.hide();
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
    const provider = createProvider(providerDef.format, providerDef.options);
    const models = await provider.listModels({ baseUrl, path, apiKey });
    if (!models.length) return showToast('API 未返回可用模型');

    availableModels = models;
    document.getElementById('modelSearch').value = '';
    renderModelList();
    document.getElementById('modelList').scrollTop = 0;
    modelListModal.show();
  } catch (e) {
    console.error(e);
    showToast(`获取模型列表失败：${e.message || e}`);
  } finally {
    setButtonLoading(button, false);
  }
}

// 重置确认对话框
const resetModal = new Modal(document.getElementById('resetModal'));
const modelListModal = new Modal(document.getElementById('modelListModal'));
const resetBtn = document.getElementById('resetSettingsBtn');
const confirmResetBtn = document.getElementById('confirmResetBtn');

// 将所有设置恢复为默认并回填表单
function resetForm() {
  resetSettings();
  initSettingsForm();
  applyTheme(settings.theme);
  showToast('已重置所有设置');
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

  // 切换提供商时保存当前表单，并回填目标提供商自己的配置
  document.getElementById('provider').addEventListener('change', () => {
    const previousId = settings.provider;
    if (previousId) {
      settings.providerConfigs[previousId] = readProviderFormConfig();
    }

    const providerId = document.getElementById('provider').value;
    settings.provider = providerId;
    writeProviderFormConfig(getProviderConfig(settings, providerId));
    saveSettings();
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
  document.getElementById('modelSearch').addEventListener('input', (e) => renderModelList(e.target.value));

  // 重置所有设置
  resetBtn.addEventListener('click', () => resetModal.show());
  confirmResetBtn.addEventListener('click', () => {
    resetModal.hide();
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
