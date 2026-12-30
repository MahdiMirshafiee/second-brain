#!/usr/bin/env bash
# Run once after cloning.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
git config core.hooksPath .githooks
git config rerere.enabled true
git config pull.rebase true
git config fetch.prune true
npm ci
cargo fetch
[ -f .env ] || cp .env.example .env
echo "✔ ready. Run: npm run check, then: npm run desktop"
