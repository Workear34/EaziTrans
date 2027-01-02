// Import our custom CSS
import '../scss/styles.scss'

// Import all of Bootstrap’s JS
import * as bootstrap from 'bootstrap'

import { settings, loadSettings } from './settings.js';
import { getActiveProvider, getActiveProviderConfig, getProviderRequestFormat } from './providers.js';
import { createProvider, resolveEndpointUrl } from './api/index.js';
import { initFileTab } from './file-tab.js';
import {
  showToast,
  setButtonLoading,
  applyTheme,
  initThemeListener,
  copyResult,
  initCharCount,
  refreshCharCount,
  Modal
} from './ui.js';

// 导入提供商适配器（触发注册）
import './api/openai.js';
import './api/claude.js';
import './api/responses.js';

const thinkingModal = new Modal(document.getElementById('thinkingModal'));
let lastReasoning = '';

function resetReasoningDisplay() {
  lastReasoning = '';
  document.getElementById('targetText').classList.remove('is-thinking');
  document.getElementById('showThinkingBtn').classList.add('d-none');
  document.getElementById('copyBtn').disabled = false;
  document.getElementById('thinkingContent').textContent = '';
}

function bindEvents() {
  document.getElementById('swapBtn').addEventListener('click', swapLanguages);
  document.getElementById('translateBtn').addEventListener('click', translate);
  document.getElementById('copyBtn').addEventListener('click', () => copyResult());
  document.getElementById('showThinkingBtn').addEventListener('click', () => {
    if (!lastReasoning) return;
    document.getElementById('thinkingContent').textContent = lastReasoning;
    thinkingModal.show();
  });
  document.getElementById('sourceText').addEventListener('input', () => {
    autoTranslate();
    updateTranslateBtnState();
  });
  document.getElementById('targetLang').addEventListener('change', autoTranslate);
  document.getElementById('sourceLang').addEventListener('change', autoTranslate);
}

function updateTranslateBtnState() {
  const hasText = !!document.getElementById('sourceText').value.trim();
  document.getElementById('translateBtn').disabled = !hasText;
}

function swapLanguages() {
  const sourceLang = document.getElementById('sourceLang');
  const targetLang = document.getElementById('targetLang');

  if (sourceLang.value === 'auto') {
    showToast("自动检测时不支持交换语言");
    return;
  }

  const temp = sourceLang.value;
  sourceLang.value = targetLang.value;
  targetLang.value = temp;

  const sourceText = document.getElementById('sourceText');
  const targetText = document.getElementById('targetText');
  const tmpText = sourceText.value;
  sourceText.value = targetText.value;
  targetText.value = tmpText;
  resetReasoningDisplay();
  refreshCharCount('sourceText', 'targetText');
  updateTranslateBtnState();
}

let translateTimeout;
function autoTranslate() {
  if (!settings.autoTranslate) return;

  clearTimeout(translateTimeout);
  translateTimeout = setTimeout(() => {
    if (document.getElementById('sourceText').value.trim()) {
      translate();
    }
  }, 1000);
}

async function translate() {
  const srcText = document.getElementById('sourceText').value.trim();
  const providerDef = getActiveProvider(settings);
  const apiConfig = getActiveProviderConfig(settings);
  if (!srcText) return showToast('请输入要翻译的文本');
  if (!apiConfig.baseUrl) return showToast('请先设置 BASE URL');
  if (!apiConfig.path) return showToast('请先设置 API 路径');
  if (!apiConfig.apiKey) return showToast('请先设置 API 密钥');
  if (!apiConfig.model) return showToast('请先设置模型');

  resetReasoningDisplay();

  const srcLang = document.getElementById('sourceLang').value;
  const tgtLang = document.getElementById('targetLang').value;
  if (srcLang === tgtLang) {
    document.getElementById('targetText').value = srcText;
    refreshCharCount('targetText');
    if (settings.autoCopy) copyResult();
    return;
  }

  const translateBtn = document.getElementById('translateBtn');
  setButtonLoading(translateBtn, true);
  document.getElementById('targetText').value = '';
  refreshCharCount('targetText');

  let showingReasoning = false;
  let hasFinalText = false;

  try {
    const provider = createProvider(getProviderRequestFormat(providerDef, apiConfig), providerDef.options);
    const endpointUrl = resolveEndpointUrl(apiConfig.baseUrl, apiConfig.path);
    const requestConfig = { ...settings, ...apiConfig };
    const res = await fetch(endpointUrl, provider.buildRequest(srcText, srcLang, tgtLang, requestConfig));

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

    for await (const event of provider.stream(res)) {
      if (event.type === 'reasoning') {
        lastReasoning += event.text;
        document.getElementById('thinkingContent').textContent = lastReasoning;
        if (!hasFinalText) {
          if (!showingReasoning) {
            showingReasoning = true;
            document.getElementById('targetText').classList.add('is-thinking');
            document.getElementById('copyBtn').disabled = true;
          }
          document.getElementById('targetText').value += event.text;
          refreshCharCount('targetText');
        }
        document.getElementById('showThinkingBtn').classList.remove('d-none');
      } else if (event.type === 'text') {
        if (!hasFinalText) {
          hasFinalText = true;
          if (showingReasoning) {
            document.getElementById('targetText').value = '';
            document.getElementById('targetText').classList.remove('is-thinking');
            showingReasoning = false;
          }
          document.getElementById('copyBtn').disabled = false;
        }
        document.getElementById('targetText').value += event.text;
        refreshCharCount('targetText');
      }
    }
    if (!hasFinalText) showToast('模型未返回译文');
    if (settings.autoCopy && hasFinalText) copyResult();
  } catch (e) {
    // 控制台输出错误
    console.error(e);
    // Toast 显示错误信息
    showToast(`翻译失败：${e.message || e}`);
  } finally {
    if (lastReasoning) {
      document.getElementById('showThinkingBtn').classList.remove('d-none');
      if (!hasFinalText) document.getElementById('copyBtn').disabled = true;
    }
    setButtonLoading(translateBtn, false);
    updateTranslateBtnState();
  }
}

// 初始化
loadSettings();
applyTheme(settings.theme);
initThemeListener(settings);
bindEvents();
initCharCount();
updateTranslateBtnState();
initFileTab();
