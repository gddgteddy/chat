#!/usr/bin/env bash
set -euo pipefail
APP=/opt/cas-chat
TAR=/tmp/cas-chat-release.tar.gz
mkdir -p "$APP"
tar -xzf "$TAR" -C "$APP"
cd "$APP/server"
npm install --omit=dev
if [[ ! -f "$APP/.env" ]]; then
  SECRET=$(openssl rand -hex 32)
  cat > "$APP/.env" <<EOF
JWT_SECRET=$SECRET
PORT=8787
CAS_CHAT_WEB=$APP/server/public
CAS_CHAT_DATA=$APP/data
EOF
fi
mkdir -p "$APP/data" "$APP/android-apk"
chown -R ubuntu:ubuntu "$APP"
cp "$APP/deploy/cas-chat.service" /etc/systemd/system/cas-chat.service
systemctl daemon-reload
systemctl enable cas-chat
systemctl restart cas-chat
if [[ ! -f /etc/letsencrypt/live/chat.cas.city/fullchain.pem ]]; then
  cat >/etc/nginx/sites-available/chat.cas.city <<'NGX'
server {
    listen 80;
    server_name chat.cas.city;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGX
  ln -sfn /etc/nginx/sites-available/chat.cas.city /etc/nginx/sites-enabled/chat.cas.city
  rm -f /etc/nginx/sites-enabled/default
  nginx -t && systemctl reload nginx
  certbot --nginx -d chat.cas.city --non-interactive --agree-tos -m gddgteddy@gmail.com --redirect || true
fi
if [[ -f /etc/letsencrypt/live/chat.cas.city/fullchain.pem ]]; then
  cat >/etc/nginx/sites-available/chat.cas.city <<'NGX'
server {
    listen 80;
    server_name chat.cas.city;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://$host$request_uri; }
}
server {
    listen 443 ssl http2;
    server_name chat.cas.city;
    ssl_certificate     /etc/letsencrypt/live/chat.cas.city/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/chat.cas.city/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 40m;
    location /download/ {
        alias /opt/cas-chat/android-apk/;
        types { application/vnd.android.package-archive apk; }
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
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
    }
}
NGX
  nginx -t && systemctl reload nginx
fi
systemctl --no-pager --full status cas-chat || true
curl -sS http://127.0.0.1:8787/api/health || true
echo
echo INSTALL_OK
