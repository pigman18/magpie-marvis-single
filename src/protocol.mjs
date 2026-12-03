// Marvis 上游协议 —— 请求头
//
// 依据 2026-12 实测可用的形状（与 dsh-connect-marvis 一致）：
//   · Marvis-Scene = chat（不是 agent_chat）
//   · Ual-Access-Login-Type = 6
//   · Ual-Access-MarvisExt 只放 7 个键 + originOpenID，字母序，紧凑 JSON：
//     clientPlatformVersion / clientVersion / guid / nonce / originOpenID / qimei36 / reqScene / uskey
//   · busInfo 七段，model= 用槽位名，与 body.model 一致
//   · UA 用 Marvis agent 自己的 AsyncOpenAI/Python 2.32.0

import { randomUUID, createHash } from 'node:crypto'
import { getUskey, qimei36Of, clientVersion } from './fingerprint.mjs'
import { ACCESS_KEY, BUSINESS_ID } from './config.mjs'

export const CLIENT_UA = 'AsyncOpenAI/Python 2.32.0'
const SCENE = 'chat'
const AGENT_TAG = 'main'
const LOGIN_TYPE = '6'

const hex32 = () => randomUUID().replace(/-/g, '')

export async function marvisHeaders(account, { slot }) {
  const conversationId = `conv_${hex32()}`
  const responseId = `resp_${hex32()}`
  const nonce = randomUUID()
  const version = clientVersion()

  const busInfo = [
    `marvisAgentTag=${AGENT_TAG}`,
    `marvisConversationID=${conversationId}`,
    `marvisResponseID=${responseId}`,
    `marvisScene=${SCENE}`,
    `model=${slot}`,
    `nonce=${nonce}`,
    `originOpenID=${account.openid}`,
  ].join('&')

  const uskey = await getUskey(busInfo, version)

  const ext = JSON.stringify({
    clientPlatformVersion: version,
    clientVersion: version,
    guid: account.guid,
    nonce,
    originOpenID: account.openid,
    qimei36: qimei36Of(),
    reqScene: 1,
    uskey,
  })

  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': CLIENT_UA,
    'X-Stainless-Lang': 'python',
    'X-Stainless-Package-Version': '2.32.0',
    'X-Stainless-OS': 'Windows',
    'X-Stainless-Arch': 'other:amd64',
    'X-Stainless-Runtime': 'CPython',
    'X-Stainless-Runtime-Version': '3.11.9',
    'X-Stainless-Async': 'async:asyncio',
    'X-Stainless-Retry-Count': '0',
    Authorization: 'Bearer placeholder',
    'Ual-Access-Openid': account.openid,
    'Ual-Access-Access-Token': account.accessToken,
    'Ual-Access-Login-Type': LOGIN_TYPE,
    'Ual-Access-Guid': account.guid,
    'Ual-Access-Requestid': responseId,
    'Marvis-AgentTag': AGENT_TAG,
    'Marvis-Conversation-ID': conversationId,
    'Marvis-Response-ID': responseId,
    'Marvis-Scene': SCENE,
    'Marvis-Model-Level': '1',
    'Marvis-Protocol-Version': '1000',
    'X-Device-GUID': account.guid,
    'Ual-Access-MarvisExt': ext,
  }
}

/** /v3 业务接口签名：md5(query + timestamp + accessKey + nonce) */
export function ualSignature(query, timestamp, nonce) {
  return createHash('md5').update(query + timestamp + ACCESS_KEY + nonce).digest('hex')
}

/**
 * /v3/* 业务接口的请求头（额度、账号信息等只读接口用）。
 * 与模型网关不同：这里要 UAL 签名。
 */
export function businessHeaders(account, { query, method = 'GET' }) {
  const timestamp = String(Date.now())
  const nonce = String(1000 + Math.floor(Math.random() * 9000))
  const headers = {
    Accept: '*/*',
    'User-Agent': CLIENT_UA,
    'Ual-Access-Businessid': BUSINESS_ID,
    'Ual-Access-Timestamp': timestamp,
    'Ual-Access-Nonce': nonce,
    'Ual-Access-Signature': ualSignature(query, timestamp, nonce),
    'Ual-Access-Guid': account.guid,
    'Ual-Access-Access-Token': account.accessToken,
    'Ual-Access-Login-Type': LOGIN_TYPE,
    'Ual-Access-Openid': account.openid,
  }
  if (method !== 'GET') headers['Content-Type'] = 'application/json; charset=utf-8'
  return headers
}
