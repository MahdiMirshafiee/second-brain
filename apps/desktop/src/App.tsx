// SPDX-License-Identifier: GPL-3.0-or-later
import { useTranslation } from "react-i18next";

import { Explorer } from "./Explorer";
import { useAppInfo } from "./hooks/useAppInfo";

export function App() {
  const { t, i18n } = useTranslation();
  const info = useAppInfo();
  const next = i18n.language === "fa" ? "en" : "fa";

  return (
    <main>
      <header className="toolbar">
        <strong>{t("appName")}</strong>
        <button lang={next} onClick={() => void i18n.changeLanguage(next)}>
          {t("switchLanguage")}
        </button>
      </header>
      {info.status === "failed" && <p role="alert">{t("coreUnavailable")}</p>}
      <Explorer />
      {info.status === "ready" && <footer>{t("version", { version: info.version })}</footer>}
    </main>
  );
}
