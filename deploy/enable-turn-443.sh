#!/usr/bin/env bash
# Multiplex HTTPS + TURNS on public TCP 443 (ALPN preread).
# Browsers/WebViews send h2/http/1.1 → local nginx HTTPS :4443.
# TURN TLS clients (no HTTP ALPN) → coturn :5349.
# Covers CN carrier / hotel Wi‑Fi / overseas paths that only allow 443.
set -euo pipefail

sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y libnginx-mod-stream

if [[ ! -e /etc/nginx/modules-enabled/50-mod-stream.conf ]]; then
  if [[ -f /usr/share/nginx/modules-available/mod-stream.conf ]]; then
    sudo ln -sfn /usr/share/nginx/modules-available/mod-stream.conf /etc/nginx/modules-enabled/50-mod-stream.conf
  else
    echo 'load_module modules/ngx_stream_module.so;' | sudo tee /etc/nginx/modules-enabled/50-mod-stream.conf >/dev/null
  fi
fi

sudo tee /etc/nginx/sites-available/chat.cas.city >/dev/null <<'NGX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name chat.cas.city _;
    client_max_body_size 40m;

    location /.well-known/acme-challenge/ { root /var/www/certbot; }

    location /download/ {
        alias /opt/cas-chat/android-apk/;
        types { application/vnd.android.package-archive apk; }
        default_type application/vnd.android.package-archive;
        add_header Content-Disposition 'attachment';
    }

    location / {
        return 301 https://chat.cas.city$request_uri;
    }
}

# Loopback only — public :443 is owned by stream ssl_preread
# nginx 1.24: http2 flag on listen (not "http2 on;")
server {
    listen 127.0.0.1:4443 ssl http2;
    listen [::1]:4443 ssl http2;
    server_name chat.cas.city;

    ssl_certificate     /etc/letsencrypt/live/chat.cas.city/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/chat.cas.city/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    client_max_body_size 40m;

    location /download/ {
        alias /opt/cas-chat/android-apk/;
        types { application/vnd.android.package-archive apk; }
        default_type application/vnd.android.package-archive;
        add_header Content-Disposition 'attachment';
    }

    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 3600s;
    }
}
NGX

sudo python3 - <<'PY'
from pathlib import Path
path = Path('/etc/nginx/nginx.conf')
text = path.read_text()
marker_begin = '# BEGIN cas-chat turn443 stream'
marker_end = '# END cas-chat turn443 stream'
block = f'''
{marker_begin}
stream {{
    # Default MUST be web: Android WebView WSS often has empty ALPN.
    # Routing those to coturn breaks chat (login OK via h2, WS offline).
    # Voice TURN uses :3478 TCP / :5349 TLS directly.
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
if marker_begin in text:
    pre, rest = text.split(marker_begin, 1)
    _, post = rest.split(marker_end, 1)
    text = pre.rstrip() + '\n' + block + post.lstrip('\n')
else:
    text = text.rstrip() + '\n' + block + '\n'
path.write_text(text)
print('nginx.conf stream block updated')
PY

sudo ln -sfn /etc/nginx/sites-available/chat.cas.city /etc/nginx/sites-enabled/chat.cas.city
sudo rm -f /etc/nginx/sites-enabled/default /etc/nginx/sites-enabled/chat.cas.city.conf

sudo nginx -t
sudo systemctl reload nginx

echo '=== health via loopback 4443 ==='
curl -sk --resolve chat.cas.city:4443:127.0.0.1 https://chat.cas.city:4443/api/health
echo
echo '=== health via public 443 (ALPN→web) ==='
curl -sk https://chat.cas.city/api/health
echo
sudo ss -tlnp | grep -E ':443|:4443|:5349' | head -25
echo TURN443_OK
