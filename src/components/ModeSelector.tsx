import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export default function ModeSelector({ modes, active, basePath }: { modes: { id:string; title:string; text:string; icon:LucideIcon; badge?:string }[]; active:string; basePath:string }) {
  return <div className="mode-selector">{modes.map(({id,title,text,icon:Icon,badge}) => <Link href={`${basePath}?mode=${id}`} className={active === id ? "active" : ""} key={id}><span className="mode-icon"><Icon size={18}/></span><span><b>{title}</b><small>{text}</small></span>{badge && <em>{badge}</em>}</Link>)}</div>;
}
