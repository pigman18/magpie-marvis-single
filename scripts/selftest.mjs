// 本地自测：不访问 Marvis 上游，只验证插件钩子装配与本地凭据读取
import { pathToFileURL } from 'node:url'

const p = pathToFileURL('C:/code/pigman18/magpie-marvis-single/index.mjs').href
const mod = await import(p)
console.log('exports:', Object.keys(mod))

const plugin = mod.MarvisSinglePlugin
if (typeof plugin !== 'function') throw new Error('入口没有导出插件函数')

const hooks = await plugin({}, {})
console.log('hooks:', Object.keys(hooks))

const cfg = { provider: {} }
await hooks.config(cfg)
// 不要写死 'marvis'：provider id 是可改的（见 src/config.mjs），用插件导出的那个
const prov = cfg.provider[mod._internal.PROVIDER]
if (!prov) {
  throw new Error(
    `config 钩子没有注册 provider '${mod._internal.PROVIDER}'，实际注册了：${Object.keys(cfg.provider).join(', ') || '(无)'}`,
  )
}
console.log('provider:', prov.name, '| npm:', prov.npm, '| api:', prov.api)
console.log('maxAccounts:', hooks.auth.maxAccounts, '| maxConcurrency:', hooks.auth.maxConcurrency)
console.log('models:', Object.keys(prov.models).join(', '))

const method = hooks.auth.methods[0]
console.log('method:', method.type, method.label)
const auth = await method.authorize()
console.log('authorize ->', { url: auth.url, opened: auth.opened, method: auth.method })
console.log('instructions:', String(auth.instructions).slice(0, 60))

const ok = await auth.callback()
console.log('callback ->', {
  type: ok.type,
  accountId: ok.accountId,
  access: String(ok.access).slice(0, 10),
  hasRefresh: Boolean(ok.refresh),
  expires: ok.expires,
  guid: ok.metadata?.guid,
})
