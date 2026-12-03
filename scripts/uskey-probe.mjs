// uskey 现算验证（本地加载 Beacon，不访问上游）
import { pathToFileURL } from 'node:url'

const base = 'C:/code/pigman18/magpie-marvis-single/src/'
const cred = await import(pathToFileURL(base + 'credentials.mjs').href)
const proto = await import(pathToFileURL(base + 'protocol.mjs').href)
const fp = await import(pathToFileURL(base + 'fingerprint.mjs').href)

const account = cred.resolveAccount()
if (!account) {
  console.log('NO ACCOUNT')
  process.exit(1)
}
console.log('account:', account.openid.slice(0, 4) + '…', 'guid', account.guid, 'server', account.server)
console.log('fingerprint:', fp.fingerprintStatus())

const headers = await proto.marvisHeaders(account, { slot: 'main-auto' })
const ext = JSON.parse(headers['Ual-Access-MarvisExt'])
console.log('scene:', headers['Marvis-Scene'], '| login-type:', headers['Ual-Access-Login-Type'])
console.log('ext keys:', Object.keys(ext).join(','))
console.log('uskey length:', ext.uskey.length, '| qimei36:', ext.qimei36)
console.log('headers count:', Object.keys(headers).length)
