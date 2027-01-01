// SPDX-License-Identifier: GPL-3.0-or-later
import { type RefObject, useEffect, useEffectEvent, useState } from "react";

import { createNote, isNotePath, listNotes, readNote, selectVault, type NotePath, type VaultChange } from "../services/vault";
import { watchVault } from "../services/watch";
import { useNoteSession } from "./useNoteSession";

export function useExplorer(active: boolean, dialog: RefObject<HTMLDialogElement | null>) {
  const [paths, setPaths] = useState<NotePath[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const session = useNoteSession(active, busy, dialog);
  const [error, setError] = useState<string>();

  const [pending, setPending] = useState<VaultChange[]>([]);
  useEffect(() => watchVault(
    (event) => setPending((queue) => [...queue, event]),
    () => setError("watchFailed"),
  ), []);

  const apply = useEffectEvent(session.reconcile);
  const selected = session.note?.path;
  const saving = session.saving;
  useEffect(() => {
    if (!pending.length || busy || saving) return;
    let cancelled = false;
    async function refresh() {
      const paths = await listNotes();
      if (cancelled) return;
      setPaths(paths);
      if (!selected) return;
      let target = selected;
      for (const change of pending) {
        if (change.kind === "renamed" && change.from === target) target = change.to;
      }
      const next = paths.includes(target) ? await readNote(target) : null;
      if (!cancelled) apply(next);
    }
    void refresh().catch(() => {
      if (!cancelled) setError("watchFailed");
    }).finally(() => {
      if (!cancelled) setPending((queue) => queue.slice(pending.length));
    });
    return () => { cancelled = true; };
  }, [pending, busy, saving, selected]);

  async function run(action: () => Promise<void>, copy = false) {
    if (busy || saving || (!copy && !(await session.canLeave()))) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      const code = failure && typeof failure === "object" && "code" in failure ? failure.code : "io";
      setError(typeof code === "string" ? code : "io");
    } finally {
      setBusy(false);
    }
  }

  function open() {
    return run(async () => {
      if (!(await selectVault())) return;
      // Selection has changed in Rust even if listing the new vault fails.
      setPending([]);
      session.load();
      setName("");
      setPaths(null);
      setPaths(await listNotes());
    });
  }

  function create(copy = false) {
    return run(async () => {
      const input = name.trim();
      const path = input.endsWith(".md") ? input : input + ".md";
      if (!isNotePath(path) || [".", ".."].includes(input.split("/").at(-1) ?? "")) {
        setError("invalidPath");
        return;
      }
      const markdown = copy ? session.text : "";
      const revision = await createNote({ path, markdown });
      setPaths((old) => [...new Set([...(old ?? []), path])].sort());
      session.load({ path, revision, markdown });
      setName("");
    }, copy);
  }

  function select(path: NotePath) {
    return run(async () => session.load(await readNote(path)));
  }

  // Match the vault's title and explicit-path rules even for unsaved references.
  function follow(title: string) {
    const explicit = title.includes("/") || title.endsWith(".md");
    const file = title.endsWith(".md") ? title : title + ".md";
    const matches = paths?.filter((path) => (explicit ? path : path.split("/").at(-1)) === file);
    if (!matches?.[0]) return setError("linkMissing");
    if (matches.length > 1) return setError("linkAmbiguous");
    if (matches[0] === selected) return setError(undefined);
    return select(matches[0]);
  }

  return { follow, paths, selected: session.note?.path, select, name, setName, busy, error, open, create, session };
}
