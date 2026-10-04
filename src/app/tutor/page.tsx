import TutorChatView from "@/components/tutor/TutorChatView";

export const metadata = {
  title: "Tuteur IA Personnel · FrenchPrep",
  description:
    "Votre entraîneur d'élite pour la conversation, la correction et la préparation aux examens de français.",
};

export default function TutorPage() {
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
