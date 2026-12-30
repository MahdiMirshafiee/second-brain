// SPDX-License-Identifier: GPL-3.0-or-later
export const directionOf = (language: string): "rtl" | "ltr" => (language.startsWith("fa") ? "rtl" : "ltr");
