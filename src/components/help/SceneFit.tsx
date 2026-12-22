// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useLayoutEffect, useRef } from "react";
import GuideScene from "./GuideScene";
import type { HelpLang } from "@/lib/help-content";
import type { Guide } from "@/lib/help-guides";
import { toneOf } from "./families";
import s from "./Help.module.css";

/** A guide's scene drawn at one size and scaled whole into its frame, so nothing in it is ever cut. */
export default function SceneFit({ guide, lang, take = 0, className = "" }: { guide: Guide; lang: HelpLang; take?: number; className?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const box = frame.current;
      const scene = inner.current;
      if (!box || !scene) return;
      const scale = Math.min(box.clientWidth / scene.offsetWidth, box.clientHeight / scene.offsetHeight, 1.15);
      scene.style.transform = `translate(-50%, -50%) scale(${scale})`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(frame.current!);
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={frame} className={`${s.frame} ${className}`} style={toneOf(guide.tone)} inert>
      <div ref={inner}>
        <GuideScene key={`${guide.slug}${take}`} slug={guide.slug} tone={guide.tone} lang={lang} bare />
      </div>
    </div>
  );
}
