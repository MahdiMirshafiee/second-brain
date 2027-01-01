// SPDX-License-Identifier: GPL-3.0-or-later
import { markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

import { bodyStart } from "./markdownBody";

export function headings(state: EditorState) {
  const { doc } = state;
  const body = bodyStart(doc);
  const entries: { from: number; level: number; title: string }[] = [];
  // CodeMirror may have parsed only the viewport when opening a long note.
  const tree = ensureSyntaxTree(state, doc.length) ?? markdownLanguage.parser.parse(doc.toString());
  tree.iterate({
    from: body,
    enter(node) {
      const match = /^(ATX|Setext)Heading([1-6])$/.exec(node.name);
      if (!match || node.from < body) return;
      const marks = node.node.getChildren("HeaderMark");
      const start = match[1] === "ATX" ? marks[0]?.to : node.from;
      const end = match[1] === "ATX" ? marks[1]?.from : marks[0]?.from;
      const title = doc.sliceString(start ?? node.from, end ?? node.to).trim();
      entries.push({ from: node.from, level: Number(match[2]), title });
      return false;
    },
  });
  return entries;
}
