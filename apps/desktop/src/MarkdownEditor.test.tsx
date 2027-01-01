// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { redo, undo } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import i18n from "./i18n";
import { MarkdownEditor } from "./MarkdownEditor";

it("keeps Markdown, selection and history across renders and releases the view", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const change = vi.fn();
  const selection = vi.fn();
  const render = (callback: (text: string) => void) => act(async () => {
    root.render(
      <StrictMode>
        <MarkdownEditor initialText="# " onChange={callback} onSelectionChange={selection} />
      </StrictMode>,
    );
  });
  try {
    await i18n.changeLanguage("fa");
    await render(change);
    expect(host.querySelectorAll(".cm-editor")).toHaveLength(1);
    const content = host.querySelector<HTMLElement>(".cm-content")!;
    const view = EditorView.findFromDOM(content)!;
    const insert = (text: string, userEvent: string) =>
      view.dispatch({ ...view.state.replaceSelection(text), userEvent });
    view.dispatch({ selection: { anchor: 2 } });
    insert("سلام React", "input.type");
    expect(change).toHaveBeenLastCalledWith("# سلام React");
    expect(syntaxTree(view.state).toString()).toContain("ATXHeading1");
    view.dispatch({ selection: { anchor: 6, head: 2 } });
    expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({ anchor: 6, head: 2 }));
    const latest = vi.fn();
    await render(latest);
    await act(async () => { await i18n.changeLanguage("en"); });
    expect(EditorView.findFromDOM(host.querySelector(".cm-content")!)).toBe(view);
    expect(view.state.selection.main).toMatchObject({ anchor: 6, head: 2 });
    expect(content.dir).toBe("ltr");
    insert("درود **world**", "input.paste");
    expect(latest).toHaveBeenLastCalledWith("# درود **world** React");
    expect(change).toHaveBeenCalledTimes(1);
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe("# سلام React");
    expect(redo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe("# درود **world** React");
    const destroy = vi.spyOn(view, "destroy");
    await act(async () => root.render(null));
    expect(destroy).toHaveBeenCalledOnce();
    expect(host.childElementCount).toBe(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("retains mixed line endings around edits to a Markdown body", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const change = vi.fn();
  const header = "---\r\ntitle: 'سلام'\r\n---\r\n";
  try {
    await act(async () => root.render(
      <MarkdownEditor initialText={header + "ab\nend"} onChange={change} />,
    ));
    const view = EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-content")!)!;
    const start = view.state.doc.line(4).from;
    view.dispatch({ changes: { from: start + 1, insert: "\n" } });
    expect(change).toHaveBeenLastCalledWith(header + "a\r\nb\nend");
    undo(view);
    expect(change).toHaveBeenLastCalledWith(header + "ab\nend");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
