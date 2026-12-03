// 插件图标（内联 data URI，magpie 的 magpie.icon / auth.icon 只接受 https URL 或 data: URI）
// 同一份内容也写在 package.json 的 magpie.icon 里 —— 两处必须一致。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const svg = readFileSync(join(HERE, '..', 'assets', 'icon.svg'), 'utf8')

export const ICON = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
