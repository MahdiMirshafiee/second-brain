// SPDX-License-Identifier: GPL-3.0-or-later
import { markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { expect, it } from "vitest";

import { headings } from "./outline";

it("keeps heading offsets and levels across metadata, code and distant sections", () => {
  const doc = [
    "---", "title: note", "# comment", "---", "# سلام World #", "~~~", "# example", "~~~",
    "", "    # indented", "", "Title", "---", "", "body\n".repeat(5000), "###### سلام World",
  ].join("\n");
  const state = EditorState.create({ doc, extensions: markdownLanguage });
  expect(headings(state)).toEqual([
    { from: doc.indexOf("# سلام"), level: 1, title: "سلام World" },
    { from: doc.indexOf("Title"), level: 2, title: "Title" },
    { from: doc.indexOf("######"), level: 6, title: "سلام World" },
  ]);
});
