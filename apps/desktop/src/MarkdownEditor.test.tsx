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

it.each(["fa", "en"])("isolates code without changing Markdown or selection in %s", async (lang) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const source = "... 123 سلام\n۱۲۳ Hello\n\n123\n`foo` سلام\n~~~js\nسلام\n~~~\n\n    فارسی";
  const change = vi.fn();
  try {
    await i18n.changeLanguage(lang);
    await act(async () => root.render(<MarkdownEditor initialText={source} onChange={change} />));
    const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    const lines = () => Array.from(host.querySelectorAll<HTMLElement>(".cm-line"));
    expect(lines().map((line) => line.dir)).toEqual([
      "auto", "auto", "auto", "auto", "auto", "ltr", "ltr", "ltr", "auto", "ltr",
    ]);
    expect(lines()[4]?.querySelector('[dir="ltr"]')?.textContent).toBe("`foo`");
    view.dispatch({ selection: { anchor: 12, head: 2 } });
    expect(view.state.sliceDoc(2, 12)).toBe(source.slice(2, 12));
    expect(change).not.toHaveBeenCalled();
    const fence = source.indexOf("~~~");
    view.dispatch({ changes: { from: fence, to: fence + 3, insert: "abc" } });
    expect(lines()[6]?.dir).toBe("auto");
    expect(view.state.selection.main).toMatchObject({ anchor: 12, head: 2 });
    expect(undo(view)).toBe(true);
    expect(lines()[6]?.dir).toBe("ltr");
    expect(change).toHaveBeenLastCalledWith(source);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it.each(["fa", "en"])("reveals selected Markdown without writing preview changes in %s", async (lang) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const source = [
    "start", "# سلام", "- **bold** *درود*", "1. `code`", "[link](javascript:alert(1))",
    "~~~js", "سلام", "~~~", "<img src=x onerror=alert(1)>", "<script>alert(1)</script>",
  ].join("\n");
  const change = vi.fn();
  try {
    await i18n.changeLanguage(lang);
    await act(async () => root.render(<MarkdownEditor initialText={source} onChange={change} />));
    const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    const line = (n: number) => host.querySelectorAll<HTMLElement>(".cm-line")[n - 1]!;
    const select = (a: number, b = a) => view.dispatch({
      selection: { anchor: view.state.doc.line(a).from, head: view.state.doc.line(b).from },
    });
    for (const style of ["h1", "bullet", "strong", "em", "number", "code", "link", "block"]) {
      expect(host.querySelector(".md-" + style)).not.toBeNull();
    }
    expect(host.querySelector("img, script, a")).toBeNull();
    expect(line(5).textContent).toBe("[link](javascript:alert(1))");
    expect(line(5).querySelector(".md-syntax")).not.toBeNull();
    expect(line(6).querySelector(".md-syntax")).not.toBeNull();
    select(5, 2);
    for (const n of [2, 3, 4, 5]) expect(line(n).querySelector(".md-syntax")).toBeNull();
    select(7);
    expect(line(7).dir).toBe("ltr");
    expect(line(6).querySelector(".md-syntax")).toBeNull();
    expect(line(8).querySelector(".md-syntax")).toBeNull();
    expect(line(2).querySelector(".md-syntax")).not.toBeNull();
    expect(change).not.toHaveBeenCalled();
    expect(undo(view)).toBe(false);
    view.dispatch(view.state.replaceSelection("hello "));
    expect(change).toHaveBeenLastCalledWith(source.replace("js\nسلام", "js\nhello سلام"));
    select(1);
    expect(undo(view)).toBe(true);
    expect(change).toHaveBeenLastCalledWith(source);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it.each(["fa", "en"])("jumps to the correct duplicate after unsaved edits in %s", async (lang) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const change = vi.fn();
  try {
    await i18n.changeLanguage(lang);
    await act(async () => root.render(<MarkdownEditor onChange={change} />));
    const editor = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    await act(async () => host.querySelector<HTMLButtonElement>(".outline-toggle")!.click());
    expect(host.querySelector("nav p")?.textContent).toBe(i18n.t("editor:outlineEmpty"));
    const text = "# سلام World\n~~~\n# ignored\n~~~\n### سلام World";
    await act(async () => editor.dispatch({ changes: { from: 0, insert: text } }));
    const entries = () => host.querySelectorAll<HTMLButtonElement>("nav button");
    expect(entries()).toHaveLength(2);
    const prefix = "متن\n";
    await act(async () => editor.dispatch({ changes: { from: 0, insert: prefix } }));
    await act(async () => entries()[1]!.click());
    expect(editor.state.selection.main.head).toBe((prefix + text).lastIndexOf("###"));
    expect(editor.hasFocus).toBe(true);
    expect(change).toHaveBeenCalledTimes(2);
    editor.contentDOM.blur();
    await act(async () => editor.dispatch({ changes: { from: 0, to: editor.state.doc.length } }));
    expect(entries()).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
