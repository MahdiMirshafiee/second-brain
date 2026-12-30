// SPDX-License-Identifier: GPL-3.0-or-later
import { Component, type ReactNode } from "react";

import i18n from "./i18n";
import { logger } from "./lib/logger";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    logger.error("render failed", error);
  }

  render() {
    return this.state.failed ? <p role="alert">{i18n.t("crashed")}</p> : this.props.children;
  }
}
