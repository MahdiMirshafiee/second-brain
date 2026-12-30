#!/usr/bin/env bash
# Usage: check-commit-msg.sh "<subject line>". Used by the git hook and CI.
subject="$1"
types="feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert"
scopes="core|vault|storage-sqlite|storage-pg|models|classifier|rag|voice|sync|desktop|server|i18n|deps|release|repo"
case "$subject" in "Merge "*|"fixup! "*|"squash! "*|"build(deps"*) exit 0 ;; esac
if ! printf '%s' "$subject" | grep -Eq "^($types)(\(($scopes)\))?!?: [^ ].*[^. ]$" || [ "${#subject}" -gt 72 ]; then
  echo "✖ invalid commit subject: $subject" >&2
  echo "  expected <type>(<scope>): <description>, max 72 chars, no trailing period" >&2
  exit 1
fi
