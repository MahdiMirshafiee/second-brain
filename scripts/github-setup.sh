#!/usr/bin/env bash
# Run once by the owner: github-setup.sh <owner/repo> [public|private] [collaborator]
# Needs `gh auth login`. Rulesets on private repos need a paid GitHub plan.
set -euo pipefail
REPO="${1:?owner/repo}"; VISIBILITY="${2:-public}"; COLLAB="${3:-}"

gh repo create "$REPO" "--$VISIBILITY" --source=. --remote=origin
ALLOW_PROTECTED_PUSH=1 git push -u origin main develop
gh repo edit "$REPO" --default-branch develop --enable-squash-merge --enable-merge-commit \
  --enable-rebase-merge=false --delete-branch-on-merge
gh api -X PATCH "repos/$REPO" -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY >/dev/null

protect() { # branch, allowed merge methods (JSON array)
  gh api -X POST "repos/$REPO/rulesets" --input - >/dev/null <<JSON || echo "⚠ could not protect $1; set it in Settings > Rules"
{ "name": "protect-$1", "target": "branch", "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/heads/$1"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request", "parameters": {
      "required_approving_review_count": 1, "dismiss_stale_reviews_on_push": true,
      "require_code_owner_review": false, "require_last_push_approval": false,
      "required_review_thread_resolution": true, "allowed_merge_methods": $2 } },
    { "type": "required_status_checks", "parameters": {
      "strict_required_status_checks_policy": false,
      "required_status_checks": [ { "context": "ci-ok" } ] } }
  ] }
JSON
}
protect main '["merge"]'
protect develop '["squash","merge"]'

[ -z "$COLLAB" ] || gh api -X PUT "repos/$REPO/collaborators/$COLLAB" -f permission=push >/dev/null
echo "✔ https://github.com/$REPO"
