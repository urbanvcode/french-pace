"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty">
      <h2>Impossible de charger cette page.</h2>
      <p>Check that the local database is initialized, then try again.</p>
      <button className="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
