# Lightsail 防火墙

公网 HTTPS 已启用（`https://chat.cas.city`）。

语音中继覆盖：**国内主要城市** ↔ **海外**。客户端强制 TURN relay（TCP `3478` 优先）。

实例 Networking 至少需要：

| Application | Protocol | Port | 用途 |
|---|---|---|---|
| SSH | TCP | 22 | 管理 |
| HTTP | TCP | 80 | ACME / 跳转 HTTPS |
| HTTPS / WSS | TCP | 443 | 网页 / API / **聊天实时连接**（勿再把 TURN 接到 443） |
| TURN | TCP | 3478 | WebRTC 语音中继（主） |
| TURN | UDP | 3478 | WebRTC 中继 |
| TURNS | TCP | 5349 | TLS 中继备用 |
| TURN relay | UDP | 49160–49300 | 媒体中继端口 |

证书：Let’s Encrypt（`certbot`）。TURNS 证书由 `renewal-hooks/deploy/coturn-certs.sh` 同步到 coturn。  
`443` 仅走 nginx HTTPS/WSS（`fix-turn443-alpn.sh`：ALPN 默认 → `:4443`）。
