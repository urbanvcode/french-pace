// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import Toggle from "@/components/ui/Toggle";
import { AddIcon, DeleteIcon, FreeFrenchIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { FREE_KIND_LABELS, freeKinds, type FreeKind, type FreeSource } from "@/lib/free-french";
import s from "./FreeFrenchSources.module.css";

const endpoint = "/api/free-french/sources";
const TYPE_LABELS: Record<FreeSource["type"], string> = {
  rfi: "RFI",
  rss: "Flux RSS",
  youtube: "Chaîne YouTube",
  link: "Page",
  app: "Dans l’app",
};
/** What a pasted address is: a YouTube channel, a feed, or a page to open as it is. */
function typeOf(url: string): FreeSource["type"] {
  if (/youtube\.com\/(@|channel\/|c\/|user\/)|youtube\.com\/feeds/.test(url)) return "youtube";
  if (/(\.rss|\.xml|\/feed|\/rss|podcast)/i.test(url)) return "rss";
  if (url.startsWith("/")) return "app";
  return "link";
}

/**
 * « Français libre » sources (30 Nov 2026), in Réglages › Apprentissage: where the day's options come
 * from. Each can be switched off or removed; a podcast feed, a YouTube channel or any page can be added.
 */
export default function FreeFrenchSources({ en }: { en: boolean }) {
  const [sources, setSources] = useState<FreeSource[]>([]);
  const [defaults, setDefaults] = useState<FreeSource[]>([]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState<FreeKind>("listen");
  const [error, setError] = useState("");
  useEffect(() => {
    void fetch(endpoint, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { sources: FreeSource[]; defaults: FreeSource[] } | null) => {
        if (!data) return;
        setSources(data.sources);
        setDefaults(data.defaults);
      })
      .catch(() => {});
  }, []);
  async function save(next: FreeSource[]) {
    const previous = sources;
    setSources(next);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sources: next }),
      });
      if (!response.ok) throw new Error();
    } catch {
      setSources(previous);
      setError(en ? "The sources couldn’t be saved. Try again." : "Les sources n’ont pas pu être enregistrées. Réessayez.");
    }
  }
  function add() {
    const address = url.trim();
    const label = name.trim();
    if (!label || !address) return;
    if (!address.startsWith("/") && !/^https?:\/\//.test(address)) {
      setError(en ? "Paste a full address, starting with https://" : "Collez une adresse complète, qui commence par https://");
      return;
    }
    const id = `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "source"}-${Date.now().toString(36)}`;
    void save([...sources, { id, name: label, kind, type: typeOf(address), url: address, enabled: true }]);
    setName("");
    setUrl("");
  }
  return (
    <SettingsPanel
      icon={<FreeFrenchIcon size={iconSize.md} />}
      title={en ? "Free French sources" : "Sources du Français libre"}
      meta={
        en
          ? "Where each day’s suggestions come from, outside your programme."
          : "D’où viennent les suggestions du jour, hors programme."
      }
      actions={
        <ControlButton
          variant="icon"
          tooltip={en ? "Restore the starting sources" : "Rétablir les sources de départ"}
          onClick={() => void save(defaults)}
        >
          <RestartIcon size={iconSize.md} />
        </ControlButton>
      }
      data-part="free-french-sources"
    >
      {sources.map((source) => (
        <SettingRow
          key={source.id}
          label={source.name}
          meta={`${FREE_KIND_LABELS[source.kind]} · ${TYPE_LABELS[source.type]}${source.level ? ` · ${source.level}` : ""}`}
          control={
            <span className={s.controls}>
              <Toggle
                label={en ? "On" : "Active"}
                checked={source.enabled}
                onChange={(e) => void save(sources.map((item) => (item.id === source.id ? { ...item, enabled: e.target.checked } : item)))}
              />
              <ControlButton
                variant="icon"
                danger
                tooltip={en ? `Remove ${source.name}` : `Retirer ${source.name}`}
                onClick={() => void save(sources.filter((item) => item.id !== source.id))}
              >
                <DeleteIcon size={iconSize.md} />
              </ControlButton>
            </span>
          }
        />
      ))}
      <SettingRow
        stack
        label={en ? "Add a source" : "Ajouter une source"}
        meta={
          error ? (
            <span role="alert">{error}</span>
          ) : en ? (
            "A podcast feed, a YouTube channel (https://www.youtube.com/@name) or any page."
          ) : (
            "Un flux de podcast, une chaîne YouTube (https://www.youtube.com/@nom) ou n’importe quelle page."
          )
        }
        control={
          <div className={s.add}>
            <Tabs
              label={en ? "Kind" : "Type de pratique"}
              value={kind}
              onChange={(next: FreeKind) => setKind(next)}
              items={freeKinds.map((k) => ({ id: k, label: FREE_KIND_LABELS[k] }))}
            />
            <TextField label={en ? "Name" : "Nom"} value={name} onChange={(e) => setName(e.target.value)} placeholder="Coffee Break French" />
            <TextField label={en ? "Address" : "Adresse"} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            <div>
              <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} disabled={!name.trim() || !url.trim()} onClick={add}>
                {en ? "Add" : "Ajouter"}
              </ControlButton>
            </div>
          </div>
        }
      />
    </SettingsPanel>
  );
}
