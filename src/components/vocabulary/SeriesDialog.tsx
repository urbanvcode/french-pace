// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import { RowMark } from "@/components/ui/SectionHeading";
import { SeriesIcon, WordIcon, iconSize } from "@/components/ui/icons";
import CardUpdates from "./CardUpdates";
import s from "./SeriesDialog.module.css";

/**
 * A saved series, opened from « Vos séries » or an activity (12.9): the shared Dialog over the page,
 * its words as cards. Closing it goes back to where it was opened from.
 */
export default function SeriesDialog({
  title,
  description,
  number,
  count,
  seriesId,
  closeHref,
  children,
}: {
  title: string;
  description: string;
  number: number;
  count: number;
  seriesId: string;
  closeHref: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const close = () => {
    setOpen(false);
    router.push(closeHref, { scroll: false });
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      size="large"
      closeButton
      scrollBody
      className={s.dialog}
      icon={<RowMark icon={SeriesIcon} tone="vocabulary" size="lg" />}
      title={title}
      description={description}
    >
      <div className={s.bar} data-series-dialog>
        <Badge icon={<SeriesIcon size={iconSize.xs} aria-hidden="true" />}>Série n°{number}</Badge>
        <Badge icon={<WordIcon size={iconSize.xs} aria-hidden="true" />}>{count} mots</Badge>
        <span className={s.refresh}>
          <CardUpdates count={count} seriesId={seriesId} iconOnly />
        </span>
      </div>
      {children}
    </Dialog>
  );
}
