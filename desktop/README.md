# 恰恰 Mac 客户端

Electron 壳，打开 `https://chat.cas.city`。打包**不会**改动服务器上的安卓 / Windows 安装包。

## 打包

```bash
cd desktop
npm install
# 准备 icons/icon.icns（可用 ../server/public/icons/icon-512.png 生成）
npm run dist
```

产物在 `desktop/dist/`（已 gitignore）。

## 发布到云端（安全方式）

安装包目录：`/opt/cas-chat/android-apk/`（nginx `/download/`）

1. **只上传新文件**，例如：
   - `cas-chat-mac-1.14.0.dmg`
   - `cas-chat-mac-1.14.0-arm64.zip`
2. 如需更新快捷名，可覆盖 `cas-chat-mac-latest.dmg` / `.zip`
3. **禁止** `rsync --delete` 整个 `android-apk/`
4. **禁止**删除或改名现有 `cas-chat*.apk`、`qiaqia-windows-*.exe`

```bash
scp dist/恰恰-1.14.0-arm64.dmg \
  ubuntu@16.106.128.174:/opt/cas-chat/android-apk/cas-chat-mac-1.14.0.dmg
```

密钥：`~/Desktop/LightsailDefaultKey-ap-east-chat.pem`
