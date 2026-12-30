// SPDX-License-Identifier: GPL-3.0-or-later
import { useTranslation } from "react-i18next";

import { useAppInfo } from "./hooks/useAppInfo";

export function App() {
  const { t, i18n } = useTranslation();
  const info = useAppInfo();
  const next = i18n.language === "fa" ? "en" : "fa";

  return (
    <main>
      <h1>{t("appName")}</h1>
      <p>{t("tagline")}</p>
      <button type="button" onClick={() => void i18n.changeLanguage(next)}>
        {t("switchLanguage")}
      </button>
      {info.status === "ready" && <small>{t("version", { version: info.version })}</small>}
      {info.status === "failed" && <small role="alert">{t("coreUnavailable")}</small>}
    </main>
  );
}
