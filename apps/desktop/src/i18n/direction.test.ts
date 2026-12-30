// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";

import en from "./locales/en/common.json";
import fa from "./locales/fa/common.json";
import { directionOf } from "./direction";

describe("i18n", () => {
  it("maps language to direction", () => {
    expect(directionOf("fa")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
  });

  it("has the same keys in fa and en", () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
