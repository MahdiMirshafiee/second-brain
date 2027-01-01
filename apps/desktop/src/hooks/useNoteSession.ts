// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useEffectEvent, type RefObject, useState } from "react";

import { saveNote, type Note } from "../services/vault";
import { watchClose } from "../services/window";

function confirmDiscard(prompt: HTMLDialogElement) {
  prompt.returnValue = "";
  prompt.showModal();
  return new Promise<boolean>((resolve) => {
    prompt.addEventListener("close", () => resolve(prompt.returnValue === "discard"), { once: true });
  });
}

export function useNoteSession(active: boolean, busy: boolean, dialog: RefObject<HTMLDialogElement | null>) {
  const [note, setNote] = useState<Note>();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [closeError, setCloseError] = useState(false);
  const dirty = !!note && text !== note.markdown;

  function load(next?: Note) {
    setNote(next);
    setText(next?.markdown ?? "");
    setFailed(false);
  }

  async function save() {
    if (!note || !dirty || saving || busy) return;
    setSaving(true);
    setFailed(false);
    try {
      const snapshot = { ...note, markdown: text };
      const revision = await saveNote(snapshot);
      // A newer edit may have arrived while the snapshot was being written.
      setNote({ ...snapshot, revision });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  function canLeave() {
    if (saving || busy) return false;
    if (!dirty) return true;
    const prompt = dialog.current;
    if (!prompt || prompt.open) return false;
    return confirmDiscard(prompt);
  }

  const checkClose = useEffectEvent(canLeave);
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!active || !note || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (event.code !== "KeyS" && event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (!dialog.current?.open) void save();
  });

  useEffect(() => {
    const stop = watchClose(() => checkClose(), () => setCloseError(true));
    window.addEventListener("keydown", shortcut);
    return () => {
      stop();
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return { note, load, setText, dirty, saving, failed, save, canLeave, closeError };
}
