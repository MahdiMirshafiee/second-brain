#!/usr/bin/env bash
# CI only. Env: HEAD_REF, BASE_REF, HEAD_SHA, PR_TITLE
set -euo pipefail
fail() { echo "✖ $1" >&2; exit 1; }
check() { bash "$(dirname "$0")/check-commit-msg.sh" "$1"; }

check "$PR_TITLE"
if [ "$BASE_REF" = main ]; then
  [[ "$HEAD_REF" =~ ^(develop|hotfix/.+)$ ]] || fail "only develop or hotfix/* may target main"
  exit 0
fi
[[ "$HEAD_REF" = main || "$HEAD_REF" = dependabot/* ]] && exit 0
[[ "$HEAD_REF" =~ ^(feat|fix|docs|refactor|perf|test|build|ci|chore)/[0-9]+-[a-z0-9-]+$ ]] \
  || fail "branch must look like feat/12-short-name, got: $HEAD_REF"
while IFS= read -r subject; do check "$subject"; done \
  < <(git log --no-merges --format=%s "origin/$BASE_REF..$HEAD_SHA")
