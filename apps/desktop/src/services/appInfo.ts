// SPDX-License-Identifier: GPL-3.0-or-later
import { invoke } from "@tauri-apps/api/core";

export async function fetchVersion(): Promise<string> {
  const info = await invoke<{ version?: unknown }>("app_info");
  if (typeof info.version !== "string") throw new Error("invalid app_info response");
  return info.version;
}
