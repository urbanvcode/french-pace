import Link from "next/link";
import { ArrowRight, BookOpen, CalendarCheck, CheckCircle2, Clock3, FilePenLine, Layers, Languages, MessageCircle, Mic, Plus, RotateCcw, Sparkles, SpellCheck, type LucideIcon } from "lucide-react";
import type { DashboardSummary, HomeActivity } from "@/lib/dashboard-summary";
import TodayPlanCard from "@/components/dashboard/TodayPlanCard";

const activityIcons: Record<HomeActivity["kind"], LucideIcon> = {
  revision: Layers,
  conversation: MessageCircle,
  quiz: BookOpen,
  writing: FilePenLine,
  speaking: Mic,
};

function formatActivityDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

export default function Dashboard({ data }: { data: DashboardSummary }) {
  const today = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" }).format(new Date());

  return <div className="home-dashboard">
    <header className="home-dashboard-header">
      <div><span className="eyebrow">VOTRE ESPACE D’APPRENTISSAGE</span><h1>{greeting()} !</h1><p>{today} · Voici où reprendre votre français aujourd’hui.</p></div>
      <Link href="/new" className="button primary home-create-button"><Plus size={17} /> Nouvelle activité</Link>
    </header>

    <section className="home-stat-strip" aria-label="Votre activité">
      <Link href="/flashcards" className="home-stat home-stat-due"><span><Clock3 size={17} /></span><div><strong>{data.dueWords}</strong><small>{data.dueWords === 1 ? "mot à revoir" : "mots à revoir"}</small></div><ArrowRight size={15} /></Link>
      <div className="home-stat"><span><CheckCircle2 size={17} /></span><div><strong>{data.completedThisWeek}</strong><small>activités terminées · 7 derniers jours</small></div></div>
      <Link href="/vocabulary" className="home-stat"><span><Languages size={17} /></span><div><strong>{data.savedWords}</strong><small>mots enregistrés</small></div><ArrowRight size={15} /></Link>
    </section>

    <div className="home-focus-grid">
      <section className="home-panel home-resume-panel">
        <div className="home-section-heading"><div><span className="eyebrow">REPRENDRE</span><h2>Votre apprentissage en cours</h2></div><RotateCcw size={17} /></div>
        {data.resumable.length ? <div className="home-resume-list">{data.resumable.map((item) => {
          const Icon = item.kind === "revision" ? Layers : MessageCircle;
          return <article className="home-resume-item" key={`${item.kind}-${item.id}`}><span className="home-action-icon"><Icon size={18} /></span><div className="home-resume-copy"><b>{item.title}</b><small>{item.description}</small><span>Mis à jour le {formatActivityDate(item.updatedAt)}</span></div><Link href={item.href} className="button primary small">Reprendre <ArrowRight size={14} /></Link></article>;
        })}</div> : <div className="home-empty-resume"><span><CheckCircle2 size={19} /></span><div><b>Aucune séance en attente</b><p>Vos séances interrompues de révision et de Daily French apparaîtront ici.</p></div></div>}
      </section>

      <TodayPlanCard initialPlan={data.plan} />
    </div>

    <div className="home-action-grid">
      <section className="home-review-card">
        <div className="home-review-top"><span><Layers size={17} /></span><span className="home-review-count">{data.dueWords} {data.dueWords === 1 ? "mot" : "mots"}</span></div>
        <div><span className="eyebrow">RÉVISION DU JOUR</span><h2>{data.dueWords ? "Consolidez ce que vous avez appris" : "Votre vocabulaire est à jour"}</h2><p>{data.dueWords ? "Les mots arrivés à leur date de révision vous attendent." : data.savedWords ? "Aucun mot enregistré n’est dû pour le moment. Vous pouvez tout de même vous entraîner." : "Enregistrez vos premiers mots pour construire votre collection."}</p></div>
        <Link href={data.dueWords ? "/flashcards" : "/vocabulary"} className="button primary">{data.dueWords ? "Commencer la révision" : data.savedWords ? "Explorer le vocabulaire" : "Découvrir le vocabulaire"}<ArrowRight size={15} /></Link>
      </section>
      <section className="home-panel home-start-panel">
        <div className="home-section-heading"><div><span className="eyebrow">À VOUS DE CHOISIR</span><h2>Que voulez-vous travailler ?</h2></div><Sparkles size={17} /></div>
        <div className="home-start-links">
          <Link href="/vocabulary"><span><Languages size={17} /></span><div><b>Vocabulaire</b><small>Découvrir, enregistrer ou pratiquer</small></div><ArrowRight size={14} /></Link>
          <Link href="/grammar"><span><SpellCheck size={17} /></span><div><b>Grammaire</b><small>Choisir une notion et s’entraîner</small></div><ArrowRight size={14} /></Link>
          <Link href="/new"><span><Plus size={17} /></span><div><b>Créer une leçon</b><small>Partir d’un texte, d’un audio ou d’une idée</small></div><ArrowRight size={14} /></Link>
        </div>
      </section>
    </div>

    <section className="home-panel home-recent-panel">
      <div className="home-section-heading"><div><span className="eyebrow">VOTRE PARCOURS RÉCENT</span><h2>Activités enregistrées</h2><p>Résultats et activités issus de vos séances sauvegardées.</p></div><Link href="/lessons" className="home-text-link">Mes leçons <ArrowRight size={14} /></Link></div>
      {data.recent.length ? <div className="home-recent-list">{data.recent.map((item) => {
        const Icon = activityIcons[item.kind];
        return <Link href={item.href} className="home-recent-item" key={item.id}><span className={`home-action-icon recent-${item.kind}`}><Icon size={17} /></span><span className="home-recent-copy"><small>{item.label}</small><b>{item.title}</b><span>{item.detail}</span></span><time dateTime={item.occurredAt}>{formatActivityDate(item.occurredAt)}</time><ArrowRight size={15} /></Link>;
      })}</div> : <div className="home-empty-recent"><BookOpen size={19} /><div><b>Votre activité apparaîtra ici</b><p>Les révisions, conversations, quiz et productions enregistrés seront regroupés dans cette liste.</p></div></div>}
    </section>

    <footer className="home-planner-footer"><CalendarCheck size={16} /><span>Votre calendrier, vos objectifs et votre régularité se trouvent dans Planifier.</span><Link href="/schedule">Ouvrir Planifier <ArrowRight size={13} /></Link></footer>
  </div>;
}
