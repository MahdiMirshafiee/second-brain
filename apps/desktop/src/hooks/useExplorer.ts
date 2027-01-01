// SPDX-License-Identifier: GPL-3.0-or-later
import { type RefObject, useState } from "react";

import { createNote, isNotePath, listNotes, readNote, selectVault, type NotePath } from "../services/vault";
import { useNoteSession } from "./useNoteSession";

export function useExplorer(active: boolean, dialog: RefObject<HTMLDialogElement | null>) {
  const [paths, setPaths] = useState<NotePath[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const session = useNoteSession(active, busy, dialog);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<void>) {
    if (busy || !(await session.canLeave())) return;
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
      session.load();
      setName("");
      setPaths(null);
      setPaths(await listNotes());
    });
  }

  function create() {
    return run(async () => {
      const input = name.trim();
      const path = input.endsWith(".md") ? input : input + ".md";
      if (!isNotePath(path) || [".", ".."].includes(input.split("/").at(-1) ?? "")) {
        setError("invalidPath");
        return;
      }
      const revision = await createNote({ path, markdown: "" });
      setPaths((old) => [...new Set([...(old ?? []), path])].sort());
      session.load({ path, revision, markdown: "" });
      setName("");
    });
  }

  function select(path: NotePath) {
    return run(async () => session.load(await readNote(path)));
  }

  return { paths, selected: session.note?.path, select, name, setName, busy, error, open, create, session };
}
