// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { invoke } from "@tauri-apps/api/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { linkGraph, type NotePath } from "./services/vault";
import { watchVault } from "./services/watch";
import { Explorer } from "./Explorer";
import i18n from "./i18n";
import en from "./i18n/locales/en/explorer.json";
import fa from "./i18n/locales/fa/explorer.json";

vi.mock(import("./services/vault"), async (original) => ({
  ...await original(),
  linkGraph: vi.fn(async () => ({ nodes: [], links: [] })),
}));
vi.mock("./services/watch", () => ({ watchVault: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), isTauri: () => false }));

const ipc = vi.mocked(invoke);
const host = document.createElement("div");
document.body.append(host);
const root = createRoot(host);
const click = (query: string) => act(async () => host.querySelector<HTMLElement>(query)!.click());

afterEach(async () => {
  await act(async () => root.render(null));
  vi.unstubAllGlobals();
  ipc.mockReset();
});

it.each([["fa", "rtl", fa], ["en", "ltr", en]] as const)(
  "preserves selection through cancellation and collisions in %s",
  async (language, direction, labels) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    await act(async () => root.render(<Explorer />));
    expect(document.documentElement.dir).toBe(direction);
    expect(host.textContent).toContain(labels.open);
    const paths = ["کار/طرح.md", "خانه/طرح.md"];
    ipc.mockResolvedValueOnce(true).mockResolvedValueOnce(paths);
    await click(".open");
    ipc.mockResolvedValueOnce({ path: paths[0], markdown: "سلام", revision: "r1" });
    await click('input[value="کار/طرح.md"]');
    const selected = () => host.querySelector<HTMLInputElement>(":checked")?.value;
    ipc.mockResolvedValueOnce(false);
    await click(".open");
    expect(selected()).toBe(paths[0]);

    const input = host.querySelector<HTMLInputElement>("#note-name")!;
    const setName = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setName.call(input, "کار/ایده");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    ipc.mockRejectedValueOnce({ code: "alreadyExists" });
    await click("form button");
    expect(host.textContent).toContain(labels.alreadyExists);
    expect(selected()).toBe(paths[0]);
    ipc.mockResolvedValueOnce("revision");
    await click("form button");
    expect(ipc).toHaveBeenLastCalledWith("create_note", { path: "کار/ایده.md", markdown: "" });
    expect(selected()).toBe("کار/ایده.md");

    ipc.mockResolvedValueOnce(true).mockResolvedValueOnce([]);
    await click(".open");
    expect(host.textContent).toContain(labels.empty);
    expect(selected()).toBeUndefined();
  },
);

it("reports loading and clears stale notes when listing a new vault fails", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  await i18n.changeLanguage("en");
  await act(async () => root.render(<Explorer />));
  ipc.mockResolvedValueOnce(true).mockResolvedValueOnce(["old.md"]);
  await click(".open");
  let reject!: (reason: unknown) => void;
  const listing = new Promise<string[]>((_, fail) => { reject = fail; });
  ipc.mockResolvedValueOnce(true).mockReturnValueOnce(listing);
  await click(".open");
  expect(host.textContent).toContain(en.loading);
  expect(host.textContent).not.toContain("old.md");
  await act(async () => reject({ code: "permissionDenied" }));
  expect(host.textContent).toContain(en.permissionDenied);
  expect(host.querySelector("form")).toBeNull();
});

it("keeps the editor recoverable after failure and retains edits made during a save", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  await i18n.changeLanguage("en");
  await act(async () => root.render(<Explorer />));
  const path = "طرح.md";
  const markdown = "---\r\ntitle: 'سلام'\r\n---\r\nFirst\nBody";
  ipc.mockResolvedValueOnce(true).mockResolvedValueOnce([path, "other.md"])
    .mockResolvedValueOnce({ path, markdown, revision: "r1" });
  await click(".open");
  await click("input[type=radio]");
  await act(async () => { await import("./MarkdownEditor"); });
  const { EditorView } = await import("@codemirror/view");
  const editor = EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-content")!)!;
  const append = (insert: string) => act(async () => {
    editor.dispatch({ changes: { from: editor.state.doc.length, insert } });
  });
  const save = (ctrlKey: boolean) => act(async () => {
    const event = new KeyboardEvent("keydown", { code: "KeyS", ctrlKey, metaKey: !ctrlKey, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  await append("!");
  ipc.mockRejectedValueOnce({ code: "revisionConflict" });
  await save(true);
  expect(host.querySelector("article [role=alert]")).not.toBeNull();
  expect(editor.state.doc.toString()).toContain("Body!");
  for (const selector of ['input[value="other.md"]', ".open"]) {
    await click(selector);
    const dialog = host.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    await act(async () => dialog.close("cancel"));
    expect(host.querySelector<HTMLInputElement>(":checked")?.value).toBe(path);
  }
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);

  let finish!: (value: string) => void;
  ipc.mockReturnValueOnce(new Promise<string>((resolve) => { finish = resolve; }));
  await save(false);
  expect(ipc).toHaveBeenLastCalledWith("save_note", { path, markdown: markdown + "!", expectedRevision: "r1" });
  await append("?");
  await act(async () => finish("r2"));
  expect(host.querySelector("article [role=status]")?.textContent).toBe("Unsaved changes");
  ipc.mockResolvedValueOnce("r3");
  await save(true);
  expect(ipc).toHaveBeenLastCalledWith("save_note", { path, markdown: markdown + "!?", expectedRevision: "r2" });
  expect(host.querySelector("article [role=status]")?.textContent).toBe("Saved");
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
});

it("reloads clean notes, follows moves, and recovers unsaved text after deletion", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const stop = vi.fn();
  vi.mocked(watchVault).mockReturnValueOnce(stop);
  await act(async () => root.render(<Explorer />));
  const receive = vi.mocked(watchVault).mock.calls.at(-1)![0];
  const path = "کار/طرح.md";
  const to = "new.md";
  const original = { path, markdown: "first", revision: "r1" };
  const updated = { path, markdown: "second", revision: "r2" };
  ipc.mockResolvedValueOnce(true).mockResolvedValueOnce([path]).mockResolvedValueOnce(original);
  await click(".open");
  await click("input[type=radio]");
  await act(async () => { await import("./MarkdownEditor"); });
  const { EditorView } = await import("@codemirror/view");
  const view = () => EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-content")!)!;
  ipc.mockResolvedValueOnce([path]).mockResolvedValueOnce(updated);
  await act(async () => receive({ kind: "modified", path }));
  const editor = view();
  expect(editor.state.doc.toString()).toBe("second");
  await act(async () => editor.dispatch({ changes: { from: 6, insert: " local" } }));
  ipc.mockResolvedValueOnce([to]).mockResolvedValueOnce({ ...updated, path: to });
  await act(async () => receive({ kind: "renamed", from: path, to }));
  expect(view()).toBe(editor);
  expect(host.querySelector<HTMLInputElement>(":checked")?.value).toBe(to);
  ipc.mockResolvedValueOnce([to]).mockResolvedValueOnce({ path: to, markdown: "disk", revision: "r3" });
  await act(async () => receive({ kind: "modified", path: to }));
  expect(host.querySelector("pre")?.textContent).toBe("disk");
  expect(editor.state.doc.toString()).toBe("second local");
  expect(host.querySelector<HTMLButtonElement>("article .toolbar button")?.disabled).toBe(true);
  ipc.mockResolvedValueOnce([]);
  await act(async () => receive({ kind: "deleted", path: to }));
  expect(view()).toBe(editor);
  const input = host.querySelector<HTMLInputElement>("#note-name")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "copy");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  ipc.mockResolvedValueOnce("r4");
  await click(".conflict > button");
  expect(ipc).toHaveBeenLastCalledWith("create_note", { path: "copy.md", markdown: "second local" });
  expect(host.querySelector(".conflict")).toBeNull();
  await act(async () => root.render(null));
  expect(stop).toHaveBeenCalledOnce();
});

it.each([["fa", fa], ["en", en]] as const)(
  "opens nested wikilinks by mouse and keyboard and guards edits in %s",
  async (language, labels) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    await import("./MarkdownEditor");
    const { EditorView } = await import("@codemirror/view");
    const source = "کار/متن.md";
    const target = "work/Draft.md";
    const markdown = [
      "---", 'title: "[[metadata]]"', "---", "[[work/Draft|طرح]]", "[[X]] [[missing]]",
      "`[[inline]]`", "~~~", "[[fenced]]", "~~~", "\\[[escaped]]",
    ].join("\n");
    const note = { path: source, markdown, revision: "r1" };
    const destination = { path: target, markdown: "[[متن]]", revision: "r2" };
    ipc.mockResolvedValueOnce(true).mockResolvedValueOnce([source, target, "a/X.md", "b/X.md"])
      .mockResolvedValueOnce(note);
    await act(async () => root.render(<Explorer />));
    await click(".open");
    await click("input[type=radio]");
    const editor = () => EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    expect(Array.from(host.querySelectorAll<HTMLElement>("[data-wiki]"), (el) => el.dataset.wiki))
      .toEqual(["work/Draft", "X", "missing"]);
    await click('[data-wiki="X"]');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(labels.linkAmbiguous);
    await click('[data-wiki="missing"]');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(labels.linkMissing);
    expect(ipc).toHaveBeenCalledTimes(3);
    ipc.mockResolvedValueOnce(destination);
    await click('[data-wiki="work/Draft"]');
    expect(ipc).toHaveBeenLastCalledWith("read_note", { path: target });
    const shortcut = () => act(async () => {
      editor().contentDOM.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Enter", code: "Enter", ctrlKey: true, bubbles: true, cancelable: true,
      }));
    });
    await act(async () => editor().dispatch({
      changes: { from: destination.markdown.length, insert: "!" }, selection: { anchor: 3 },
    }));
    await shortcut();
    const dialog = host.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    await act(async () => dialog.close("cancel"));
    expect(editor().state.doc.toString()).toBe("[[متن]]!");
    ipc.mockResolvedValueOnce(note);
    await shortcut();
    await act(async () => dialog.close("discard"));
    expect(ipc).toHaveBeenLastCalledWith("read_note", { path: source });
    expect(editor().state.doc.toString()).toBe(markdown);
  },
);

it.each([["fa", fa], ["en", en]] as const)(
  "refreshes distinct backlinks through cycles, moves and deletion in %s",
  async (language, labels) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    const a = "متن.md", b = "a/X.md", c = "b/X.md", moved = "m/X.md";
    const note = (path: NotePath) => ({ path, markdown: "", revision: "r" });
    const edge = (source: NotePath, target: NotePath) => ({ status: "resolved", source, target } as const);
    const paths = [a, b, c] as const;
    const graph = vi.mocked(linkGraph);
    graph.mockResolvedValueOnce({
      nodes: [...paths], links: [edge(a, a), edge(b, a), edge(b, a), edge(c, a), edge(a, b)],
    });
    ipc.mockResolvedValueOnce(true).mockResolvedValueOnce(paths).mockResolvedValueOnce(note(a));
    await act(async () => root.render(<Explorer />));
    const receive = vi.mocked(watchVault).mock.calls.at(-1)![0];
    await click(".open");
    await click("input[type=radio]");
    const sources = () => Array.from(host.querySelectorAll(".backlinks button"), (el) => el.textContent);
    expect(host.querySelector("#backlinks")?.textContent).toBe(labels.backlinks);
    expect(sources()).toEqual([b, c]);
    ipc.mockResolvedValueOnce(note(b));
    await click(".backlinks button");
    expect(ipc).toHaveBeenLastCalledWith("read_note", { path: b });
    expect(sources()).toEqual([a]);
    ipc.mockResolvedValueOnce(note(a));
    await click(".backlinks button");
    graph.mockResolvedValueOnce({ nodes: [...paths], links: [edge(b, a)] });
    ipc.mockResolvedValueOnce([...paths]).mockResolvedValueOnce(note(a));
    await act(async () => receive({ kind: "modified", path: c }));
    expect(sources()).toEqual([b]);
    graph.mockResolvedValueOnce({ nodes: [a, moved, c], links: [edge(moved, a)] });
    ipc.mockResolvedValueOnce([a, moved, c]).mockResolvedValueOnce(note(a));
    await act(async () => receive({ kind: "renamed", from: b, to: moved }));
    expect(sources()).toEqual([moved]);
    graph.mockResolvedValueOnce({ nodes: [a, c], links: [] });
    ipc.mockResolvedValueOnce([a, c]).mockResolvedValueOnce(note(a));
    await act(async () => receive({ kind: "deleted", path: moved }));
    expect(sources()).toEqual([]);
    expect(host.querySelector(".backlinks p")?.textContent).toBe(labels.backlinksEmpty);
    graph.mockRejectedValueOnce({ code: "io" });
    ipc.mockResolvedValueOnce([a, c]).mockResolvedValueOnce(note(a));
    await act(async () => receive({ kind: "modified", path: c }));
    expect(host.querySelector(".backlinks [role=alert]")?.textContent).toBe(labels.backlinksFailed);
  },
);
