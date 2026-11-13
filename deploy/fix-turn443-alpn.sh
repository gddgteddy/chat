#!/usr/bin/env bash
# Critical: default 443 upstream must be HTTPS/WSS (web), not coturn.
# Android WebView WSS often negotiates empty ALPN; the old default鈫扵URN
# made login work (HTTP/2) while chat stayed "offline" / 杩炴帴鏈氨缁?
set -euo pipefail

sudo python3 - <<'PY'
from pathlib import Path
path = Path('/etc/nginx/nginx.conf')
text = path.read_text()
marker_begin = '# BEGIN cas-chat turn443 stream'
marker_end = '# END cas-chat turn443 stream'
block = f'''
{marker_begin}
stream {{
    # Prefer web for anything that looks like HTTP(S)/WS.
    # Empty/unknown ALPN also goes to web so WSS works on CN Android WebViews.
    # TURN on 443 is disabled here; clients use turn:3478 (TCP) / turns:5349.
    map $ssl_preread_alpn_protocols $cas_chat_443_upstream {{
        ~*\\bh2\\b          web4443;
        ~*\\bhttp/1\\.1\\b  web4443;
        default            web4443;
    }}
    upstream web4443 {{
        server 127.0.0.1:4443;
    }}
    upstream turn5349 {{
        server 127.0.0.1:5349;
    }}
    server {{
        listen 443;
        listen [::]:443;
        ssl_preread on;
        proxy_pass $cas_chat_443_upstream;
        proxy_connect_timeout 10s;
        proxy_timeout 3600s;
    }}
}}
{marker_end}
'''
if marker_begin not in text:
    raise SystemExit('turn443 stream block missing 鈥?run enable-turn-443.sh first')
pre, rest = text.split(marker_begin, 1)
_, post = rest.split(marker_end, 1)
path.write_text(pre.rstrip() + '\n' + block + post.lstrip('\n'))
print('alpn map default -> web4443')
PY

sudo nginx -t
sudo systemctl reload nginx
curl -sk https://chat.cas.city/api/health
echo
# Quick WSS upgrade probe via HTTPS (same port)
curl -sk -o /dev/null -w 'https=%{http_code}\n' https://chat.cas.city/
echo TURN443_ALPN_FIXED
