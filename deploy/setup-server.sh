#!/usr/bin/env bash
set -euo pipefail

# Provision tiny Lightsail host for We Chat
export DEBIAN_FRONTEND=noninteractive

if ! swapon --show | grep -q .; then
  fallocate -l 1G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=1024
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get install -y nginx certbot python3-certbot-nginx curl ca-certificates gnupg

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

mkdir -p /opt/cas-chat /var/www/certbot
chown -R ubuntu:ubuntu /opt/cas-chat

echo "Server base ready. Node $(node -v)"
