"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Filter, ChevronDown, Grid2X2, List } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./DictionaryCollection.module.css";
export default function DictionaryControls({
  children,
  layout,
  activeFilters,
  cardsOnly = false,
}: {
  cardsOnly?: boolean;
  children: ReactNode;
  layout: "cards" | "table";
  activeFilters: number;
}) {
  const router = useRouter(),
    id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(localStorage.getItem("frenchprep:dictionary-controls") === "open");
  }, []);
  function setLayout(value: "cards" | "table") {
    const query = new URLSearchParams(window.location.search);
    query.set("layout", value);
    query.delete("open");
    router.push(`/vocabulary?${query}`, { scroll: false });
  }
  return (
    <section className={s.controls} aria-label="Organisation du dictionnaire">
      <div className={s.toolbar}>
        <button
          className={s.filterToggle}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen(!open);
            localStorage.setItem(
              "frenchprep:dictionary-controls",
              open ? "closed" : "open",
            );
          }}
        >
          <Filter size={17} />
          <strong>Filtres et tri</strong>
          <small>
            {activeFilters
              ? `${activeFilters} filtre${activeFilters > 1 ? "s" : ""} actif${activeFilters > 1 ? "s" : ""}`
              : "Catégorie, thème, progression…"}
          </small>
          <ChevronDown size={17} className={open ? s.rotated : ""} />
        </button>
        {!cardsOnly && (
          <div
            className={s.views}
            role="group"
            aria-label="Affichage de la collection"
          >
            <TooltipButton
              tooltip="Vue en fiches"
              aria-label="Vue en fiches"
              aria-pressed={layout === "cards"}
              className={layout === "cards" ? s.activeView : ""}
              onClick={() => setLayout("cards")}
            >
              <Grid2X2 size={17} />
            </TooltipButton>
            <TooltipButton
              tooltip="Vue en liste"
              aria-label="Vue en liste"
              aria-pressed={layout === "table"}
              className={layout === "table" ? s.activeView : ""}
              onClick={() => setLayout("table")}
            >
              <List size={18} />
            </TooltipButton>
          </div>
        )}
      </div>
      <div
        id={id}
        className={`${s.drawer} ${open ? s.drawerOpen : ""}`}
        aria-hidden={!open}
        inert={!open}
      >
        <div className={s.drawerInner}>{children}</div>
      </div>
    </section>
  );
}
