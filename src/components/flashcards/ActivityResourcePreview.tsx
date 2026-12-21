// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, useState } from "react";
import Dialog from "@/components/ui/Dialog";
import { LoadingRow } from "@/components/ui/Progress";
import { RowMark } from "@/components/ui/SectionHeading";
import { LessonIcon } from "@/components/ui/icons";
import s from "./ActivityResourcePreview.module.css";

/**
 * An older grammar lesson, whose page has no in-place version, over the activity: its page in a
 * frame, without the app's menus. Studio lessons open as StudioLessonOverlay instead.
 */
export default function ActivityResourcePreview({
  href,
  title,
  open,
  onClose,
}: {
  href: string;
  title: string;
  open: boolean;
  onClose: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(true);

  function prepareFrame() {
    setLoading(false);
    try {
      const doc = frame.current?.contentDocument;
      if (!doc || doc.getElementById("activity-resource-preview-style")) return;
      const style = doc.createElement("style");
      style.id = "activity-resource-preview-style";
      style.textContent = `
        .app-menu, .compact-menu, .topbar, .footer, [data-shelf], [data-tutor-launcher], [data-tutor-dock], .selection-tutor-action,
        a[href="/grammar#lecons-enregistrees"] { display: none !important; }
        .main { margin: 0 !important; min-height: 100vh !important; padding: 0 !important; }
        .page { max-width: none !important; padding: 0 !important; }
      `;
      doc.head.append(style);
    } catch {
      // The embedded preview stays usable if the browser blocks frame styling.
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="full"
      headRow
      closeButton
      icon={<RowMark icon={LessonIcon} tone="grammar" size="lg" />}
      title={title}
      description="Leçon de grammaire"
    >
      {loading && <LoadingRow>Chargement de la leçon…</LoadingRow>}
      <iframe ref={frame} key={href} title={title} src={href} onLoad={prepareFrame} className={s.frame} data-loading={loading || undefined} />
    </Dialog>
  );
}
