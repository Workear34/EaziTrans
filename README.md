# EaziTrans

一个基于大模型的 AI 翻译界面实现。

[![版本](https://img.shields.io/github/v/tag/Workear34/EaziTrans?label=version&color=2ea44f)](https://github.com/Workear34/EaziTrans/tags)
[![许可证](https://img.shields.io/github/license/Workear34/EaziTrans?color=blue)](LICENSE)
[![部署](https://img.shields.io/github/actions/workflow/status/Workear34/EaziTrans/deploy.yml?label=deploy)](https://github.com/Workear34/EaziTrans/actions/workflows/deploy.yml)
[![最近提交](https://img.shields.io/github/last-commit/Workear34/EaziTrans?label=last%20commit)](https://github.com/Workear34/EaziTrans/commits/main)
[![在线体验](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-GitHub%20Pages-2ea44f?logo=githubpages&logoColor=white)](https://workear34.github.io/EaziTrans/)

## 在线体验

https://workear34.github.io/EaziTrans/

## **声明：**

**1. 本项目为实验性项目，可能会存在问题，且随时可能暂停/停止开发。**

**2. 请保管好您的 API 密钥，目前项目使用并不安全的 localStorage 存储密钥，后续会改进密钥存储方式。**

**3. 由于本人水平和时间有限，目前代码大量依赖 AI Agent 辅助创作，因此代码质量较低，还请谅解。**

## 特点

- 支持自动识别语言和多种语言互译
- 内置 DeepSeek、Moonshot、GLM、MiniMax、OpenRouter，兼容 OpenAI Chat Completions API、OpenAI Responses API 和 Anthropic API 协议；非原始提供商可按需切换使用 Responses API
- 支持按提供商分别保存配置，支持添加自定义提供商
- 支持设置模型思考强度（低、中、高等中文档位），并在文本和文件翻译中展示思考过程
- 模型页支持测试 API 连通性
- Bootstrap 带来的简洁美观的响应式界面
- Prompt 自定义功能
- 界面交互简单易用
- 源代码开放

## 使用技术

- AI Agent 辅助创作
- Bootstrap
- Bootstrap Icons
- Vite

## 运行 & 构建方法

1. `git clone` 项目到本地
2. 运行 `npm run dev` 查看
3. 运行 `npm run build` 构建
4. 构建后将 `dist` 目录下的所有文件拷贝到服务器根目录中

## Todos

- [ ] 实现 Word、PDF 等文档翻译
- [ ] 翻译时支持开启模型思考
- [x] 通过 API 获取模型列表
- [ ] 支持多个翻译智能体并自定义
- [ ] 改进密钥存储方式
- [ ] 使用 IndexedDB 实现翻译历史记录
- [ ] 减少 AI 生成低质量代码比例
- [ ] 重写语言选择界面为可搜索选择器
- [ ] UI 库更新为 Bootstrap v6

## 许可协议

GPLv3
