#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get install -y docker.io docker-compose-v2 make curl git

systemctl enable docker
systemctl start docker

usermod -aG docker vagrant || true

cd /vagrant
if [ ! -f .env ]; then
  cp .env.example .env
fi

make up
