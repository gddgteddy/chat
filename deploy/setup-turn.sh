#!/usr/bin/env bash
# Install/configure coturn for We Chat WebRTC (China ↔ overseas, symmetric NAT).
set -euo pipefail
APP=/opt/cas-chat
ENVF="$APP/.env"
PUBLIC_IP="${TURN_PUBLIC_IP:-$(curl -4 -s --max-time 5 ifconfig.me || true)}"
if [[ -z "${PUBLIC_IP}" ]]; then
  echo "TURN_PUBLIC_IP required (could not auto-detect)"
  exit 1
fi
LOCAL_IP=$(hostname -I | awk '{print $1}')

sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y coturn

sudo sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn || true
grep -q '^TURNSERVER_ENABLED=' /etc/default/coturn || echo 'TURNSERVER_ENABLED=1' | sudo tee -a /etc/default/coturn

TURN_USER="${TURN_USER:-caschat}"
if [[ -f "$ENVF" ]] && grep -q '^TURN_PASS=' "$ENVF"; then
  TURN_PASS=$(grep '^TURN_PASS=' "$ENVF" | head -1 | cut -d= -f2-)
else
  TURN_PASS=$(openssl rand -hex 16)
fi

CERT_DIR=/etc/letsencrypt/live/chat.cas.city
TURN_CERT_DIR=/etc/coturn/certs
sudo mkdir -p "$TURN_CERT_DIR"
if [[ -f "$CERT_DIR/fullchain.pem" && -f "$CERT_DIR/privkey.pem" ]]; then
  # coturn runs as turnserver and cannot read /etc/letsencrypt/archive by default
  sudo cp -L "$CERT_DIR/fullchain.pem" "$TURN_CERT_DIR/fullchain.pem"
  sudo cp -L "$CERT_DIR/privkey.pem" "$TURN_CERT_DIR/privkey.pem"
  sudo chown turnserver:turnserver "$TURN_CERT_DIR/fullchain.pem" "$TURN_CERT_DIR/privkey.pem"
  sudo chmod 640 "$TURN_CERT_DIR/fullchain.pem" "$TURN_CERT_DIR/privkey.pem"
  TLS_BLOCK=$(cat <<EOF
tls-listening-port=5349
cert=${TURN_CERT_DIR}/fullchain.pem
pkey=${TURN_CERT_DIR}/privkey.pem
EOF
)
else
  echo "WARN: no Let's Encrypt cert for chat.cas.city — skipping TURNS:5349"
  TLS_BLOCK=""
fi

sudo tee /etc/turnserver.conf >/dev/null <<EOF
listening-port=3478
fingerprint
lt-cred-mech
user=${TURN_USER}:${TURN_PASS}
realm=chat.cas.city
server-name=chat.cas.city
external-ip=${PUBLIC_IP}/${LOCAL_IP}
# Wider relay window for concurrent CN↔overseas TCP/UDP allocations
min-port=49160
max-port=49300
no-multicast-peers
no-cli
no-tlsv1
no-tlsv1_1
# Chrome refreshes permissions on its own 4-minute timer. Keep the real
# media permission for an hour so a refresh of some other candidate cannot
# reap the live path at 5 minutes.
permission-lifetime=3600
channel-lifetime=3600
stale-nonce=3600
verbose
${TLS_BLOCK}
EOF

sudo mkdir -p "$APP"
touch "$ENVF"
sudo sed -i '/^TURN_/d' "$ENVF"
sudo tee -a "$ENVF" >/dev/null <<EOF
TURN_HOST=chat.cas.city
TURN_USER=${TURN_USER}
TURN_PASS=${TURN_PASS}
TURN_PUBLIC_IP=${PUBLIC_IP}
EOF
sudo chown ubuntu:ubuntu "$ENVF"

# Renew hook so TURNS keeps working after certbot renew
sudo tee /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh >/dev/null <<'HOOK'
#!/usr/bin/env bash
set -euo pipefail
CERT_DIR=/etc/letsencrypt/live/chat.cas.city
TURN_CERT_DIR=/etc/coturn/certs
mkdir -p "$TURN_CERT_DIR"
cp -L "$CERT_DIR/fullchain.pem" "$TURN_CERT_DIR/fullchain.pem"
cp -L "$CERT_DIR/privkey.pem" "$TURN_CERT_DIR/privkey.pem"
chown turnserver:turnserver "$TURN_CERT_DIR/fullchain.pem" "$TURN_CERT_DIR/privkey.pem"
chmod 640 "$TURN_CERT_DIR/fullchain.pem" "$TURN_CERT_DIR/privkey.pem"
systemctl restart coturn || true
HOOK
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh

# Default UDP conntrack (30s / 120s) drops a quiet relay binding before ICE gives up.
sudo tee /etc/sysctl.d/99-cas-chat-udp.conf >/dev/null <<'SYSCTL'
net.netfilter.nf_conntrack_udp_timeout = 60
net.netfilter.nf_conntrack_udp_timeout_stream = 600
SYSCTL
sudo sysctl --system >/dev/null || sudo sysctl -p /etc/sysctl.d/99-cas-chat-udp.conf

sudo systemctl enable coturn
sudo systemctl restart coturn
sleep 1
sudo systemctl --no-pager --full status coturn | head -25
echo "TURN_OK host=chat.cas.city user=${TURN_USER} ip=${PUBLIC_IP} local=${LOCAL_IP}"
echo "Open Lightsail firewall: TCP+UDP 3478, TCP 5349, UDP 49160-49300"
