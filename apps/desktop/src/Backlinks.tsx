// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { linkGraph, type LinkGraph, type NotePath } from "./services/vault";

type Props = {
  paths: NotePath[];
  target: NotePath;
  select: (path: NotePath) => void;
};

function useBacklinks(paths: NotePath[], target: NotePath) {
  const [snapshot, setSnapshot] = useState<{ paths: NotePath[]; graph: LinkGraph | null }>();

  // The explorer replaces paths on every watcher refresh, including content-only edits.
  useEffect(() => {
    let cancelled = false;
    void linkGraph().then(
      (graph) => { if (!cancelled) setSnapshot({ paths, graph }); },
      () => { if (!cancelled) setSnapshot({ paths, graph: null }); },
    );
    return () => { cancelled = true; };
  }, [paths]);

  return useMemo(() => {
    if (snapshot?.paths !== paths) return undefined;
    if (!snapshot.graph) return null;
    const sources = new Set<NotePath>();
    for (const link of snapshot.graph.links) {
      if (link.status === "resolved" && link.target === target && link.source !== target) {
        sources.add(link.source);
      }
    }
    return [...sources];
  }, [snapshot, paths, target]);
}

export function Backlinks({ paths, target, select }: Props) {
  const { t } = useTranslation("explorer");
  const sources = useBacklinks(paths, target);
  return (
    <section className="backlinks" aria-labelledby="backlinks">
      <h2 id="backlinks">{t("backlinks")}</h2>
      {sources === undefined ? <p role="status">{t("loading")}</p>
        : sources === null ? <p role="alert">{t("backlinksFailed")}</p>
        : !sources.length ? <p>{t("backlinksEmpty")}</p>
        : <ul>{sources.map((path) => (
          <li key={path}>
            <button onClick={() => select(path)}><bdi dir="ltr">{path}</bdi></button>
          </li>
        ))}</ul>}
    </section>
  );
}
