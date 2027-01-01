// SPDX-License-Identifier: GPL-3.0-or-later
import { syntaxTree } from "@codemirror/language";
import type { EditorState, Range } from "@codemirror/state";
import { Decoration, EditorView, keymap } from "@codemirror/view";

// Lezer parses the inner [label] as a Link, but never inside code.
export function wikiAt(state: EditorState, start: number, end: number) {
  const { doc } = state;
  if (!start || end >= doc.length) return;
  const text = doc.sliceString(start - 1, end + 1);
  const match = /^\[\[([^[\]|\n]+)(?:\|([^[\]\n]+))?\]\]$/.exec(text);
  if (!match) return;
  const line = doc.lineAt(start);
  const prefix = doc.sliceString(line.from, start - 1);
  if (prefix.endsWith("!") || (prefix.match(/\\+$/)?.[0].length ?? 0) % 2) return;
  const target = match[1]?.split("#")[0]?.trim();
  if (!target) return;
  return { target, label: match[2] ? end - 1 - match[2].length : start + 1 };
}

function links(state: EditorState, from: number, to: number) {
  const result: { from: number; to: number; target: string; label: number }[] = [];
  const { doc } = state;
  let body = 0;
  if (/^\uFEFF?---\s*$/.test(doc.line(1).text)) {
    body = doc.length;
    for (let n = 2; n <= doc.lines; n++) {
      const line = doc.line(n);
      if (/^(---|\.\.\.)\s*$/.test(line.text)) {
        body = line.to;
        break;
      }
    }
  }
  syntaxTree(state).iterate({
    from, to,
    enter(node) {
      if (node.name !== "Link" || node.from < body) return;
      const link = wikiAt(state, node.from, node.to);
      if (link) result.push({ ...link, from: node.from - 1, to: node.to + 1 });
    },
  });
  return result;
}

const hidden = Decoration.mark({ class: "md-syntax" });

export function wikiLinks(open: (target: string) => void) {
  return [
    EditorView.decorations.of(({ state, viewport }) => {
      const ranges: Range<Decoration>[] = [];
      for (const { from, to, label, target } of links(state, viewport.from, viewport.to)) {
        const line = state.doc.lineAt(from);
        const editing = state.selection.ranges.some((r) => r.from <= line.to && r.to >= line.from);
        if (!editing) ranges.push(hidden.range(from, label), hidden.range(to - 2, to));
        ranges.push(Decoration.mark({
          class: "md-wiki",
          attributes: { role: "link", "data-wiki": target, "aria-keyshortcuts": "Control+Enter Meta+Enter" },
        }).range(label, to - 2));
      }
      return Decoration.set(ranges, true);
    }),
    EditorView.domEventHandlers({
      mousedown(event) {
        // Keep the preview label under the pointer until click, even for aliases.
        return event.button === 0 && event.target instanceof Element && !!event.target.closest("[data-wiki]");
      },
      click(event) {
        const target = event.target instanceof Element && event.target.closest<HTMLElement>("[data-wiki]")?.dataset.wiki;
        if (!target || event.button !== 0) return false;
        open(target);
        return true;
      },
    }),
    keymap.of([{ key: "Mod-Enter", run({ state }) {
      const { head, empty } = state.selection.main;
      if (!empty) return false;
      const line = state.doc.lineAt(head);
      const link = links(state, line.from, line.to).find((item) => head >= item.from && head <= item.to);
      if (!link) return false;
      open(link.target);
      return true;
    } }]),
  ];
}
