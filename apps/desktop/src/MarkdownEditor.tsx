// SPDX-License-Identifier: GPL-3.0-or-later
import { defaultKeymap, history, historyKeymap, redo, undo } from "@codemirror/commands";
import { markdownKeymap, markdownLanguage } from "@codemirror/lang-markdown";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, type SelectionRange } from "@codemirror/state";
import { EditorView, keymap, type ViewUpdate } from "@codemirror/view";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { livePreview } from "./livePreview";
import { headings } from "./outline";
import { paragraphDirection } from "./paragraphDirection";
import { wikiLinks } from "./wikiLinks";

type Props = {
  onWikiLink?: (target: string) => void;
  initialText?: string;
  onChange?: (text: string) => void;
  onSelectionChange?: (range: SelectionRange) => void;
};

const locale = new Compartment();

export function MarkdownEditor({ initialText = "", onChange, onSelectionChange, onWikiLink }: Props) {
  const { t, i18n } = useTranslation("editor");
  const [outline, setOutline] = useState<ReturnType<typeof headings> | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const initial = useRef(initialText);
  const navigate = useEffectEvent((target: string) => onWikiLink?.(target));
  const navigable = !!onWikiLink;
  const notify = useEffectEvent((update: ViewUpdate, endings: string[]) => {
    if (update.docChanged && outline) setOutline(headings(update.state));
    let line = 0;
    if (update.docChanged) onChange?.(update.state.doc.toString().replace(/\n/g, () => endings[line++] ?? "\n"));
    if (update.selectionSet || update.docChanged) onSelectionChange?.(update.state.selection.main);
  });

  useEffect(() => {
    if (!host.current) return;
    // CodeMirror uses one offset per line break. Preserve untouched CRLF and LF
    // boundaries even when the frontmatter and body have different endings.
    let endings: string[] = initial.current.match(/\r\n?|\n/g) ?? [];
    const separator = endings[0] ?? "\n";
    const editor = new EditorView({
      parent: host.current,
      doc: initial.current,
      extensions: [
        markdownLanguage,
        paragraphDirection,
        livePreview,
        navigable ? wikiLinks((target) => navigate(target)) : [],
        history(),
        keymap.of([...markdownKeymap, ...historyKeymap, ...defaultKeymap]),
        syntaxHighlighting(defaultHighlightStyle),
        EditorView.lineWrapping,
        locale.of([]),
        EditorView.updateListener.of((update) => {
          let offset = 0;
          update.changes.iterChanges((from, to, _start, _end, inserted) => {
            const first = update.startState.doc.lineAt(from).number;
            const removed = update.startState.doc.lineAt(to).number - first;
            if (removed || inserted.lines > 1) {
              const index = first - 1 + offset;
              endings = endings.slice(0, index).concat(
                Array<string>(inserted.lines - 1).fill(separator), endings.slice(index + removed),
              );
              offset += inserted.lines - 1 - removed;
            }
          });
          notify(update, endings);
        }),
      ],
    });
    view.current = editor;
    return () => {
      view.current = null;
      editor.destroy();
    };
  }, [navigable]);

  useEffect(() => {
    view.current?.dispatch({
      effects: locale.reconfigure([
        EditorView.contentAttributes.of({ "aria-label": t("label"), dir: i18n.dir() }),
        EditorState.phrases.of({ "Selection deleted": t("deleted") }),
      ]),
    });
  }, [i18n, t, navigable]);

  function jump(anchor: number) {
    const editor = view.current;
    if (!editor) return;
    editor.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: "start" }) });
    editor.focus();
  }

  function edit(command: typeof undo) {
    const editor = view.current;
    if (!editor) return;
    command(editor);
    editor.focus();
  }

  return (
    <div className="markdown">
      <div className="history">
        <button onClick={() => edit(undo)}>{t("undo")}</button>
        <button onClick={() => edit(redo)}>{t("redo")}</button>
        <button className="outline-toggle" aria-expanded={outline !== null}
          onClick={() => setOutline(!outline && view.current ? headings(view.current.state) : null)}>
          {t("outline")}
        </button>
      </div>
      {outline && (
        <nav className="outline" aria-label={t("outline")}>
          {!outline.length ? <p>{t("outlineEmpty")}</p> : (
            <ol>
              {outline.map(({ from, level, title }) => (
                <li key={from} style={{ paddingInlineStart: (level - 1) + "rem" }}>
                  <button onClick={() => jump(from)}>
                    <span dir="ltr">{t("outlineLevel", { level })}</span>
                    <bdi>{title || t("outlineUntitled")}</bdi>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </nav>
      )}
      <div ref={host} />
    </div>
  );
}
