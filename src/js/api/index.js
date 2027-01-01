// src/api/index.js

export class Provider {
  // 提供商对应的 API 端点路径，配合 resolveEndpointUrl 使用
  static endpointPath = '';
  // 模型列表接口的路径、游标参数名和单页数量（0 表示不发送 limit）
  static modelsPath = '/models';
  static modelsCursorParam = 'after';
  static modelsPageLimit = 0;

  buildRequest(text, srcLang, tgtLang, config) {
    throw new Error('Not implemented');
  }

  async *stream(response) {
    throw new Error('Not implemented');
  }

  getHeaders(config) {
    return {};
  }

  // 模型列表地址：API 地址已含完整端点时先替换为模型路径，否则直接拼接
  getModelsUrl(config, after) {
    const baseUrl = String(config.apiUrl || '').trim().replace(/\/+$/, '');
    const endpointPath = this.constructor.endpointPath;
    const root = endpointPath && baseUrl.endsWith(endpointPath)
      ? baseUrl.slice(0, -endpointPath.length)
      : baseUrl;

    const params = new URLSearchParams();
    if (this.constructor.modelsPageLimit) {
      params.set('limit', String(this.constructor.modelsPageLimit));
    }
    if (after) params.set(this.constructor.modelsCursorParam, after);
    const query = params.toString();

    return `${root}${this.constructor.modelsPath}${query ? `?${query}` : ''}`;
  }

  // 按各提供商的游标分页拉取完整模型列表，返回 { id, name }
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
          const name = typeof item.display_name === 'string' && item.display_name
            ? item.display_name
            : id;
          models.set(id, { id, name });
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

export function createProvider(name) {
  const ProviderClass = providers[name];
  if (!ProviderClass) {
    throw new Error(`Unknown provider: ${name}`);
  }
  return new ProviderClass();
}

// 将用户配置的 API 基础地址解析为提供商的实际端点地址。
// 兼容两种填法：基础地址（如 https://api.example.com）或完整端点地址（已含路径则原样返回）。
export function resolveEndpointUrl(baseUrl, path) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  return trimmed.endsWith(path) ? trimmed : trimmed + path;
}
