#!/usr/bin/env bash
# Выкладка на сервер одной командой с вашего компьютера (Git Bash):
#   pnpm deploy:server root@IP-сервера
# Отправляет последний коммит (незакоммиченные правки не уходят), собирает и перезапускает всё на сервере.
# Миграции базы применяются сами при старте API; данные и резервные копии на сервере не трогаются.
set -euo pipefail

host="${1:-${DOXGENER_SERVER:-}}"
if [ -z "$host" ]; then
  echo "Укажите сервер: pnpm deploy:server root@IP-сервера" >&2
  exit 1
fi

cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo "Внимание: есть незакоммиченные изменения — на сервер уйдёт только последний коммит." >&2
fi

echo "→ Отправляю $(git log -1 --format='%h %s') на $host"
git archive --format=tar.gz HEAD | ssh "$host" '
  set -e
  mkdir -p ~/doxgener && cd ~/doxgener
  tar -xzf -
  if [ ! -f .env ]; then echo "Нет ~/doxgener/.env — создайте его по deploy/env.example (docs/DEPLOY.md, шаг 4)"; exit 1; fi
  mkdir -p deploy/downloads backups
  docker compose -f docker-compose.prod.yml up -d --build --remove-orphans
  docker image prune -f >/dev/null
  docker compose -f docker-compose.prod.yml ps
'
echo "✓ Готово"
