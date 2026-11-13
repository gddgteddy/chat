#!/usr/bin/env bash
set -euo pipefail
APP=/opt/cas-chat
TAR=/tmp/cas-chat-release.tar.gz

python3 /tmp/fix-xulianhua1-groups.py

tar -xzf "$TAR" -C "$APP"
cd "$APP/server"
npm install --omit=dev
sudo systemctl restart cas-chat
sleep 2
systemctl is-active cas-chat
curl -sk https://chat.cas.city/api/health
echo
MAIN=$(grep -oE 'assets/main-[^"]+\.js' "$APP/server/public/index.html" | head -1)
echo "MAIN=$MAIN"
# verify crypto fix landed in bundle (peerPublicKey session bind)
grep -o 'peerPublicKey' "$APP/server/public/assets/"*.js 2>/dev/null | head -5 || true
python3 - <<'PY'
import json
from pathlib import Path
users=json.loads(Path('/opt/cas-chat/data/users.json').read_text(encoding='utf-8'))
groups=json.loads(Path('/opt/cas-chat/data/groups.json').read_text(encoding='utf-8'))
uid=users['徐莲华1']['id']
print('displayName', users['徐莲华1'].get('displayName'))
for g in groups:
    role=None
    if g.get('leaderId')==uid: role='leader'
    elif uid in (g.get('deputyIds') or []): role='deputy'
    elif uid in (g.get('memberIds') or []): role='member'
    if role: print('group', g.get('name'), role)
PY
echo DEPLOY_MSG_OK
