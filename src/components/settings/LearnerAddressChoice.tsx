"use client";

import { useEffect, useState } from "react";
import LearningChoices from "./LearningChoices";
import s from "./LearningControls.module.css";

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
  return (
    <div className={s.question}>
      <h4>{question}</h4>
      <LearningChoices
        columns={3}
        label={question}
        value={address}
        onChange={(value) => void choose(value)}
        options={[
          { value: "feminine", label: en ? "In the feminine" : "Au féminin", description: en ? "For example: ravie, sûre" : "Par exemple : ravie, sûre" },
          { value: "masculine", label: en ? "In the masculine" : "Au masculin", description: en ? "For example: ravi, sûr" : "Par exemple : ravi, sûr" },
          { value: "unset", label: en ? "Don’t specify" : "Sans préciser", description: en ? "Your lines avoid these forms" : "Vos phrases évitent ces formes" },
        ]}
      />
      {failed && (
        <p role="alert" className={s.questionError}>
          {en ? "This choice couldn’t be saved. Try again." : "Ce choix n’a pas pu être enregistré. Réessayez."}
        </p>
      )}
    </div>
  );
}
