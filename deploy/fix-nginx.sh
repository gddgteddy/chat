#!/usr/bin/env bash
set -euo pipefail
cat >/etc/nginx/sites-available/chat.cas.city <<'NGX'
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

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name chat.cas.city;
    ssl_certificate     /etc/letsencrypt/live/chat.cas.city/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/chat.cas.city/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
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
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
    }
}
NGX
rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/chat.cas.city /etc/nginx/sites-enabled/chat.cas.city
# remove certbot-generated redirect snippets if any
rm -f /etc/nginx/sites-enabled/chat.cas.city.conf
nginx -t
systemctl reload nginx
curl -sS http://127.0.0.1/api/health
echo
curl -sI http://127.0.0.1/download/cas-chat-1.4.apk | head -20
echo NGINX_FIXED
