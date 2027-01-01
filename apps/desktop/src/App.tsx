// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Editor } from "./Editor";
import { Explorer } from "./Explorer";
import { useAppInfo } from "./hooks/useAppInfo";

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
      <Explorer active={!draft} />
      <section id="draft" hidden={!draft}>
        <h1>{editor("draft")}</h1>
        <p>{editor("hint")}</p>
        {/* Keep the in-memory draft and its history after the first visit. */}
        {draft !== null && <Editor />}
      </section>
      {info.status === "ready" && <footer>{t("version", { version: info.version })}</footer>}
    </main>
  );
}
