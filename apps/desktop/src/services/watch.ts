// SPDX-License-Identifier: GPL-3.0-or-later
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { logger } from "../lib/logger";
import { isNotePath, type VaultChange } from "./vault";

function valid(value: unknown): value is VaultChange {
  if (!value || typeof value !== "object" || !("kind" in value)) return false;
  if (value.kind === "renamed") {
    return "from" in value && "to" in value && isNotePath(value.from) && isNotePath(value.to);
  }
  return (value.kind === "created" || value.kind === "modified" || value.kind === "deleted") &&
    "path" in value && isNotePath(value.path);
}

export function watchVault(receive: (change: VaultChange) => void, fail: () => void) {
  if (!isTauri()) return;
  let disposed = false;
  const subscription = listen<unknown>("vault-change", ({ payload }) => {
    if (disposed) return;
    if (valid(payload)) receive(payload);
    else fail();
  }, { target: { kind: "WebviewWindow", label: "main" } }).catch(() => {
    logger.error("Vault subscription failed", "io");
    if (!disposed) fail();
  });
  return () => {
    disposed = true;
    void subscription.then((stop) => stop?.());
  };
}
