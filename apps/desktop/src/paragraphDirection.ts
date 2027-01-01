// SPDX-License-Identifier: GPL-3.0-or-later
import { syntaxTree } from "@codemirror/language";
import type { Range } from "@codemirror/state";
import { Decoration, Direction, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

const prose = Decoration.line({ attributes: { dir: "auto" } });
const code = Decoration.line({ attributes: { dir: "ltr" } });
// Exclude inline code from the browser's first-strong-character search.
const inline = Decoration.mark({ attributes: { dir: "ltr" }, bidiIsolate: Direction.LTR });

function directions({ state, viewport: { from, to } }: EditorView) {
  const lines = new Set<number>();
  const isolated: Range<Decoration>[] = [];
  syntaxTree(state).iterate({
    from, to,
    enter(node) {
      if (node.name === "InlineCode") {
        isolated.push(inline.range(node.from, node.to));
      } else if (node.name === "FencedCode" || node.name === "CodeBlock") {
        const start = state.doc.lineAt(Math.max(node.from, from)).number;
        const end = state.doc.lineAt(Math.min(node.to, to)).number;
        for (let n = start; n <= end; n++) lines.add(n);
      } else {
        return;
      }
      return false;
    },
  });
  const ranges = [...isolated];
  const last = state.doc.lineAt(to).number;
  for (let n = state.doc.lineAt(from).number; n <= last; n++) {
    ranges.push((lines.has(n) ? code : prose).range(state.doc.line(n).from));
  }
  return { decorations: Decoration.set(ranges, true), isolated: Decoration.set(isolated) };
}

export const paragraphDirection = [
  EditorView.perLineTextDirection.of(true),
  ViewPlugin.define((view) => ({
    ...directions(view),
    update(update: ViewUpdate) {
      if (update.viewportChanged || update.docChanged ||
          syntaxTree(update.state) !== syntaxTree(update.startState)) {
        Object.assign(this, directions(view));
      }
    },
  }), {
    decorations: (plugin) => plugin.decorations,
    provide: (plugin) => EditorView.bidiIsolatedRanges.of(
      (view) => view.plugin(plugin)?.isolated ?? Decoration.none,
    ),
  }),
];
