// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ReactNode } from "react";
import PageWash from "./PageWash";
import Surface from "./Surface";
import t from "./Type.module.css";
import s from "./PageNotice.module.css";

/**
 * A whole page with one short message (12.18): the 404, the error page, a page that is opening.
 * The flag wash, one glass panel, a title, a sentence or two and the ways on. Nothing technical.
 */
export default function PageNotice({
  title,
  children,
  actions,
  role,
  page,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  role?: "alert" | "status";
  /** Names the page for tests and styles, as `data-page`. */
  page: string;
}) {
  return (
    <div className={s.page} data-page={page}>
      <PageWash />
      <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} role={role}>
        <h1 className={t.pageTitle}>{title}</h1>
        {children && <div className={s.copy}>{children}</div>}
        {actions && <div className={s.actions}>{actions}</div>}
      </Surface>
    </div>
  );
}
