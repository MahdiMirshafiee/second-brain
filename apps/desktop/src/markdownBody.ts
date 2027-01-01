// SPDX-License-Identifier: GPL-3.0-or-later
import type { Text } from "@codemirror/state";

export function bodyStart(doc: Text) {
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
  return body;
}
