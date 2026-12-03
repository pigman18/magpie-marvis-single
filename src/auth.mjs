// auth 钩子装配 —— 单账号：从本机 Marvis 客户端读取登录态
//
// magpie 的 auth 契约（实测）：
//   methods[i].authorize() 立刻返回 { url, opened, method, instructions, callback }
//   callback() 返回 { type:"success", access, refresh, expires, accountId, uid, metadata }
//   loader(getAuth) 返回 { baseURL, fetch }，fetch 里给每个请求加 Marvis 头
//   refresh(auth, provider) 返回**合并**语义的字段

import { resolveAccount, getAccount, refreshAccount } from './credentials.mjs'
import { marvisHeaders, businessHeaders } from './protocol.mjs'
import { BASE, BASE_V1, DEFAULT_MODEL, MODELS, PROVIDER } from './config.mjs'
import { usage as buildUsage, usageWindow } from './quota.mjs'
import { ICON } from './icon.mjs'

const WALLET_URL = `${BASE}/v3/marvis_get_wallet`

const fmt = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('en-US') : '0')

/** 令牌额度按北京时间每天 0 点重置；上游不返回重置时间，这里按规则推算 */
function nextResetAt(now = new Date()) {
  const CN = 8 * 3600_000
  const cn = new Date(now.getTime() + CN)
  const todayMidnightCn = Date.UTC(cn.getUTCFullYear(), cn.getUTCMonth(), cn.getUTCDate()) - CN
  const next = now.getTime() < todayMidnightCn ? todayMidnightCn : todayMidnightCn + 86_400_000
  return new Date(next).toISOString()
}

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


export function authHooks(_input, _options = {}) {
  return {
    provider: PROVIDER,
    icon: ICON,
    maxConcurrency: Number(process.env.MARVIS_MAX_CONCURRENCY ?? 1) || 1,

    // 本插件只支持单账号：本机一个 qimei36，也只能有一个客户端登录态。
    //
    // magpie 的语义（二进制里的注释，atOnceOf/declared）：
    //   「the auth hook's maxAccounts, else package.json's magpie.maxAccounts.
    //     The user's setting on the provider goes over it.」
    //   即：声明后 magpie 只让这么多个账号**同时接请求**，多出来的进储备。
    //   必须是 1..1000 的整数，0/负数/非整数会被当成「没声明」。
    //
    // 为什么不用它来「删掉」已有账号：maxAccounts 只限制同时接请求的数量，
    // 不会移除已经存在的账号行。所以真正的隔离靠 PROVIDER 换 id（见 config.mjs），
    // 这里再加一道保险，防止用户以后在本插件下又点出第二个账号。
    maxAccounts: 1,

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

    // 额度：Marvis 令牌钱包（/v3/marvis_get_wallet）—— 与 magpie-marvis 的实现一致
    // 窗口一律交给 quota.mjs 的构造器：它会拦下「缺 used / textOnly 带 amount / 非 ISO 时间」
    // 这类不会抛错、却会让卡片显示「剩余额度未知」的写法。
    usage: async (getAuth) => {
      const auth = await getAuth()
      const meta = auth?.metadata ?? {}
      const account = {
        openid: String(meta.openid ?? auth?.uid ?? ''),
        accessToken: String(auth?.access ?? auth?.key ?? ''),
        guid: String(meta.guid ?? ''),
      }
      if (!account.openid || !account.accessToken) {
        return { error: '尚未登录 Marvis', windows: [] }
      }

      let wallet
      try {
        const body = '{}'
        const res = await fetch(WALLET_URL, {
          method: 'POST',
          headers: businessHeaders(account, { query: body, method: 'POST' }),
          body,
          signal: AbortSignal.timeout(15_000),
        })
        const text = await res.text()
        if (!res.ok) throw new Error(`HTTP ${res.status}：${text.slice(0, 200)}`)
        wallet = JSON.parse(text)?.data
        if (!wallet) throw new Error(`返回体没有 data：${text.slice(0, 200)}`)
      } catch (err) {
        // 读取失败不要把整次判死：返回空窗口 + error，magpie 会保留旧值
        return { error: `读取令牌钱包失败：${err?.message ?? err}`, windows: [] }
      }

      const total = Number(wallet.total_tokens ?? 0)
      const used = Number(wallet.used_tokens ?? 0)
      const avail = Number(wallet.avail_tokens ?? Math.max(0, total - used))
      const frozen = Number(wallet.frozen_tokens ?? 0)

      return buildUsage({
        plan: 'Marvis 令牌',
        windows: [
          // 主窗口：数量型（amount + limit）。路由排序读的就是它。
          usageWindow({
            name: '令牌用量',
            amount: used,
            limit: total,
            unit: 'tokens',
            resetsAt: nextResetAt(),
            display: `${fmt(avail)} 可用 / 共 ${fmt(total)}`,
          }),
          // 冻结额度单独一条，只上卡片（不影响路由）
          ...(frozen > 0
            ? [usageWindow({ name: '冻结中', textOnly: true, display: `冻结 ${fmt(frozen)}` })]
            : []),
        ],
      })
    },
  }
}
