// provider.models —— 模型目录（可选的完整集）
//
// Marvis 客户端配置里的完整模型目录不是开放的（原插件自 Fernet 加密的
// config_defaults.yaml 读，本仓库不带密钥）。这里返回：
//   1. 7 个**可用对话槽位**（config.mjs 静态表，带上下文/能力）—— 真实请求都走这些；
//   2. 上游目录里其余**原始 id**（app.log 观测到的场景子路由 / 快照）—— 用默认能力，
//      只做曝光，可 `disabled` 隐藏，避免把非对话模型当成聊天模型。
//
// ⚠ `provider.models` 返回的是 **OpenCode Model 形状**：能力字段是
//   `capabilities.input`（对象）+ `toolcall`，不是 config 钩子里那套
//   `modalities`（数组）+ `tool_call`。写混不会报错，只会让能力静默为假。

import { MODELS } from './config.mjs'

/** 上游目录额外 id（观测自客户端 app.log 完整名单，减去已在本插件映射的槽位） */
const EXTRA_IDS = [
  'deepseek-v4-pro-202606',
  'deepseek-v4-flash-ga-260731',
  'hy3',
  'gpt-5.4-2026-03-05',
  'HY-Vision-2.0-instruct',
  'hy4',
  'qwen-finetune-Dpo-1020',
  'deepseek-v4.1-flash-official',
  'deepseek-v4.1-flash-external',
  'hunyuan-2.0-instruct-20251111',
  'venus-vision-llm',
  'app-auto',
  'file-auto',
  'computer-auto',
  'browser-auto',
]

/** 把 config 钩子的静态模型形状转成 OpenCode Model 形状 */
function toModelShape(key, m) {
  return {
    id: key,
    name: m.name,
    limit: m.limit,
    reasoning: Boolean(m.reasoning),
    toolcall: Boolean(m.tool_call),
    capabilities: {
      input: { text: true, ...(m.modalities?.input?.includes('image') ? { image: true } : {}) },
    },
    ...(m.variants ?? {}),
  }
}

/** 未知 id 的默认能力：当成文本模型，给个合理窗口，不标工具 */
function defaultModel(id) {
  return {
    id,
    name: id,
    limit: { context: 200000, output: 32000 },
    reasoning: false,
    toolcall: false,
    capabilities: { input: { text: true } },
  }
}

export function modelsHook() {
  // 返回 magpie 的模型目录：7 个已知槽位（Model 形状）+ 上游额外 id
  return async (_provider, _info) => {
    const out = {}
    for (const [key, m] of Object.entries(MODELS)) {
      out[key] = toModelShape(key, m)
    }
    for (const id of EXTRA_IDS) {
      if (!out[id]) out[id] = defaultModel(id)
    }
    return out
  }
}
