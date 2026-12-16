// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect } from "react";

export default function DevIndicatorToggle() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const style = document.createElement("style");
    style.id = "frenchprep-dev-indicator-visibility";
    style.textContent = `
      html:not([data-show-next-tools]) nextjs-portal { display: none !important; }
    `;
    document.head.append(style);

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (
        event.key !== "." ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        editing
      ) {
        return;
      }
      document.documentElement.toggleAttribute("data-show-next-tools");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      style.remove();
      document.documentElement.removeAttribute("data-show-next-tools");
    };
  }, []);

  return null;
}
