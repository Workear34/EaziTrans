# AGENTS.md — EaziTrans

## 项目概览
- **类型**：Vite 驱动的纯前端应用，无 UI 框架，采用模块化 JS 架构，含两个页面（翻译页 + 设置页）。
- **用途**：基于大模型 API（OpenAI 兼容 + Anthropic Claude）的 AI 翻译界面。
- **语言**：界面与注释均为中文。

## 开发命令
```bash
npm run dev      # 启动 Vite 开发服务器
npm run build    # 构建生产包（输出到 dist/）
npm run preview  # 预览生产构建
```

## 版本发布
版本号以 git tag 为准，关于页显示形如 `v0.4.0-4（43e0cc1 · 2026-11-09）`（tag + 距该 tag 的提交数 + 提交 ID + 提交日期），发布流程由 AI 自动执行：
1. 更新 `package.json` 中的 `"version"` 字段（需与 tag 一致，仅作构建兜底）。
2. 更新 `CHANGELOG.md`，在顶部按 `## <版本号> <日期>` 格式新增条目。
3. 打上对应版本号的 git tag（如 `v0.4.0`）。
4. 推送代码与 tag：`git push origin main --tags`。

注意：只推代码不打 tag 时，关于页会继续显示上一个 tag 的版本，提交数递增；`package.json` 与 tag 不一致时以 tag 为准。

### 更新日志写法
- 条目按变更由大到小排列：新功能、行为变更在前，文案、文档、依赖升级等小改动在后。
- 两个版本之间改动较多时做归并总结，不必逐个提交罗列。

## Commit 规范
- 提交信息使用 `<类型>: <中文说明>` 格式。
- 新功能使用 `feat:`，问题修复使用 `fix:`；冒号后的说明必须使用中文。
- 示例：`feat: 增加文件翻译功能`、`fix: 修复译文面板空白问题`。

## 文件结构
```
src/
  js/
    main.js          — 翻译页入口：初始化、事件绑定、翻译调度
    settings-page.js — 设置页入口：表单回填、改动即自动保存
    settings.js      — 设置管理（localStorage 读写）
    languages.js     — 语言代码与模型提示名映射
    providers.js     — 聚合内置提供商、自定义提供商与配置读写
    reasoning.js     — 通用思考能力、强度档位与请求参数辅助
    ui.js            — DOM 交互（Toast、对话框、主题切换、loading、复制）+ Bootstrap 组件按需注册
    api/
      index.js       — Provider 基类、工厂函数、模型列表与端点地址解析
      formats.js     — API 格式定义与适配器选择
      openai-chat-completions.js — OpenAI Chat Completions 提供商与兼容基类
      openai-responses.js        — OpenAI Responses 提供商
      claude.js      — Anthropic Claude 提供商适配器
      deepseek.js / moonshot.js / glm.js / minimax.js / openrouter.js — 各内置提供商
  scss/styles.scss   — 全局样式（@use 引入 bootstrap/scss 并合并自定义样式）
index.html           — 翻译页 UI 布局
settings.html        — 设置页 UI 布局
```

## 架构要点
- **双入口**：`index.html` → `src/js/main.js`（翻译页），`settings.html` → `src/js/settings-page.js`（设置页）。两页共用 `settings.js`、`providers.js`、`reasoning.js`、`ui.js` 与 `api/` 模块。
- **模块化**：`main.js` 仅负责翻译页编排，具体逻辑委托给各模块。`api/index.js` 定义 `Provider` 基类（`buildRequest` + `async *stream`）；`src/js/api` 下每个提供商一个文件，文件内包含适配器、默认配置、模型列表能力和思考档位兜底，并在导入时注册。`providers.js` 只聚合内置提供商并处理自定义提供商与配置读写，`api/formats.js` 管理 API 格式与适配器选择，`reasoning.js` 提供通用思考能力解析。
- **构建配置**：`vite.config.js` 通过 `define` 注入 `__APP_VERSION__`、`__GIT_COUNT__`、`__GIT_COMMIT__`、`__GIT_DATE__`（分别由 `git describe --tags --long`、`git rev-parse --short`、`git log -1 --format=%cs` 读取，git 不可用时自动降级），并通过 `rollupOptions.input` 配置多页构建（`index.html` + `settings.html`）；CI 的 checkout 需 `fetch-depth: 0` 才能取到 tag。
- **依赖**：`bootstrap`（固定 `6.0.0-alpha.2`）、`bootstrap-icons`、`@floating-ui/dom`；Vite 处理 ESM 导入。Bootstrap 6 为纯 ESM，且不再需要 `@popperjs/core`（已由 `@floating-ui/dom` 取代）。

## 关键实现细节
- **设置持久化**：`settings.js` 管理所有配置（System Prompt、User Prompt、主题等）及 API 配置；`provider` 保存当前提供商 ID，`providerConfigs` 按提供商保存 BASE URL、路径、密钥、模型、思考档位、模型思考能力和 Responses API 开关，`customProviders` 保存自定义提供商定义。旧版扁平的 `apiUrl`、`apiKey`、`model` 会自动迁入当前提供商，不弹升级提示。
- **设置自动保存**：`settings-page.js` 监听表单各控件的 `input`/`change` 事件，改动即调用 `saveSettings()` 写入 localStorage，无保存按钮；`baseUrl` 失焦时校验 URL 格式，切换提供商时回填对应配置；选择中及以上思考强度会弹出耗时提示。
- **提供商架构**：`src/js/api` 下一个提供商一个文件；OpenAI 的 Chat Completions 与 Responses 分别是 `openai-chat-completions.js` 和 `openai-responses.js`。每个文件自带默认地址、适配器、模型列表支持和思考档位兜底，`providers.js` 只聚合这些定义。`createProvider()` 按 `getProviderAdapter()` 选出的适配器名创建实例；自定义提供商仍按 API 格式选择。设置页可添加、编辑名称、编辑格式和删除自定义提供商，格式对话框中的 Gemini 暂不支持；没有官方模型列表的 GLM 会隐藏获取模型列表按钮。非原始提供商当前为 OpenAI Chat 格式时，可在表单中勾选「使用 Responses API」，请求改用 Responses 适配器和 `/responses` 路径；自定义提供商也可直接在格式中选择 Responses。
- **端点地址解析**：`resolveEndpointUrl(baseUrl, path)` 将 BASE URL 与用户填写的接口路径（如 `/chat/completions`）拼接为实际请求地址；模型列表端点由 `getModelsPath(path)` 推导，替换格式对应的端点后缀。
- **流式翻译**：`translate()` 函数调用 `provider.buildRequest()` 构建请求 → `resolveEndpointUrl()` 解析端点 → `fetch` → `provider.stream()` 流式读取 `{ type: 'reasoning' | 'text', text }` 事件。
- **OpenAI Chat Completions 适配器**：`openai-chat-completions.js` 提供通用 OpenAI 兼容实现；DeepSeek、Moonshot、GLM、MiniMax、OpenRouter 各自文件通过覆盖 `applyReasoning()` 生成厂商专属思考参数。SSE 解析 `data:` 行、`content` 及 `reasoning_content` / `reasoning` / `reasoning_details`，同时产出思考与最终文本事件。
- **OpenAI Responses 适配器**：构建 Responses API 请求体，按选择发送 `reasoning.effort`，开启思考时附带 `reasoning.summary: 'auto'`；SSE 解析 `event:` + `data:`，提取 `response.output_text.delta`、`response.reasoning_summary_text.delta` 和 `response.reasoning_text.delta`。
- **Claude 适配器**：构建 Messages API 请求体，按能力发送 adaptive/enabled thinking 与 `output_config.effort`，思考开启时提高 `max_tokens`；SSE 解析 `content_block_delta` 中的 `thinking_delta` 和 `text_delta`。
- **自动翻译**：`sourceText` 输入与语言选择变化时触发防抖（1 秒），自动执行翻译。
- **语言交换**：源语言为“自动检测”时阻止交换并弹出提示。
- **主题切换**：`ui.js` 提供浅色/深色/跟随系统三种选项，`auto` 模式下通过 `matchMedia` 实时响应系统主题变化。
- **思考过程**：文本和文件翻译先显示思考内容，收到正式译文后替换；思考显示期间禁用复制。翻译结束后可用灯泡按钮在对话框查看。文件翻译会按请求保存全部思考并带序号展示。
- **模型列表**：以展示名称作为标题，模型 ID 作为 badge 放在标题旁；接口只返回 ID 时直接显示 ID，不显示 badge。元数据只渲染接口实际返回的字段，缺失时不留空位；各提供商文件声明模型列表能力与思考档位兜底，`reasoning.js` 解析 DeepSeek、OpenRouter、Anthropic 返回的思考档位。
- **API 测试**：模型页可发送短文本 `Hello` 到当前提供商配置，在对话框显示返回文本或错误信息。
- **对话框**：`ui.js` 提供通用 `Dialog` 类（v5 的 `Modal` 在 v6 更名）封装 Bootstrap 对话框的 `show()`/`hide()`；具体元素查找与事件绑定由页面负责（如模型列表、提供商管理、重置确认框）。

## Bootstrap 6 约定（迁移后需遵守）
- **CSS 令牌不带前缀**：项目自行编译 Bootstrap 源码，因此 `--bs-*` 前缀不存在。自定义样式中写 `var(--border-color)`、`var(--card-spacer-y)`、`var(--radius-5)`、`var(--primary-base)`；**不要**再写 `--bs-*`（那是 dist/CDN 版经 PostCSS 加前缀后的结果）。
- **断点/状态语法改为前缀 + 冒号**：`col-md-6` → `md:col-6`、`navbar-expand-lg` → `lg:navbar-expand`、`d-md-none` → `md:d-none`；`xxl` 更名为 `2xl`，`lg` 断点由 992px 变为 1024px。
- **间距刻度已变**：v5 的 `2/3/4/5` 对应 v6 的 `3/5/7/12`。新增代码改动间距时按 v6 刻度书写。
- **组件更名**：Modal → Dialog（原生 `<dialog>`）、Offcanvas → Drawer（原生 `<dialog class="drawer">`）、Dropdown → Menu；`data-bs-toggle` 同步改为 `dialog`/`drawer`/`menu`，v5 的 `data-bs-toggle="pill"` 已失效，必须写 `tab`。
- **按钮改为组合类**：`btn-primary` → `btn-solid theme-primary`，`btn-outline-secondary` → `btn-outline theme-secondary`（`.btn` 基类无需重复书写）。颜色工具类 `text-*` → `fg-*`，`bg-body-tertiary` → `bg-1`~`bg-4`。
- **CSS 级联层**：Bootstrap 组件样式包裹在 `@layer` 中，`styles.scss` 中的自定义样式不在任何层内，天然优先，覆盖时无需提高选择器权重。
- **按需导入组件**：`ui.js` 只导入用到的 `bootstrap/js/dist/*.js`（导入即完成该组件的数据 API 注册）。不要改回 `import * as bootstrap from 'bootstrap'`，那会把 Datepicker 等未用组件及其 `vanilla-calendar-pro` 依赖打进产物。
- **alpha.2 起**：网格 gutter 使用原生 CSS `gap`，不要再给 `.row` 加负 margin 或给列加 padding 来模拟 gutter；Dialog/Drawer 的滚动条补偿由 Bootstrap JS 完成，不要恢复 `scrollbar-gutter: stable`；`.btn-close` 默认用 `--fg-body`，需要跟随周围文字颜色的自定义组件显式设置 `--btn-close-color: currentcolor`。

## 注意事项
- **实验性项目**：代码注释与 README 均表明处于开发阶段，可能存在问题。
- **密钥安全**：应用明确提示 `localStorage` 存储 API 密钥不安全；修改相关逻辑时需保留此提示或采用更安全的替代方案。
- **无测试框架**：项目未配置任何测试或 lint 工具，修改后只需手动验证构建和页面功能。

## ⚠️ 临时：bootstrap-v6 分支处理规则
本节是临时规则，`bootstrap-v6` 合入 `main` 后即失效。**当用户要求把 `bootstrap-v6` 合并进 `main`，或声称已经合并时，必须先提醒用户：是否删除本节规则。**

- `bootstrap-v6` 是 Bootstrap 6 迁移试验分支，只在分支上继续推进；**禁止**把该分支合入 `main`，也**禁止** rebase 该分支。
- 保持同步：在 `bootstrap-v6` 上执行 `git merge main`（把 main 合进 v6），使 `main` 始终是它的祖先，将来合并可 fast-forward。
- 冲突处理：保留 v6 的类名与结构（如 `Dialog`、Bootstrap 6 组合类），采用 main 的文案与逻辑改动。
- 通用改动（如版本号显示、文档）同样要同步到该分支；推送前先在本地 `npm run build` 验证。
- v6 分支推送不会触发 GitHub Pages 部署（部署仅在 `main` 推送时触发）。
