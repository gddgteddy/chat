#!/usr/bin/env bash
set -euo pipefail

# Enforce public HTTPS for chat.cas.city (cert already issued)
cat >/etc/nginx/sites-available/chat.cas.city <<'NGX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name chat.cas.city _;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://chat.cas.city$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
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

ln -sfn /etc/nginx/sites-available/chat.cas.city /etc/nginx/sites-enabled/chat.cas.city
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

# Ensure certbot renew keeps working
systemctl enable certbot.timer >/dev/null 2>&1 || true

curl -sS https://127.0.0.1/api/health -k
echo
curl -sI http://127.0.0.1/api/health | head -8
echo HTTPS_ENFORCED
