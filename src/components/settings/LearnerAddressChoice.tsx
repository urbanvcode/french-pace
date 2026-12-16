// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";

type Address = "feminine" | "masculine" | "unset";

const endpoint = "/api/settings/learner-address";

/** One question: how the learner's model lines in speaking activities speak of them. It lives
 * in the database, because the server writes those lines. Unset keeps lines that avoid it. */
export default function LearnerAddressChoice({ en }: { en: boolean }) {
  const [address, setAddress] = useState<Address>("unset");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void fetch(endpoint, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((saved: { address: "feminine" | "masculine" | null } | null) => {
        if (active && saved) setAddress(saved.address ?? "unset");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function choose(next: string) {
    const previous = address;
    setAddress(next as Address);
    setFailed(false);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: next === "unset" ? null : next }),
      });
      if (!response.ok) throw new Error();
    } catch {
      setAddress(previous);
      setFailed(true);
    }
  }
  const question = en ? "In speaking activities, how do you speak of yourself?" : "Dans les activités d’oral, comment parlez-vous de vous ?";
  const examples = {
    feminine: en ? "For example: ravie, sûre" : "Par exemple : ravie, sûre",
    masculine: en ? "For example: ravi, sûr" : "Par exemple : ravi, sûr",
    unset: en ? "Your lines avoid these forms" : "Vos phrases évitent ces formes",
  };
  return (
    <SettingRow
      label={question}
      meta={
        failed ? (
          <span role="alert">
            {en ? "This choice couldn’t be saved. Try again." : "Ce choix n’a pas pu être enregistré. Réessayez."}
          </span>
        ) : (
          examples[address]
        )
      }
      control={
        <Tabs
          label={question}
          value={address}
          onChange={(value: Address) => void choose(value)}
          items={[
            { id: "feminine", label: en ? "Feminine" : "Au féminin" },
            { id: "masculine", label: en ? "Masculine" : "Au masculin" },
            { id: "unset", label: en ? "Don’t specify" : "Sans préciser" },
          ]}
        />
      }
    />
  );
}
