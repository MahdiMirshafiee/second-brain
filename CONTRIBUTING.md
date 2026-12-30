# Contributing

The full workflow (branches, commits, PRs, docs, code standards) is in [AGENTS.md](AGENTS.md).
It applies to people and agents alike.

## Setup

- Node 22.12+, Rust (see `rust-toolchain.toml`), and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.
- Windows: run the `scripts/*.sh` files from Git Bash.
- `bash scripts/setup.sh`
- Optional local services: replace the example credentials in `.env` before running `docker compose up -d`.

## Commands

- `npm run desktop` starts the app.
- `npm run server` starts the server.
- `npm run check` runs the web and Rust checks locally. CI also checks licenses, advisories and PR policy.

## Agent tools

See [AGENTS.md](AGENTS.md#12-agent-tools) for Ponytail, Codebase Memory and optional GitHub MCP setup.
