// Import our custom CSS
import '../scss/styles.scss'

import Range from 'bootstrap/js/dist/range.js'
import { settings, loadSettings, saveSettings, resetSettings, DEFAULT_SETTINGS, clampFileChunkChars } from './settings.js';
import { showToast, setButtonLoading, applyTheme, initThemeListener, Dialog } from './ui.js';
import { createProvider } from './api/index.js';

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

// 将已加载的设置填充到表单
function initSettingsForm() {
  document.getElementById('provider').value = settings.provider;
  document.getElementById('apiUrl').value = settings.apiUrl;
  document.getElementById('apiKey').value = settings.apiKey;
  document.getElementById('systemPrompt').value = settings.systemPrompt;
  document.getElementById('promptTemplate').value = settings.promptTemplate;
  document.getElementById('theme').value = settings.theme;
  document.getElementById('autoTranslate').checked = settings.autoTranslate;
  document.getElementById('autoCopy').checked = settings.autoCopy;
  document.getElementById('fileChunkMode').value = settings.fileChunkMode;
  document.getElementById('fileChunkChars').value = settings.fileChunkChars;
  syncChunkRange();
  document.getElementById('model').value = settings.model;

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
  settings.apiUrl = document.getElementById('apiUrl').value.trim();
  settings.apiKey = document.getElementById('apiKey').value.trim();
  settings.model = document.getElementById('model').value.trim();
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
    const primary = document.createElement('span');
    primary.className = 'd-block text-break';
    primary.textContent = model.id;
    info.appendChild(primary);

    if (model.name !== model.id) {
      const secondary = document.createElement('small');
      secondary.className = 'd-block fg-secondary text-break';
      secondary.textContent = model.name;
      info.appendChild(secondary);
    }

    const meta = document.createElement('span');
    meta.className = 'small fg-secondary model-meta';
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
      check.className = 'bi bi-check-lg fg-primary align-self-start mt-1';
      check.setAttribute('aria-hidden', 'true');
      item.appendChild(check);
    }

    item.addEventListener('click', () => {
      document.getElementById('model').value = model.id;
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
  const apiUrl = document.getElementById('apiUrl').value.trim();
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiUrl) return showToast('请先填写 API 地址');
  try {
    new URL(apiUrl);
  } catch {
    return showToast('API 地址格式不正确');
  }
  if (!apiKey) return showToast('请先填写 API 密钥');

  const button = document.getElementById('fetchModelsBtn');
  setButtonLoading(button);
  try {
    const provider = createProvider(document.getElementById('provider').value);
    const models = await provider.listModels({ apiUrl, apiKey });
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
    'provider',
    'apiUrl',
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

  // API 地址失焦时校验 URL 格式
  document.getElementById('apiUrl').addEventListener('blur', () => {
    const apiUrl = document.getElementById('apiUrl').value.trim();
    if (!apiUrl) return;
    try {
      new URL(apiUrl);
    } catch {
      showToast('API 地址格式不正确');
    }
  });

  // 从 API 获取模型列表并在对话框中展示
  document.getElementById('fetchModelsBtn').addEventListener('click', fetchModelList);
  document.getElementById('modelSearch').addEventListener('input', (e) => renderModelList(e.target.value));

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
