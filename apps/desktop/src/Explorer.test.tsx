// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { invoke } from "@tauri-apps/api/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { Explorer } from "./Explorer";
import i18n from "./i18n";
import en from "./i18n/locales/en/explorer.json";
import fa from "./i18n/locales/fa/explorer.json";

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
