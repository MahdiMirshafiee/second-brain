// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { invoke } from "@tauri-apps/api/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { Explorer } from "./Explorer";
import i18n from "./i18n";
import en from "./i18n/locales/en/explorer.json";
import fa from "./i18n/locales/fa/explorer.json";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const ipc = vi.mocked(invoke);
const host = document.createElement("div");
document.body.append(host);
const root = createRoot(host);
const click = (query: string) => act(async () => host.querySelector<HTMLElement>(query)!.click());

afterEach(async () => {
  await act(async () => root.render(null));
  vi.unstubAllGlobals();
  ipc.mockReset();
});

it.each([["fa", "rtl", fa], ["en", "ltr", en]] as const)(
  "preserves selection through cancellation and collisions in %s",
  async (language, direction, labels) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await i18n.changeLanguage(language);
    await act(async () => root.render(<Explorer />));
    expect(document.documentElement.dir).toBe(direction);
    expect(host.textContent).toContain(labels.open);
    const paths = ["کار/طرح.md", "خانه/طرح.md"];
    ipc.mockResolvedValueOnce(true).mockResolvedValueOnce(paths);
    await click(".open");
    await click('input[value="کار/طرح.md"]');
    const selected = () => host.querySelector<HTMLInputElement>(":checked")?.value;
    ipc.mockResolvedValueOnce(false);
    await click(".open");
    expect(selected()).toBe(paths[0]);

    const input = host.querySelector<HTMLInputElement>("#note-name")!;
    const setName = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setName.call(input, "کار/ایده");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    ipc.mockRejectedValueOnce({ code: "alreadyExists" });
    await click("form button");
    expect(host.textContent).toContain(labels.alreadyExists);
    expect(selected()).toBe(paths[0]);
    ipc.mockResolvedValueOnce("revision");
    await click("form button");
    expect(ipc).toHaveBeenLastCalledWith("create_note", { path: "کار/ایده.md", markdown: "" });
    expect(selected()).toBe("کار/ایده.md");

    ipc.mockResolvedValueOnce(true).mockResolvedValueOnce([]);
    await click(".open");
    expect(host.textContent).toContain(labels.empty);
    expect(selected()).toBeUndefined();
  },
);

it("reports loading and clears stale notes when listing a new vault fails", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  await i18n.changeLanguage("en");
  await act(async () => root.render(<Explorer />));
  ipc.mockResolvedValueOnce(true).mockResolvedValueOnce(["old.md"]);
  await click(".open");
  let reject!: (reason: unknown) => void;
  const listing = new Promise<string[]>((_, fail) => { reject = fail; });
  ipc.mockResolvedValueOnce(true).mockReturnValueOnce(listing);
  await click(".open");
  expect(host.textContent).toContain(en.loading);
  expect(host.textContent).not.toContain("old.md");
  await act(async () => reject({ code: "permissionDenied" }));
  expect(host.textContent).toContain(en.permissionDenied);
  expect(host.querySelector("form")).toBeNull();
});
