// auth 钩子装配 —— 单账号：从本机 Marvis 客户端读取登录态
//
// magpie 的 auth 契约（实测）：
//   methods[i].authorize() 立刻返回 { url, opened, method, instructions, callback }
//   callback() 返回 { type:"success", access, refresh, expires, accountId, uid, metadata }
//   loader(getAuth) 返回 { baseURL, fetch }，fetch 里给每个请求加 Marvis 头
//   refresh(auth, provider) 返回**合并**语义的字段

import { resolveAccount, getAccount, refreshAccount, CACHE_PATH } from './credentials.mjs'
import { marvisHeaders } from './protocol.mjs'
import { BASE_V1, DEFAULT_MODEL, MODELS, PROVIDER } from './config.mjs'
import { fingerprintStatus } from './fingerprint.mjs'

function maskOpenid(openid) {
  const s = String(openid ?? '')
  return s.length <= 8 ? s : `${s.slice(0, 4)}…${s.slice(-4)}`
}

/** 登录成功的返回值（refresh 必须有，否则 magpie 不落盘账号） */
function authOf(account) {
  return {
    type: 'success',
    access: account.accessToken,
    refresh: account.refreshToken || account.accessToken,
    expires: account.expiresAt || 0,
    accountId: `Marvis · ${maskOpenid(account.openid)}`,
    uid: account.openid,
    metadata: {
      openid: account.openid,
      guid: account.guid,
      loginType: '6',
    },
  }
}

const modelList = () => Object.keys(MODELS)

export function authHooks(_input, _options = {}) {
  return {
    provider: PROVIDER,
    maxConcurrency: Number(process.env.MARVIS_MAX_CONCURRENCY ?? 1) || 1,

    methods: [
      {
        type: 'oauth',
        label: '从本机 Marvis 读取登录态（单账号）',
        async authorize() {
          let found = null
          try {
            found = resolveAccount()
          } catch {
            found = null
          }
          return {
            // opened:true + method:"auto"：不弹浏览器，回调由我们自己完成
            url: '',
            opened: true,
            method: 'auto',
            instructions: found
              ? `已找到本机 Marvis 登录态（${maskOpenid(found.openid)}），点完成后导入。`
              : '本机没找到 Marvis 登录态。请先打开 Marvis 客户端并登录一次（之后可以关掉），再回来点完成。',
            async callback() {
              const account = await getAccount()
              return authOf(account)
            },
          }
        },
      },
    ],

    // 续期：合并语义，只回这几个字段
    refresh: async (authOrGetter) => {
      const auth = typeof authOrGetter === 'function' ? await authOrGetter() : authOrGetter
      const meta = auth?.metadata ?? {}
      const account = {
        openid: String(meta.openid ?? auth?.uid ?? ''),
        accessToken: String(auth?.access ?? auth?.key ?? ''),
        guid: String(meta.guid ?? ''),
        refreshToken: String(auth?.refresh ?? ''),
        expiresAt: Number(auth?.expires ?? 0) || 0,
        server: 'magpie-auth',
      }
      const next = await refreshAccount(account)
      return {
        access: next.accessToken,
        refresh: next.refreshToken,
        expires: next.expiresAt,
        metadata: { ...meta },
      }
    },

    // 每个请求都重新取账号（缓存/日志可能已变，例如客户端换了号）
    loader: (getAuth) => ({
      baseURL: BASE_V1,
      async fetch(input, init = {}) {
        const auth = await getAuth()
        const meta = auth?.metadata ?? {}
        const account = {
          openid: String(meta.openid ?? auth?.uid ?? ''),
          accessToken: String(auth?.access ?? auth?.key ?? ''),
          guid: String(meta.guid ?? ''),
          refreshToken: String(auth?.refresh ?? ''),
        }
        if (!account.openid || !account.accessToken || !account.guid) {
          throw new Error(
            '没有可用的 Marvis 登录态：请在插件账号里点「从本机 Marvis 读取登录态」重新导入一次。',
          )
        }

        // 取 body 里的 model 作为槽位名
        let slot = DEFAULT_MODEL
        try {
          const raw = init.body
          const text =
            typeof raw === 'string'
              ? raw
              : raw instanceof Uint8Array
                ? new TextDecoder().decode(raw)
                : ''
          if (text) {
            const parsed = JSON.parse(text)
            if (parsed && typeof parsed.model === 'string' && parsed.model) slot = parsed.model
          }
        } catch {
          /* 解析不了就用默认槽位 */
        }

        const headers = new Headers(init.headers || {})
        const marvis = await marvisHeaders(account, { slot })
        for (const [k, v] of Object.entries(marvis)) headers.set(k, v)

        return fetch(input, { ...init, headers })
      },
    }),

    // 诊断用：状态快照
    usage: async () => {
      const fp = fingerprintStatus()
      return {
        windows: [],
        plan: fp.beacon ? `设备指纹就绪 · ${modelList().length} 个模型` : `设备指纹异常：${fp.beaconError}`,
        extra: { credentialsPath: CACHE_PATH, nativeDir: fp.nativeDir },
      }
    },
  }
}
