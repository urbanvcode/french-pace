"use client";

import { useContext } from "react";
import { MarkLook } from "@/components/ui/ActivityMarks";
import ShelfLottie from "./ShelfLottie";
import s from "./marks.module.css";

/**
 * The tutor's mark as U.3 is making it, held still, to judge the three beside it. Its file is a copy
 * of U.3's, under another name so the two branches can't collide. Both go at stage 2.
 */
export default function Bulle() {
  const lottie = useContext(MarkLook) === "lottie";
  if (lottie)
    return (
      <span className={`${s.mark} ${s.verre}`} data-tutor-mark>
        <ShelfLottie path="/animations/shelf-sample-bulle.json" className={s.art} rest={60} />
      </span>
    );
  return (
    <span className={s.tutorDrawn} data-tutor-mark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.5c-4.9 0-8.5 3.3-8.5 7.6 0 2.2 1 4.2 2.6 5.6L5.3 20.5l4.2-1.8c.8.2 1.6.3 2.5.3 4.9 0 8.5-3.3 8.5-7.9s-3.6-7.6-8.5-7.6Z" />
        {[8, 12, 16].map((x) => (
          <circle key={x} cx={x} cy="11.2" r="1.25" />
        ))}
      </svg>
    </span>
  );
}
