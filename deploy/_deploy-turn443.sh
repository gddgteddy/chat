#!/usr/bin/env bash
set -euo pipefail
APP=/opt/cas-chat
TAR=/tmp/cas-chat-release.tar.gz

sed -i 's/\r$//' /tmp/enable-turn-443.sh
sudo bash /tmp/enable-turn-443.sh

tar -xzf "$TAR" -C "$APP"
cd "$APP/server"
npm install --omit=dev
sudo cp "$APP/deploy/cas-chat.service" /etc/systemd/system/cas-chat.service
sudo systemctl daemon-reload
sudo systemctl restart cas-chat
sleep 2
systemctl is-active cas-chat
systemctl is-active coturn
systemctl is-active nginx
curl -sk https://chat.cas.city/api/health
echo
grep -n "turns:\${host}:443\|turns:.*443\|iceTransportPolicy" "$APP/server/index.js" | head -20
grep -oE 'assets/main-[^"]+\.js' "$APP/server/public/index.html" | head -2
echo DEPLOY_TURN443_OK
