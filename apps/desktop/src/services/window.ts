// SPDX-License-Identifier: GPL-3.0-or-later
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { logger } from "../lib/logger";

export function watchClose(canLeave: () => boolean | Promise<boolean>, onError: () => void) {
  if (!isTauri()) return () => {};
  let disposed = false;
  const subscription = getCurrentWindow().onCloseRequested(async (event) => {
    if (disposed || !(await canLeave())) event.preventDefault();
  }).catch(() => {
    logger.error("Could not register window close handler", "io");
    onError();
  });
  return () => {
    disposed = true;
    void subscription.then((unlisten) => unlisten?.());
  };
}
