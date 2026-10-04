"use client";

import { useRouter } from "next/navigation";
import InteractiveText from "@/components/vocabulary/InteractiveText";

export default function GrammarInteractiveText({text,className="",clickToOpen=true}:{text:string;className?:string;clickToOpen?:boolean}){
  const router=useRouter();
  return <InteractiveText text={text} className={className} clickToOpen={clickToOpen} onWordClick={(word)=>router.push(`/vocabulary?mode=dictionary&view=collection&q=${encodeURIComponent(word)}`)}/>;
}
