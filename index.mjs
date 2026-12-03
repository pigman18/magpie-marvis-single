// 腾讯 Marvis 单账号版 —— magpie 供应商插件
//
// 与 magpie-marvis(0.2.58) 的关键差异：
//   1. 只支持单账号：直接复用本机 Marvis 客户端的登录态（MarvisHost.log），不自己扫码登录
//   2. guid 用**本机真实设备身份**（注册表 svid），不再按账号随机生成
//   3. 请求形状对齐 2026-12 实测可用的版本：scene=chat、MarvisExt 7 段、login-type=6
//
// 入口只导出一个插件函数（多于一个会被 magpie 当成多个插件）。

import { configHook } from './src/config.mjs'
import { authHooks } from './src/auth.mjs'
import { modelsHook } from './src/models.mjs'
import { PROVIDER, MODELS } from './src/config.mjs'

export const MarvisSinglePlugin = async (input, options) => ({
  config: configHook(),
  auth: authHooks(input, options),
  provider: {
    id: PROVIDER,
    models: modelsHook(),
  },
})

export const _internal = { PROVIDER, MODELS }
