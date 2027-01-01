// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from "react";

import { createNote, isNotePath, listNotes, selectVault, type NotePath } from "../services/vault";

export function useExplorer() {
  const [paths, setPaths] = useState<NotePath[] | null>(null);
  const [selected, setSelected] = useState<NotePath>();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<void>) {
    if (busy) return;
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
      setSelected(undefined);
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
      await createNote({ path, markdown: "" });
      setPaths((old) => [...new Set([...(old ?? []), path])].sort());
      setSelected(path);
      setName("");
    });
  }

  return { paths, selected, setSelected, name, setName, busy, error, open, create };
}
