// SPDX-License-Identifier: GPL-3.0-or-later
import { syntaxTree } from "@codemirror/language";
import { Prec, type Range } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";

import { wikiAt } from "./wikiLinks";

const formats = new Map([
  ["Emphasis", "em"],
  ["StrongEmphasis", "strong"],
  ["InlineCode", "code"],
  ["Link", "link"],
]);
const hidden = Decoration.mark({ class: "md-syntax" });
const block = Decoration.line({ class: "md-block" });

function preview({ state, viewport: { from, to } }: EditorView) {
  const { doc } = state;
  const active = state.selection.ranges.map((range) => ({
    from: doc.lineAt(range.from).from,
    to: doc.lineAt(range.to).to,
  }));
  const editing = (start: number, end: number) =>
    active.some((range) => range.from <= end && range.to >= start);
  const ranges: Range<Decoration>[] = [];
  syntaxTree(state).iterate({
    from, to,
    enter(node) {
      const { name, from: start, to: end } = node;
      if (name === "FencedCode" || name === "CodeBlock") {
        const last = doc.lineAt(Math.min(to, end)).number;
        for (let n = doc.lineAt(Math.max(from, start)).number; n <= last; n++) {
          ranges.push(block.range(doc.line(n).from));
        }
        if (editing(start, end)) return false;
        return;
      }
      if (name === "ListMark") {
        if (!editing(start, end)) {
          const bullet = node.node.parent?.parent?.name === "BulletList";
          ranges.push(Decoration.mark({ class: bullet ? "md-bullet" : "md-number" }).range(start, end));
        }
        return;
      }
      if (["CodeMark", "CodeInfo", "HeaderMark", "EmphasisMark"].includes(name)) {
        ranges.push(hidden.range(start, end));
        return;
      }
      if (name === "Link" && wikiAt(state, start, end)) return false;
      const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
      const format = heading ? "h" + heading[1] : formats.get(name);
      if (!format) return;
      if (editing(start, end)) return false;
      ranges.push(Decoration.mark({ class: "md-" + format }).range(start, end));
      if (name === "Link") {
        // Keep the label as text. Never create a navigable URL from note content.
        const close = node.node.getChildren("LinkMark")[1];
        if (close) {
          ranges.push(hidden.range(start, start + 1), hidden.range(close.from, end));
        }
      }
    },
  });
  return Decoration.set(ranges, true);
}

export const livePreview = Prec.high(EditorView.decorations.of(preview));
