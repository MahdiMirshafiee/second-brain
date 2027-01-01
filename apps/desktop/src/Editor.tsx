// SPDX-License-Identifier: GPL-3.0-or-later
import { lazy, Suspense, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";

const MarkdownEditor = lazy(async () => ({
  default: (await import("./MarkdownEditor")).MarkdownEditor,
}));

export function Editor(props: ComponentProps<typeof MarkdownEditor>) {
  const { t } = useTranslation("editor");
  return (
    <Suspense fallback={<p role="status">{t("loading")}</p>}>
      <MarkdownEditor {...props} />
    </Suspense>
  );
}
