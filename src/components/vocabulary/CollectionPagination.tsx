// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  useEffect,
  useId,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import {
  ContinueIcon,
  LoadingIcon,
  NextIcon,
  PreviousIcon,
  iconSize,
} from "@/components/ui/icons";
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
      <span className={`${t.meta} ${s.summary}`}>
        Page <strong>{page}</strong> sur {totalPages} · {count} mots
      </span>
      <ControlGroup className={s.pages} aria-label="Pages">
        <ControlButton
          variant="icon"
          tooltip="Page précédente"
          disabled={page <= 1 || pending}
          onClick={() => go(page - 1)}
        >
          <PreviousIcon size={iconSize.md} />
        </ControlButton>
        {selected.map((n, i) => (
          <span className={s.item} key={n}>
            {i > 0 && n - selected[i - 1] > 1 && (
              <span className={s.gap} aria-hidden="true">
                …
              </span>
            )}
            <SurfaceButton
              className={`${s.circle} ${n === page ? s.active : ""}`}
              aria-label={`Page ${n}`}
              aria-current={n === page ? "page" : undefined}
              disabled={pending}
              onClick={() => go(n)}
            >
              {n}
            </SurfaceButton>
          </span>
        ))}
        <ControlButton
          variant="icon"
          tooltip="Page suivante"
          disabled={page >= totalPages || pending}
          onClick={() => go(page + 1)}
        >
          {pending ? (
            <LoadingIcon size={iconSize.md} className="motion-turn" />
          ) : (
            <NextIcon size={iconSize.md} />
          )}
        </ControlButton>
      </ControlGroup>
      <form className={s.jump} onSubmit={submit} noValidate>
        <TextField
          id={fieldId}
          label={<span className={s.jumpLabel}>Page</span>}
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
          className={s.field}
          end={
            <>
              <span className={`${t.meta} ${s.total}`}>/ {totalPages}</span>
              <ControlButton
                type="submit"
                variant="icon"
                size="inline"
                tooltip="Aller à cette page"
                disabled={pending}
              >
                <ContinueIcon size={iconSize.sm} />
              </ControlButton>
            </>
          }
        />
      </form>
      {error && (
        <p id={errorId} className={`${t.meta} ${s.error}`} role="alert">
          {error}
        </p>
      )}
    </nav>
  );
}
