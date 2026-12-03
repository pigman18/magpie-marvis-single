// provider 声明与模型目录（静态：Marvis 没有公开的模型列表接口）
//
// ⚠ 这里的 key 就是上游槽位名，网关把请求 body.model 填成它，
//    我们再把它写进 busInfo 的 model= 段，两边必须一致。

// ⚠ provider id 必须与多账号版 magpie-marvis 的 'marvis' 区分开。
//
// magpie 按 provider id 存取账号（plugin-auth.json 的键就是 id / id#xxxxxx），
// 两个插件用同一个 id 就会共用同一份账号存储：装了本插件后，多账号版留下的
// QQ·xxx / 微信·xxx 会全部出现在账号列表里，本插件「只复用本机客户端登录态」
// 的前提就被破坏了 —— 那些账号带着各自的 token，会被当成可选账号去发请求。
//
// 改成一个本插件专用的 id 后，两边账号互不可见；旧账号仍留在 'marvis' 下，
// 想彻底清掉就在 magpie 里删掉那个 provider，或手动清 plugin-auth.json。
export const PROVIDER = 'marvis-single'
export const PROVIDER_NAME = '腾讯 Marvis（单账号）'
export const BASE = 'https://yybadaccess.3g.qq.com'
export const BASE_V1 = `${BASE}/v1`
export const REFRESH_PATH = '/marvis_client_login/marvis_refresh_token'

/** /v3 业务接口签名用的 accessKey（逆向自客户端渲染层） */
export const ACCESS_KEY = 'fpzkeTlcGLVP37qiOWd29MyaOqaJYxMi'
export const BUSINESS_ID = 'marvis_client'

export const MODELS = {
  'main-auto': {
    name: 'DeepSeek V4.1 Flash',
    limit: { context: 1000000, output: 32000 },
    reasoning: true,
    tool_call: true,
    modalities: { input: ['text', 'image'] },
  },
  'deepseek-v4-pro-external': {
    name: 'DeepSeek V4 Pro',
    limit: { context: 256000, output: 64000 },
    reasoning: true,
    tool_call: true,
    modalities: { input: ['text', 'image'] },
  },
  'claude-sonnet-4-6': {
    name: 'Claude Sonnet 4.6',
    limit: { context: 200000, output: 64000 },
    reasoning: true,
    tool_call: true,
    modalities: { input: ['text', 'image'] },
  },
  'claude-opus-4-6': {
    name: 'Claude Opus 4.6',
    limit: { context: 200000, output: 64000 },
    reasoning: true,
    tool_call: true,
    modalities: { input: ['text', 'image'] },
  },
  'gpt-5.4': {
    name: 'GPT-5.4',
    limit: { context: 400000, output: 128000 },
    reasoning: true,
    tool_call: true,
    modalities: { input: ['text', 'image'] },
  },
  'hy3-preview-agent-real': {
    name: '混元 Hy3',
    limit: { context: 256000, output: 32000 },
    reasoning: true,
    tool_call: true,
    modalities: { input: ['text'] },
  },
  'hunyuan-turbos-vision': {
    name: 'HY-Vision 2.0',
    limit: { context: 128000, output: 16000 },
    reasoning: false,
    tool_call: false,
    modalities: { input: ['text', 'image'] },
  },
}

export const DEFAULT_MODEL = 'main-auto'

/** config 钩子：声明 provider 与默认模型（未登录时也要有内容） */
export function configHook() {
  return async (cfg) => {
    cfg.provider ??= {}
    cfg.provider[PROVIDER] ??= {
      name: PROVIDER_NAME,
      npm: '@ai-sdk/openai-compatible',
      api: BASE_V1,
      models: MODELS,
    }
  }
}
