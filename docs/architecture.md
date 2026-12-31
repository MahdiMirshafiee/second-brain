# Architecture

See [PLAN.md](PLAN.md) for the design and [adr/](adr/) for later decisions.

## Vault and editor contracts

[Issue #1](https://github.com/MahdiMirshafiee/second-brain/issues/1) defines the Phase 1 wire format.
The [Rust types](../crates/sb-vault/src/lib.rs) and [desktop types](../apps/desktop/src/services/vault.ts) share [JSON examples](../crates/sb-vault/tests/contracts.json).
The native vault can open, enumerate, read, create and save notes.
Watching and Tauri handlers are separate tasks.

### Commands

The desktop service passes `command` and optional `args` separately to Tauri.
A successful call resolves with the corresponding value in `VaultResults`.
A rejected call carries a `VaultError` with a stable `code` for localization.

| Command | Arguments | Success |
| --- | --- | --- |
| `select_vault` | None | `true` after selecting a local directory, `false` on cancellation with the current vault unchanged |
| `list_notes` | None | All note paths in the active vault |
| `read_note` | `path` | Path, full Markdown including frontmatter, and revision |
| `create_note` | `path`, `markdown` | Initial revision, or reject with `alreadyExists` if occupied |
| `save_note` | `path`, `markdown`, `expectedRevision` | Revision of the saved contents |
| `link_graph` | None | All note paths and explicit wikilinks |

Only the native picker sets the active root.
Other commands reject with `noVault` until selection.
Paths are relative UTF-8 strings with slash separators and a lowercase `.md` suffix.
Reject empty components, dot segments, backslashes, colons, NUL and reserved `.secondbrain` segments.
The native layer uses a directory handle for the selected root and confines traversal to that directory.
Listing skips symbolic links, reserved directories (case-insensitive), names outside the path contract and editor artifacts.
Temporary names include stems starting with `~$`, `.#`, `._` or `.tmp`, and stems ending in `.tmp` or `.temp`.
Results are sorted by relative path, so identical filenames in different folders stay distinct.
`Vault::read_note` returns the complete UTF-8 source and a SHA-256 revision of its exact bytes.
Direct reads reject symbolic links in any path component.
`Note::parts` recognizes an opening `---` on the first line after an optional BOM and a closing `---` or `...` on its own line.
It exposes the original prefix, raw YAML and body without reformatting or assigning IDs.
Concatenating the prefix and body reproduces the original file.
Invalid or unterminated metadata returns `InvalidNote` from `parts` while the source remains available in `Note.markdown`.
`Vault::create_note` stages and syncs a complete file in the existing parent directory.
A hard link publishes it without replacing an occupied path, even if another writer creates that name concurrently.
Creation requires a filesystem with hard-link support and fails safely when unavailable.
Treat revisions as opaque strings scoped to the active vault and note path.
Use the revision from the last read or write when saving and discard cached state on vault switches.

For example, saving an edited note sends this command.

```json
{"command":"save_note","args":{"path":"کار/ایده.md","markdown":"سلام [[Rust]]","expectedRevision":"r1"}}
```

On success the service receives a new token such as `"r2"`.
`Vault::save_note` writes and syncs a sibling temporary file before checking the revision and atomically renaming it over the original.
The final check and rename are serialized across vault handles in one process.
A separate process can still change the destination between the check and rename.
A stale write rejects with `{"code":"revisionConflict"}` and leaves the disk file and editor buffer intact.
Offer recovery before retrying and keep raw OS errors, absolute paths and note contents out of logs.

### Events and links

The `vault-change` event carries a `VaultChange` for the active vault.
Creation, modification and deletion identify one path, while a rename supplies both paths.
For example, `{"kind":"renamed","from":"کار/ایده.md","to":"کار/طرح.md"}` invalidates the old path.
Refresh clean buffers and ask before replacing unsaved edits.

Graph nodes include isolated notes.
Only resolved links contribute directed edges from source to target and backlinks in reverse.
Missing links retain the requested title, and ambiguous links also list candidate paths.
