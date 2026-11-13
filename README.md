# 恰恰 / chat.cas.city

云端站点：[https://chat.cas.city](https://chat.cas.city)

本仓库只保存**程序源码与部署脚本**，不含密钥、用户数据、安装包。

## 目录

| 路径 | 说明 |
|------|------|
| `server/` | Node 服务端 + 前端静态资源 `public/` |
| `deploy/` | nginx / systemd / TURN 等部署脚本 |
| `desktop/` | Mac Electron 客户端打包源（不改动线上安卓/Windows） |
| `.env.example` | 环境变量模板（真实 `.env` 只留在服务器） |

## 服务器上不入库的内容（勿删）

线上目录 `/opt/cas-chat/android-apk/` 通过 nginx `/download/` 提供安装包，**现网安卓 / Windows / 旧 Mac 包都在这里**：

- `cas-chat*.apk`、`cas-chat.apk`
- `qiaqia-windows-*.exe`
- 已有 `cas-chat-mac-*.dmg` / `.zip`

发布新 Mac 包时：**只新增版本化文件**（或更新 `cas-chat-mac-latest.*`），不要用 `--delete` 同步覆盖整个 `android-apk/`，以免影响安卓与 Windows 下载。

## 本地开发（服务端）

```bash
cp .env.example server/.env   # 按需填写
cd server && npm install && npm run dev
```

## Mac 安装版

见 [`desktop/README.md`](desktop/README.md)。打包产物上传示例：

```bash
scp dist/*.dmg ubuntu@16.106.128.174:/opt/cas-chat/android-apk/cas-chat-mac-1.x.y.dmg
# 可选：再复制一份 latest，仍不要删除其它 apk/exe
```
