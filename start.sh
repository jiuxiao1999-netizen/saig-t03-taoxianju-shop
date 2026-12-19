#!/bin/sh
set -eu
cd "$(dirname "$0")"
bun=$HOME/.local/opt/hackathon-tools/bin/bun
if [ ! -x "$bun" ]; then
  bun=$(command -v bun) || { echo "请安装 Bun" >&2; exit 1; }
fi
export DB_PATH="${DB_PATH:-data/taoxianju.db}"
mkdir -p "$(dirname "$DB_PATH")"
exec "$bun" backend/server.ts
