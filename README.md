# magpie-marvis-single

magpie / OpenCode 供应商插件：把**本机已经登录的腾讯 Marvis 客户端**接入 magpie 的模型选择器，
单账号、无需扫码、无需 API Key。

## 与 magpie-marvis(0.2.58) 的区别

| | magpie-marvis 0.2.58 | 本插件 |
|---|---|---|
| 账号 | 多账号（自己 OAuth 登录） | **单账号**（复用客户端登录态） |
| guid | 每个账号随机生成 | **本机真实设备 guid**（来自客户端登录态/日志） |
| 登录 | 扫码 / 粘贴回调 | **一键读取本机登录态** |
| 请求形状 | `scene=agent_chat`，MarvisExt 11 段 | `scene=chat`，MarvisExt 8 段（实测可用） |
| 续期 | 自建 refresh | 同端点，refreshToken 来自客户端 |

## 依赖

1. 本机装过 **Marvis Windows 客户端**并**至少登录过一次**（提供 beacon 四件套）。
2. 插件会按 `MARVIS_NATIVE_DIR` → 插件 `native/` → 客户端安装目录（取最高版本）自动找
   `beacon_napi.node` / `qimei.dll` / `beacon_sdk.dll` / `beacon_wrapper.dll`。

## 安装

```bash
magpie plugin add ./magpie-marvis-single
magpie plugin login marvis      # 选「从本机 Marvis 读取登录态」
magpie plugin                   # marvis (腾讯 Marvis（单账号）, 7 models) signed in
```

## 配置项（环境变量）

| 变量 | 作用 |
|---|---|
| `MARVIS_NATIVE_DIR` | 指定 `win32-native` 目录 |
| `MARVIS_QIMEI36` | 指定设备 qimei36（默认从客户端日志抠） |
| `MARVIS_CLIENT_VERSION` | 覆盖写进 MarvisExt 的 clientVersion |
| `MARVIS_MAX_CONCURRENCY` | 并发（默认 1；上游按账号限频，别调大） |

调试用：`MARVIS_OPENID` / `MARVIS_ACCESS_TOKEN` / `MARVIS_GUID` / `MARVIS_REFRESH_TOKEN` 可完全绕过本机客户端。

## 已知边界

- 只支持**单账号**：一台机器一个 `qimei36`，多台同时用同一指纹会被上游一起拒（403/4100404）。
- 上游会校验 `uskey` 是否由设备现算、`scene`/`login-type`/`MarvisExt` 是否匹配；改这些字段前先读
  `src/protocol.mjs` 顶部注释。
- 非官方插件，Marvis 接口随时可能变。

## 额度与图标

- `auth.usage` 读 `POST /v3/marvis_get_wallet`（只读），卡片显示「令牌用量 / 可用 / 共」，按北京时间每天 0 点重置。
  读不到时只显示错误文案，不影响对话。
- 图标是内联的 `data:image/svg+xml;base64,…`：`package.json` 的 `magpie.icon` 与 `src/auth.mjs` 的
  `auth.icon` 同一份（`src/icon.mjs` 从 `assets/icon.svg` 生成，两处内容必须一致）。
- 从**文件夹**安装时，magpie 会在账号行标一个「开发」角标，表示这是本地开发安装；发布到 npm、
  或从 git 地址安装后不再显示。

