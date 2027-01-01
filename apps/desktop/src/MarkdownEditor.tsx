// SPDX-License-Identifier: GPL-3.0-or-later
import { defaultKeymap, history, historyKeymap, redo, undo } from "@codemirror/commands";
import { markdownKeymap, markdownLanguage } from "@codemirror/lang-markdown";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, type SelectionRange } from "@codemirror/state";
import { EditorView, keymap, type ViewUpdate } from "@codemirror/view";
import { useEffect, useEffectEvent, useRef } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  initialText?: string;
  onChange?: (text: string) => void;
  onSelectionChange?: (range: SelectionRange) => void;
};

const locale = new Compartment();

export function MarkdownEditor({ initialText = "", onChange, onSelectionChange }: Props) {
  const { t, i18n } = useTranslation("editor");
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const initial = useRef(initialText);
  const notify = useEffectEvent((update: ViewUpdate) => {
    if (update.docChanged) onChange?.(update.state.doc.toString());
    if (update.selectionSet || update.docChanged) onSelectionChange?.(update.state.selection.main);
  });

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      doc: initial.current,
      extensions: [
        markdownLanguage,
        history(),
        keymap.of([...markdownKeymap, ...historyKeymap, ...defaultKeymap]),
        syntaxHighlighting(defaultHighlightStyle),
        EditorView.lineWrapping,
        locale.of([]),
        EditorView.updateListener.of((update) => notify(update)),
      ],
    });
    view.current = editor;
    return () => {
      view.current = null;
      editor.destroy();
    };
  }, []);

  useEffect(() => {
    view.current?.dispatch({
      effects: locale.reconfigure([
        EditorView.contentAttributes.of({ "aria-label": t("label"), dir: i18n.dir() }),
        EditorState.phrases.of({ "Selection deleted": t("deleted") }),
      ]),
    });
  }, [i18n, t]);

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
      </div>
      <div ref={host} />
    </div>
  );
}
