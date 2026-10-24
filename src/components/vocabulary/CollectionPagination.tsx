"use client";
import {
  useEffect,
  useId,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./CollectionPagination.module.css";

export default function CollectionPagination({
  page,
  totalPages,
  count,
  baseHref,
  position = "bottom",
}: {
  page: number;
  totalPages: number;
  count: number;
  baseHref: string;
  position?: "top" | "bottom";
}) {
  const router = useRouter();
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(String(page)),
    [error, setError] = useState("");
  useEffect(() => {
    setValue(String(page));
    setError("");
    try {
      const pending = sessionStorage.getItem("dictionary-page-scroll");
      if (!pending) return;
      const saved = JSON.parse(pending) as { page?: number; y?: number };
      if (saved.page !== page || typeof saved.y !== "number") return;
      // Let the new result grid commit before restoring the previous viewport.
      requestAnimationFrame(() => {
        requestAnimationFrame(() =>
          window.scrollTo({ top: saved.y, behavior: "instant" }),
        );
      });
      window.setTimeout(
        () => sessionStorage.removeItem("dictionary-page-scroll"),
        500,
      );
    } catch {
      sessionStorage.removeItem("dictionary-page-scroll");
    }
  }, [page]);
  function go(next: number) {
    const [path, query = ""] = baseHref.split("?");
    const params = new URLSearchParams(query);
    params.set("page", String(next));
    sessionStorage.setItem(
      "dictionary-page-scroll",
      JSON.stringify({ page: next, y: window.scrollY }),
    );
    startTransition(() => router.push(`${path}?${params}`, { scroll: false }));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = Number(value);
    if (
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(next) ||
      next < 1 ||
      next > totalPages
    ) {
      setError(`Choisissez une page de 1 à ${totalPages}.`);
      return;
    }
    setError("");
    go(next);
  }
  const selected =
    totalPages <= 7
      ? Array.from({ length: totalPages }, (_, i) => i + 1)
      : [
          ...new Set([
            1,
            totalPages,
            ...Array.from({ length: 3 }, (_, i) => page + i - 1).filter(
              (n) => n > 1 && n < totalPages,
            ),
          ]),
        ].sort((a, b) => a - b);
  return (
    <nav
      className={`${s.frame} ${position === "top" ? s.top : ""}`}
      aria-label={`Pagination du dictionnaire · ${position === "top" ? "haut" : "bas"}`}
      aria-busy={pending}
    >
      <span className={s.summary}>
        Page <strong>{page}</strong> sur {totalPages}
        <small>{count} mots</small>
      </span>
      <div className={s.pages}>
        <TooltipButton
          className={s.arrow}
          tooltip="Page précédente"
          aria-label="Page précédente"
          disabled={page <= 1 || pending}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft size={19} />
        </TooltipButton>
        {selected.map((n, i) => (
          <span className={s.item} key={n}>
            {i > 0 && n - selected[i - 1] > 1 && (
              <span className={s.gap} aria-hidden="true">
                …
              </span>
            )}
            <button
              type="button"
              className={`${s.circle} ${n === page ? s.active : ""}`}
              aria-label={`Page ${n}`}
              aria-current={n === page ? "page" : undefined}
              disabled={pending}
              onClick={() => go(n)}
            >
              {n}
            </button>
          </span>
        ))}
        <TooltipButton
          className={s.arrow}
          tooltip="Page suivante"
          aria-label="Page suivante"
          disabled={page >= totalPages || pending}
          onClick={() => go(page + 1)}
        >
          {pending ? (
            <LoaderCircle size={18} className="spin" />
          ) : (
            <ChevronRight size={19} />
          )}
        </TooltipButton>
      </div>
      <form className={s.jump} onSubmit={submit} noValidate>
        <label htmlFor={fieldId}>Page</label>
        <input
          id={fieldId}
          type="text"
          inputMode="numeric"
          aria-label="Aller à la page"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          disabled={pending}
        />
        <span className={s.total}>/ {totalPages}</span>
        <TooltipButton
          type="submit"
          className={s.arrow}
          tooltip="Aller à cette page"
          aria-label="Aller à cette page"
          disabled={pending}
        >
          <ArrowRight size={17} />
        </TooltipButton>
      </form>
      {error && (
        <p id={errorId} className={s.error} role="alert">
          {error}
        </p>
      )}
    </nav>
  );
}
