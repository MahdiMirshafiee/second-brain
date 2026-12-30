// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from "react";

import { logger } from "../lib/logger";
import { fetchVersion } from "../services/appInfo";

type AppInfoState = { status: "loading" } | { status: "ready"; version: string } | { status: "failed" };

export function useAppInfo(): AppInfoState {
  const [state, setState] = useState<AppInfoState>({ status: "loading" });

  useEffect(() => {
    fetchVersion()
      .then((version) => setState({ status: "ready", version }))
      .catch((error: unknown) => {
        logger.error("app_info failed", error);
        setState({ status: "failed" });
      });
  }, []);

  return state;
}
