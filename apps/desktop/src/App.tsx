// SPDX-License-Identifier: GPL-3.0-or-later
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { Explorer } from "./Explorer";
import { useAppInfo } from "./hooks/useAppInfo";

const MarkdownEditor = lazy(async () => ({
  default: (await import("./MarkdownEditor")).MarkdownEditor,
}));

export function App() {
  const { t, i18n } = useTranslation();
  const { t: editor } = useTranslation("editor");
  const [draft, setDraft] = useState<boolean | null>(null);
  const info = useAppInfo();
  const next = i18n.language === "fa" ? "en" : "fa";

  return (
    <main>
      <header className="toolbar">
        <strong>{t("appName")}</strong>
        <button aria-expanded={!!draft} aria-controls="draft" onClick={() => setDraft(!draft)}>
          {editor(draft ? "back" : "draft")}
        </button>
        <button lang={next} onClick={() => void i18n.changeLanguage(next)}>
          {t("switchLanguage")}
        </button>
      </header>
      {info.status === "failed" && <p role="alert">{t("coreUnavailable")}</p>}
      <div hidden={!!draft}><Explorer /></div>
      <section id="draft" hidden={!draft}>
        <h1>{editor("draft")}</h1>
        <p>{editor("hint")}</p>
        {/* Keep the in-memory draft and its history after the first visit. */}
        {draft !== null && (
          <Suspense fallback={<p role="status">{editor("loading")}</p>}>
            <MarkdownEditor />
          </Suspense>
        )}
      </section>
      {info.status === "ready" && <footer>{t("version", { version: info.version })}</footer>}
    </main>
  );
}
