// 额度钩子验证：调用 /v3/marvis_get_wallet 一次（只读），打印 usage 结果
import { pathToFileURL } from 'node:url'

const base = 'C:/code/pigman18/magpie-marvis-single/src/'
const auth = await import(pathToFileURL(base + 'auth.mjs').href)
const cred = await import(pathToFileURL(base + 'credentials.mjs').href)

const account = cred.resolveAccount()
if (!account) {
  console.log('NO ACCOUNT')
  process.exit(1)
}
const fakeAuth = {
  access: account.accessToken,
  refresh: account.refreshToken,
  expires: account.expiresAt,
  metadata: { openid: account.openid, guid: account.guid, loginType: '6' },
}
const getAuth = async () => fakeAuth

const hooks = auth.authHooks({}, {})
console.log('icon len:', String(hooks.icon).length)
const res = await hooks.usage(getAuth)
console.log(JSON.stringify(res, null, 2))
