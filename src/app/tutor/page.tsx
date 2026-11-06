import TutorChatView from "@/components/tutor/TutorChatView";
import NewTutorPage from "@/components/tutor/TutorPage";
import { newTutorLive } from "@/lib/tutor/live";

export const metadata = {
  title: "Tuteur IA · FrenchPrep",
  description: "Votre tuteur pour la conversation, la correction et la préparation aux examens de français.",
};

export default function TutorPage() {
  if (newTutorLive()) return <NewTutorPage />;
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">CONVERSATION & PRATIQUE GUIDÉE</span>
        <h1>Tuteur IA Personnel</h1>
        <p className="muted">
          Votre entraîneur d'élite pour la conversation, la correction et la préparation aux examens.
        </p>
      </div>

      <TutorChatView />
    </>
  );
}
