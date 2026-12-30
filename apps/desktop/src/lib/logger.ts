// SPDX-License-Identifier: GPL-3.0-or-later
/** The only place allowed to use `console`. Never pass note content or secrets. */
export const logger = {
  info: (message: string) => console.info(message),
  error: (message: string, error: unknown) => console.error(message, error),
};
