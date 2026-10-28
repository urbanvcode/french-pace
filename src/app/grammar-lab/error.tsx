"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section role="alert">
      <h1>Ce parcours n’a pas pu s’ouvrir.</h1>
      <p>Vos leçons et vos réponses sont conservées.</p>
      <button className="button" onClick={reset}>
        Réessayer
      </button>
    </section>
  );
}
