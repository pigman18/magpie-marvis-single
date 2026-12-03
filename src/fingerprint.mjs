// 设备指纹 —— uskey 与 qimei36
//
// 2026-11-17 之后，/v1/chat/completions 会校验 MarvisExt.uskey 是否由官方
// Beacon SDK 按本次请求的 busInfo 现算；随机串必 4100404。
//
// native 四件套随 Marvis 客户端安装：<安装目录>\Application\<版本>\win32-native\
// 优先级：MARVIS_NATIVE_DIR → 插件 native/ → 自动扫描安装目录（取版本最高）

import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const HERE = dirname(fileURLToPath(import.meta.url))

export const REQUIRED = ['beacon_napi.node', 'qimei.dll', 'beacon_sdk.dll', 'beacon_wrapper.dll']

const CLIENT_ROOTS = [
  'D:\\Code\\Editer\\Marvis',
  'C:\\Program Files\\Tencent\\Marvis',
  'C:\\Program Files\\Marvis',
  'C:\\Program Files (x86)\\Tencent\\Marvis',
  'C:\\Program Files (x86)\\Marvis',
  join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Marvis'),
]

function hasAll(dir) {
  return REQUIRED.every((name) => existsSync(join(dir, name)))
}

function newestUnderApplication(root) {
  const appDir = join(root, 'Application')
  if (!existsSync(appDir)) return null
  let versions
  try {
    versions = readdirSync(appDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
  } catch {
    return null
  }
  const weight = (name) => name.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : -1))
  versions.sort((a, b) => {
    const l = weight(a)
    const r = weight(b)
    for (let i = 0; i < Math.max(l.length, r.length); i += 1) {
      const d = (r[i] ?? -1) - (l[i] ?? -1)
      if (d !== 0) return d
    }
    return 0
  })
  for (const v of versions) {
    const cand = join(appDir, v, 'win32-native')
    if (hasAll(cand)) return cand
  }
  return null
}

export function resolveNativeDir() {
  const explicit = process.env.MARVIS_NATIVE_DIR
  if (explicit) return explicit
  const bundled = join(HERE, '..', 'native')
  if (hasAll(bundled)) return bundled
  for (const root of CLIENT_ROOTS) {
    if (!root) continue
    const found = newestUnderApplication(root)
    if (found) return found
  }
  return bundled
}

const NATIVE_DIR = resolveNativeDir()
const APP_KEY = process.env.MARVIS_QIMEI_APPKEY || '0WIN06Y06DKV1IUQ'
const BUS_ID = 'marvis'

let beacon = null
let beaconTried = false
let beaconError = ''
let qimeiCache = ''

function loadBeacon(appVersion) {
  if (beaconTried) return beacon
  beaconTried = true
  try {
    const missing = REQUIRED.filter((n) => !existsSync(join(NATIVE_DIR, n)))
    if (missing.length) {
      beaconError = `缺 ${missing.join(' / ')}（目录 ${NATIVE_DIR}）。装好 Marvis 客户端后重载插件即可；自定义安装用 MARVIS_NATIVE_DIR 指到 win32-native。`
      return null
    }
    const mod = require(join(NATIVE_DIR, 'beacon_napi.node'))
    try {
      mod.init(APP_KEY, appVersion)
    } catch (err) {
      beaconError = `Beacon init 失败：${err?.message ?? err}`
    }
    beacon = mod
    return mod
  } catch (err) {
    beaconError = `Beacon 加载失败：${err?.message ?? err}`
    return null
  }
}

/** 按请求上下文出票 */
export async function getUskey(busInfo, appVersion) {
  if (!busInfo) throw new Error('getUskey 需要 busInfo')
  const mod = loadBeacon(appVersion)
  if (mod && typeof mod.getUskey === 'function') {
    const ticket = String(mod.getUskey(BUS_ID, busInfo) ?? '').trim()
    if (ticket && ticket !== 'null') return ticket
    beaconError = beaconError || 'getUskey 返回空'
  }
  throw new Error(`Marvis 设备指纹出票失败：${beaconError || 'Beacon 不可用'}`)
}

/** Marvis 客户端数据目录候选 */
function clientRoots() {
  const bases = [process.env.APPDATA, process.env.LOCALAPPDATA, process.env.TEMP].filter(Boolean)
  return bases.flatMap((b) => [join(String(b), 'Tencent', 'Marvis'), join(String(b), 'Marvis')])
}

const QIMEI_RX = /qimei36\W{0,3}([0-9a-f]{36,40})\b/i
const SKIP_DIR = /(Cache|GPUCache|Code Cache|Crashpad|node_modules)/i
const MAX_FILE = 16 * 1024 * 1024

function scanForQimei(dir, depth) {
  if (depth > 5) return ''
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return ''
  }
  for (const e of entries) {
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      if (SKIP_DIR.test(e.name)) continue
      const hit = scanForQimei(full, depth + 1)
      if (hit) return hit
      continue
    }
    if (!/\.(log|txt|json)$/i.test(e.name)) continue
    try {
      if (statSync(full).size > MAX_FILE) continue
      const m = QIMEI_RX.exec(readFileSync(full, 'utf8'))
      if (m) return m[1]
    } catch {
      /* skip */
    }
  }
  return ''
}

/** 设备 qimei36：MARVIS_QIMEI36 → 客户端日志 → Beacon.getQimei() */
export function qimei36Of() {
  const env = String(process.env.MARVIS_QIMEI36 || '').trim()
  if (/^[0-9a-f]{36,40}$/i.test(env)) return env.toLowerCase()
  if (qimeiCache) return qimeiCache
  for (const root of clientRoots()) {
    if (!existsSync(root)) continue
    const found = scanForQimei(root, 0)
    if (found) {
      qimeiCache = found
      return found
    }
  }
  if (beacon && typeof beacon.getQimei === 'function') {
    try {
      const v = String(beacon.getQimei() ?? '').trim()
      if (v) {
        qimeiCache = v
        return v
      }
    } catch {
      /* ignore */
    }
  }
  return ''
}

/** 客户端版本（写进 MarvisExt 的 clientVersion） */
export function clientVersion() {
  const env = String(process.env.MARVIS_CLIENT_VERSION || '').trim()
  if (env) return env
  const logPath = join(String(process.env.TEMP || ''), 'Tencent', 'Marvis', 'logs', 'MarvisHost.log')
  try {
    if (existsSync(logPath)) {
      const text = readFileSync(logPath, 'utf8')
      const all = [...text.matchAll(/clientVersion":"([0-9][0-9.]{2,})"/g)]
      if (all.length) return all[all.length - 1][1]
    }
  } catch {
    /* ignore */
  }
  return '1.60.3700.78'
}

export function fingerprintStatus() {
  return { nativeDir: NATIVE_DIR, beacon: beacon !== null, beaconError, qimei36: qimei36Of() }
}
