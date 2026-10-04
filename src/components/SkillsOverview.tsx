import Link from "next/link";
import { Headphones, BookOpen, PenLine, Mic, ArrowUpRight } from "lucide-react";
export default function SkillsOverview() {
  return (
    <section className="skills-overview">
      {[
        {
          href: "/listening",
          title: "Compréhension orale",
          french: "Écouter",
          description: "Audio, vidéo et quiz de compréhension",
          icon: Headphones,
        },
        {
          href: "/reading",
          title: "Compréhension écrite",
          french: "Lire",
          description: "Textes, sens et lecture attentive",
          icon: BookOpen,
        },
        {
          href: "/writing",
          title: "Expression écrite",
          french: "Écrire",
          description: "Sujets générés et corrections",
          icon: PenLine,
        },
        {
          href: "/speaking",
          title: "Expression orale",
          french: "Parler",
          description: "Vidéos conseillées et routines",
          icon: Mic,
        },
      ].map(({ href, title, french, description, icon: Icon }) => (
        <Link className="skill-tile" key={href} href={href}>
          <div className="row between">
            <Icon size={22} />
            <ArrowUpRight size={15} />
          </div>
          <span className="eyebrow">{french}</span>
          <h3>{title}</h3>
          <p>{description}</p>
        </Link>
      ))}
    </section>
  );
}
