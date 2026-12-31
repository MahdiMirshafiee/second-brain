# AGENTS.md

These guidelines apply to all contributors and AI agents working in this repository.
If a request conflicts with these guidelines, explain the conflict and ask for clarification before proceeding.

Respond in the language of the request.
Code, comments, commits, branch names, PRs and docs are in English (except `*.fa.md` and locale files).

## 1. Project

Second Brain: a local-first, bilingual (fa/RTL, en/LTR) notes app with AI retrieval and voice.
Rust core, Tauri v2 + React desktop, Axum server. License: GPL-3.0-or-later.

- `docs/PLAN.md` is the design source of truth. Read the section for your task before coding.
- A change to a design decision needs an ADR in `docs/adr/` and maintainer approval. ADRs override PLAN.
- Build only the current task. Do not start later phases "while you are there".

```
crates/sb-*      domain libraries (shared by desktop, server, future mobile)
apps/desktop     Tauri v2 + React/TypeScript
apps/server      Axum server
```

Dependency direction: `apps/*` -> feature crates -> `sb-core`. `sb-core` depends on no other `sb-*` crate.

## 2. Start of every session

1. `git status` and `git branch --show-current`.
2. `git fetch origin --prune`.
3. Uncommitted changes that you did not make: stop and ask. Never discard or stash them on your own.
4. Read the requested GitHub issue, its acceptance criteria and dependencies.
   If no issue is specified, ask which issue to use or get approval to create one.
5. Check open PRs for overlapping work and flag any conflicts before editing.
6. Assign the issue to the requester unless they specify another assignee.
   Respect existing assignments as described in section 7.
7. Update the local base branch with a fast-forward pull and create a dedicated task branch before editing.
   Resume the existing task branch when continuing the same issue.

## 3. Branching

| Branch | Purpose | Starts from | Merges into | Method |
| --- | --- | --- | --- | --- |
| `main` | released, always stable | | | |
| `develop` | integration, always green | `main` | `main` (release PR) | merge commit |
| `<type>/<issue>-<slug>` | one task | `develop` | `develop` | squash |
| `hotfix/<issue>-<slug>` | urgent fix of a release | `main` | `main`, then `main` -> `develop` | merge commit |

`<type>` is one of `feat fix docs refactor perf test build ci chore`.
Example: `feat/12-vault-watcher`.

```bash
bash scripts/start.sh feat 12 vault-watcher
```

- Nobody pushes directly to `main` or `develop`. Everything goes through a PR.
- Use a dedicated branch for each issue.
  Only the assigned contributor may commit to that branch.
- Keep branches short (aim for under 3 days, under ~400 changed lines, lockfiles excluded). Split bigger work.
- Never reuse a branch after its PR is merged.

## 4. Commits (Conventional Commits)

Format: `<type>(<scope>): <description>`

- types: `feat fix docs style refactor perf test build ci chore revert`
- scopes: `core vault storage-sqlite storage-pg models classifier rag voice sync desktop server i18n deps release repo` (optional for repo-wide `ci`/`chore`)
- description: imperative, lower case, no trailing period, whole line 72 characters or fewer
- body (when the reason is not obvious): explain why, not what
- breaking change: `!` after the scope plus a `BREAKING CHANGE:` footer
- last commit of a task may add `Closes #<issue>`

Good: `feat(vault): watch the vault folder for external edits`
Bad: `update`, `fix bugs`, `WIP`, `feat: various changes`

How to commit:

- Commit on your task branch after each logical step, without waiting to be asked.
- Keep each commit small enough to review as one logical change.
  Split independently testable behaviors into separate commits, even within a single issue.
  Include the relevant tests, documentation and dependency changes with each behavior.
  Keep unrelated refactoring and formatting separate.
- Keep each commit buildable and run focused checks before committing.
  Use the staged diff to assess scope, discounting generated lockfile changes.
  The branch size guideline is not a per-commit limit.
- Stage explicit paths. Never `git add -A` or `git add .` without reading `git status` first.
- Read `git diff --staged` before committing: no secrets, debug prints or unrelated edits.
- Never use `--no-verify`. If a hook fails, fix the cause.

## 5. Issue delivery

A request to implement a specific issue authorizes the full workflow through merge unless the requester sets an earlier stopping point.
Proceed without separate confirmation for commits, pushes to the task branch, PR creation, CI runs or the merge.
Limit this authorization to the requested issue and its PR.

1. Implement the acceptance criteria in focused commits and run the checks in section 10.
2. Sync with the base branch at least daily and before opening the PR.
   Push the task branch to `origin`.
   Never use `git push --force`.
   Use `--force-with-lease` only after an authorized rebase of your own task branch.
   Never force-push or rebase a protected branch or another contributor's branch.
3. Open or update the PR against `develop` using the repository template.
   Use a Conventional Commit title for the squash commit, include `Closes #<issue>` and document verification results.
4. Monitor automatic CI and trigger any additional runs required by section 10.
   Resolve failures within scope, push fixes and verify the latest revision.
   If a blocker requires outside action, report the specific blocker and link the affected PR or check.
5. Verify the PR still targets the intended branch, all required checks and reviews are satisfied, and GitHub allows the merge.
   Never self-approve or bypass branch protections.
   Squash-merge the task PR using the verified head SHA.
   If the head changes, repeat verification before merging.
6. Confirm the merge and issue closure on GitHub, then fast-forward local `develop` from `origin/develop`.
   Report the PR, merge commit and test results.
   Wait for the requester to specify the next issue before starting or assigning more work.

### Releases and hotfixes

Follow the branch targets and merge methods in section 3 for explicitly requested releases and hotfixes.

Release: PR `develop` -> `main` titled `chore(release): vX.Y.Z`, merged with a merge commit, then tag `vX.Y.Z` on `main`.
Bump versions only in the release branch work, never in feature PRs.

## 6. Merge conflicts

1. Review the conflicting changes (`git log -p origin/develop -- <file>`). Preserve the intent of each change.
2. Never resolve a source file with a blanket "ours" or "theirs".
3. Lockfiles are never hand-merged. During a **rebase**, take develop's copy and regenerate:
   - `git checkout --ours Cargo.lock && cargo metadata --format-version 1 > /dev/null`
   - `git checkout --ours package-lock.json && npm install --package-lock-only`
4. If the intent of a conflicting change is unclear, ask its author for clarification before resolving it.
5. Run `npm run check` after resolving.

## 7. Collaboration and shared changes

- Track work exclusively in GitHub Issues and pull requests.
  Keep progress files, status tables and `TODO.md` out of the repository.
- Assign the issue before starting work.
  Do not start work on an issue assigned to another contributor.
- Submit changes to shared traits, types, database schemas, IPC commands and APIs in small, dedicated PRs.
  Merge each contract change before starting work that depends on it.
- Keep edits to shared files and modules minimal and notify the responsible maintainer.
  These include the root `Cargo.toml`, `package.json`, `crates/sb-core`, `.github/`, `AGENTS.md`, `apps/desktop/src-tauri/src/lib.rs` and `apps/server/src/lib.rs`.
- Keep shared lists sorted with one entry per line.
  This applies to workspace dependencies, command and route registrations, and JSON keys.
- Agents may install and add dependencies needed for the current task without prior approval.
  Justify each new dependency in the PR and verify that its license is compatible with GPL-3.0.
  Declare Rust dependency versions in `[workspace.dependencies]`.
- Limit formatting changes and file renames to the scope of the task.

## 8. Documentation

- Do not write values that change on their own: counts, percentages, test totals, version numbers, dates of "last update", file trees, lists of every command or endpoint. The code, CI and GitHub already hold them.
- No progress checklists, work logs or session summaries. The PR description is the log.
- Put a doc next to what it describes: `crates/<name>/README.md`, edited only by work on that crate.
- One decision = one new file: `docs/adr/YYYY-MM-DD-<slug>.md` (date and slug, no sequence numbers, no index file).
- Never edit `CHANGELOG.md` by hand. It is generated from commits at release time.
- Write one sentence per line in Markdown, so a diff touches only the sentence that changed.
- Edit only the lines that are wrong. Never rewrite or re-wrap a whole document.
- Update docs in the same PR as the behavior they describe. If nothing they say became false, leave them alone.
- Shared docs (`README*`, `CONTRIBUTING*`, `docs/PLAN.md`, this file) change in a dedicated `docs/` PR unless your change makes them false.

## 9. Code standards

**Structure**
- One module, one responsibility. Split a file that passes ~300 lines.
- Server is layered: `routes` (HTTP, validation) -> `services` (logic) -> `repositories` (data). No SQL in routes, no HTTP types in services.
- Desktop: components render, hooks hold state, `services/` is the only place that calls `invoke`. Tauri commands are thin and delegate to crates.

**Error handling (mandatory)**
- Libraries: typed errors with `thiserror`. Binaries: `anyhow` at the top level only.
- No `unwrap`, `expect` or `panic!` outside tests and startup.
- Never swallow an error. The UI shows a translated, actionable message.

**Logging (mandatory)**
- Rust: `tracing` with structured fields. No `println!`. Frontend: `src/lib/logger.ts`, not `console`.
- Log failures and external calls. Never log note content, passwords, tokens or keys.

**Input validation (mandatory)**
- Validate at every boundary: HTTP, IPC command, file, env var, third-party response.
- Reject path traversal: every vault path must resolve inside the vault.

**i18n and RTL**
- No hard-coded UI text. Add every key to both `fa` and `en`. One namespace file per feature.
- Use CSS logical properties (`margin-inline-start`), never `left`/`right` for layout.

**Other**
- Secrets live in the OS keyring or `.env` (never committed). Update `.env.example` when adding a variable.
- New source files start with `// SPDX-License-Identifier: GPL-3.0-or-later`.
- Verify library APIs against current docs for the version in the lockfile. Do not invent them.

## 10. Verification

Run when a section or feature is complete (not after every small edit):

1. Write or update real tests (no mocked database or filesystem). Run a smoke test of the new path first.
2. `npm run check` (typecheck, lint, tests, build, fmt, clippy, cargo test).
3. UI change: check it in both `fa` (RTL) and `en` (LTR).

Report honestly: what was run, what passed, what was not tested.
Never weaken, skip or delete a test to get green.

### GitHub Actions

Every PR targeting `develop` or `main` must pass `ci-ok`.
The standard run checks PR policy, runs `npm run check` on Ubuntu and verifies licenses and advisories with `cargo-deny`.
Pushes to the protected branches also run the Ubuntu and dependency checks.

Trigger a manual cross-platform run for release PRs and changes that affect native desktop behavior, filesystem paths, watchers, packaging or platform-specific dependencies.
Use **Actions → ci → Run workflow**, select the open PR's head branch in this repository, enter its number and enable **Also run macOS and Windows checks**.
Leave the option off for an Ubuntu-only diagnostic run.
GitHub excludes manual runs from required checks, so a successful `manual-ci-ok` cannot satisfy `ci-ok`.
If automatic CI fails, fix the cause and rerun the automatic workflow or push the fix to the PR branch.
For a cross-platform run with the GitHub CLI, substitute the branch name and PR number below.

```bash
gh workflow run ci.yml --ref "$HEAD_BRANCH" -f pr="$PR_NUMBER" -f cross_platform=true
```

Manual runs validate the PR and test its merge commit.
Wait for every selected platform to pass on the current revision and link the run in the PR before merging.
If a required platform fails, fix the failure and rerun the same selection.

## 11. Actions requiring prior approval

- changing architecture, a public contract or a DB schema
- deleting files or data, rewriting history, changing CI, hooks or repository settings

## 12. Agent tools

### Ponytail

Use [Ponytail](https://github.com/DietrichGebert/ponytail) for coding tasks.
Load the installed skill before editing and use full mode unless the requester selects another mode or disables it.
Prefer the smallest complete change, verify the affected behavior and report any remaining risks.

### Codebase Memory

Use `codebase-memory-mcp` as the primary tool for code discovery.
At session start and after context resets, confirm the repository and index generation with `list_projects` or `index_status`.
Index the repository if needed.

- Start with `search_graph`, trace relevant callers and callees with `trace_path`, and inspect source with `get_code_snippet`.
- Use `query_graph` for multi-hop relationships and `get_architecture` for an overview.
- Use Verify by default. Label quick Scout findings provisional and use Auditor for exhaustive reviews.
- Check all evidence paths with `check_index_coverage` and include bounded scopes before making negative or exhaustive claims.
  Check relevant result pages and inspect missing, partial or stale ranges directly.
- Use direct file reads or text search for literals, configuration, non-code files and gaps in graph results.
  Disclose coverage limitations that affect conclusions.

### GitHub MCP (optional)

When available, use the [GitHub MCP server](https://github.com/mcp/github/github-mcp-server) to inspect issues, pull requests, reviews and CI results.
Use the GitHub CLI as a fallback.
Follow the same approval rules for both tools.
Keep credentials outside the repository and grant only the permissions required for the task.
See the [Codex setup guide](https://github.com/github/github-mcp-server/blob/main/docs/installation-guides/install-codex.md).
