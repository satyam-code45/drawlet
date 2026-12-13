#!/usr/bin/env bash
# Render build for drawlet-server. The dashboard build command is just `bash scripts/render-build.sh`,
# so build changes live here in git instead of in Render settings.
set -euo pipefail
pnpm() { npx -y pnpm@12.29.0 "$@"; }  # the Node image's global pnpm is read-only
pnpm install --prod=false
# Render's build cache restores node_modules, which skips postinstall, so generate explicitly
pnpm --filter=@repo/db exec prisma generate
pnpm --filter=@drawlet/server build
