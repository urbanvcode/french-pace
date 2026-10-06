import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty">
      <h1>Cette leçon est introuvable.</h1>
      <p>It may have been removed, or the link is incomplete.</p>
      <Link href="/lessons" className="button primary">
        Back to your lessons
      </Link>
    </div>
  );
}
