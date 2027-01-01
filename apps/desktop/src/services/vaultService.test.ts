// SPDX-License-Identifier: GPL-3.0-or-later
import { invoke } from "@tauri-apps/api/core";
import { expect, it, vi } from "vitest";

import examples from "../../../../crates/sb-vault/tests/contracts.json";
import { createNote, linkGraph, listNotes, readNote, saveNote, selectVault } from "./vault";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const ipc = vi.mocked(invoke);
const path = "طرح.md";
const note = { path, markdown: "سلام", revision: "r1" } as const;

it("preserves cancellation and sends only the contracted note fields", async () => {
  ipc.mockResolvedValueOnce(false).mockResolvedValueOnce([path]).mockResolvedValueOnce(note)
    .mockResolvedValueOnce("r1").mockResolvedValueOnce("r2");
  expect(await selectVault()).toBe(false);
  expect(await listNotes()).toEqual([path]);
  expect(await readNote(path)).toEqual(note);
  expect(await createNote(note)).toBe("r1");
  expect(await saveNote(note)).toBe("r2");
  expect(ipc.mock.calls).toEqual([
    ["select_vault", {}],
    ["list_notes", {}],
    ["read_note", { path }],
    ["create_note", { path, markdown: note.markdown }],
    ["save_note", { path, markdown: note.markdown, expectedRevision: "r1" }],
  ]);
});

it("rejects malformed responses and strips arbitrary error details", async () => {
  ipc.mockResolvedValueOnce(["../outside.md"]).mockResolvedValueOnce({ ...note, path: "other.md" })
    .mockRejectedValueOnce({ code: "revisionConflict", details: "private" })
    .mockRejectedValueOnce("unexpected");
  await expect(listNotes()).rejects.toEqual({ code: "io" });
  await expect(readNote(path)).rejects.toEqual({ code: "io" });
  await expect(saveNote(note)).rejects.toEqual({ code: "revisionConflict" });
  await expect(selectVault()).rejects.toEqual({ code: "io" });
});

it("accepts the shared graph and rejects edges outside the selected vault", async () => {
  const graph = examples.results.link_graph;
  ipc.mockResolvedValueOnce(graph);
  expect(await linkGraph()).toEqual(graph);
  expect(ipc).toHaveBeenLastCalledWith("link_graph", {});
  for (const link of [
    { status: "resolved", source: "Rust.md", target: "../escape.md" },
    { status: "missing", source: "unknown.md", title: "X" },
    { status: "ambiguous", source: "Rust.md", title: "X", candidates: ["a/X.md", "a/X.md"] },
  ]) {
    ipc.mockResolvedValueOnce({ ...graph, links: [link] });
    await expect(linkGraph()).rejects.toEqual({ code: "io" });
  }
});
