// SPDX-License-Identifier: GPL-3.0-or-later
import { useTranslation } from "react-i18next";

import { useExplorer } from "./hooks/useExplorer";

function Folder() {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 96" width="116" fill="none">
      <path fill="#185c55" d="M10 23q0-6 6-6h31l11 11h44q6 0 6 6v47H10Z" />
      <g transform="rotate(10 70 40)">
        <rect x="39" y="9" width="56" height="65" rx="5" fill="#bce3d6" />
        <path stroke="#51847d" strokeWidth="3" d="M50 20h30m-30 8h20" />
      </g>
      <g transform="rotate(-7 40 40)">
        <rect x="23" y="24" width="58" height="54" rx="4" fill="white" />
        <path stroke="#9ebbb6" strokeWidth="3" d="M32 34h33m-33 8h23" />
      </g>
      <path fill="#279582" d="M6 48q-1-6 5-6h35l9 7h54q6 0 5 6l-6 27q-1 5-7 5H19q-6 0-7-6Z" />
      <path stroke="white" strokeWidth="3" strokeLinecap="round" d="M51 67h18" />
    </svg>
  );
}

export function Explorer() {
  const { t } = useTranslation("explorer");
  const vault = useExplorer();
  const open = (
    <button className="open" aria-disabled={vault.busy} onClick={vault.open}>
      {t(vault.paths ? "change" : "open")}
    </button>
  );

  return (
    <section className={vault.paths ? "explorer" : "welcome"}>
      {!vault.paths ? (
        <>
          <Folder />
          <h1>{t("start")}</h1>
          <p>{t("summary")}</p>
          {open}
        </>
      ) : (
        <>
          <div className="toolbar">
            <h1 id="notes">{t("notes")}</h1>
            {open}
          </div>
          <form onSubmit={(event) => { event.preventDefault(); void vault.create(); }}>
            <label htmlFor="note-name">{t("name")}</label>
            <div className="entry">
              <input autoFocus id="note-name" dir={vault.name ? "auto" : undefined} aria-describedby="hint" placeholder={t("placeholder")}
                value={vault.name} readOnly={vault.busy} onChange={(e) => vault.setName(e.target.value)} />
              <button aria-disabled={vault.busy}>{t("create")}</button>
            </div>
            <small id="hint">{t("hint")}</small>
          </form>
        </>
      )}
      {vault.busy && <p role="status">{t("loading")}</p>}
      {vault.error && <p role="alert">{t(vault.error)}</p>}
      {vault.paths && !vault.paths.length && !vault.busy && <p role="status">{t("empty")}</p>}
      {vault.paths && vault.paths.length > 0 && (
        <fieldset aria-labelledby="notes" disabled={vault.busy}>
          {vault.paths.map((path) => {
            const parts = path.split("/");
            const file = parts.pop();
            return (
              <label className="note" key={path}>
                <input type="radio" name="note" autoFocus={vault.selected === path} checked={vault.selected === path}
                  value={path} onChange={() => vault.setSelected(path)} />
                <span>
                  <bdi dir="ltr">{file}</bdi>
                  {parts.length > 0 && <small dir="ltr">
                    {parts.map((part, index) => (
                      <span key={index}>{index > 0 && " / "}<bdi>{part}</bdi></span>
                    ))}
                  </small>}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
    </section>
  );
}
