// SPDX-License-Identifier: GPL-3.0-or-later
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import { logger } from "../lib/logger";
import { directionOf } from "./direction";
import en from "./locales/en/common.json";
import enExplorer from "./locales/en/explorer.json";
import fa from "./locales/fa/common.json";
import faExplorer from "./locales/fa/explorer.json";

const apply = (language: string) => {
  document.documentElement.lang = language;
  document.documentElement.dir = directionOf(language);
};
i18n.on("languageChanged", apply);

i18n
  .use(initReactI18next)
  .init({
    lng: "fa",
    fallbackLng: "en",
    defaultNS: "common",
    resources: { fa: { common: fa, explorer: faExplorer }, en: { common: en, explorer: enExplorer } },
    interpolation: { escapeValue: false },
  })
  .catch((error: unknown) => logger.error("i18n init failed", error));

export default i18n;
