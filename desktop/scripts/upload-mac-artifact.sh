#!/usr/bin/env bash
# Upload NEW Mac installers only. Never deletes android/windows packages.
set -euo pipefail
KEY="${CAS_CHAT_SSH_KEY:-$HOME/Desktop/LightsailDefaultKey-ap-east-chat.pem}"
HOST="${CAS_CHAT_HOST:-ubuntu@16.106.128.174}"
REMOTE_DIR=/opt/cas-chat/android-apk
if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <dmg-or-zip> [remote-filename]"
  exit 1
fi
LOCAL_FILE=$1
REMOTE_NAME=${2:-$(basename "$LOCAL_FILE")}
case "$REMOTE_NAME" in
  *.apk|qiaqia-windows*|*.exe)
    echo "Refusing to overwrite Android/Windows artifact names: $REMOTE_NAME" >&2
    exit 2
    ;;
esac
chmod 600 "$KEY"
scp -i "$KEY" -o BatchMode=yes "$LOCAL_FILE" "$HOST:$REMOTE_DIR/$REMOTE_NAME"
ssh -i "$KEY" -o BatchMode=yes "$HOST" "ls -lh '$REMOTE_DIR/$REMOTE_NAME'; ls '$REMOTE_DIR' | rg -i 'apk|windows|exe' | head"
echo "Uploaded $REMOTE_NAME (existing apk/exe untouched)."
