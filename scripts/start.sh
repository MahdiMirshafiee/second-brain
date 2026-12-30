#!/usr/bin/env bash
# Usage: start.sh <type> <issue-number> <slug>
set -euo pipefail
[ $# -eq 3 ] || { echo "usage: start.sh <type> <issue> <slug>" >&2; exit 1; }
[[ "$1/$2-$3" =~ ^(feat|fix|docs|refactor|perf|test|build|ci|chore)/[0-9]+-[a-z0-9-]+$ ]] \
  || { echo "✖ invalid branch name: $1/$2-$3" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "✖ working tree is not clean" >&2; exit 1; }
git fetch origin --prune
git switch --no-track -c "$1/$2-$3" origin/develop
git push -u origin HEAD
