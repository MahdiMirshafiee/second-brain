# Second Brain

[فارسی](README.fa.md)

Second Brain is a local-first notes app in early development.
The current desktop shell supports Persian and English, switches writing direction at runtime and displays the version from the Rust core.
Note editing, AI retrieval and voice features are planned.

## Run locally

Install the [development prerequisites](CONTRIBUTING.md#setup), then run the following from the repository root.

```bash
bash scripts/setup.sh
npm run desktop
```

Run `npm run server` in a separate terminal to start the Axum server.
Check [its health endpoint](http://127.0.0.1:8787/health) for `{"status":"ok"}`.
The desktop shell and health endpoint work without Docker.

Run `npm run check` before submitting changes.
See the [contribution guide](CONTRIBUTING.md), [design plan](docs/PLAN.md) and [license](LICENSE).
