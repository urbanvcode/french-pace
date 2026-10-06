"use client";

import { Cpu, Gauge, Settings2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Hardware = { available: boolean; device: string; name?: string; memoryTotalMB?: number; memoryUsedMB?: number; utilization?: number };

export default function SpeechHardwareStatus() {
  const [hardware, setHardware] = useState<Hardware | null>(null);
  useEffect(() => { fetch("/api/audio/hardware").then((response)=>response.json()).then(setHardware).catch(()=>setHardware({available:false,device:"cpu"})); }, []);
  return <div className="speech-hardware-status">
    <div className="speech-hardware-title"><span><Cpu size={16}/></span><div><small>RECONNAISSANCE VOCALE</small><strong>{hardware ? hardware.available ? "Accélération GPU disponible" : "Traitement sur processeur" : "Vérification du matériel…"}</strong></div><i className={hardware?.available ? "ready" : ""}>{hardware?.available ? "CUDA" : hardware ? "CPU" : "…"}</i></div>
    {hardware?.available ? <><p>{hardware.name}</p><div className="speech-hardware-metrics"><span><Gauge size={13}/> Charge actuelle <b>{hardware.utilization}%</b></span><span>VRAM <b>{Math.round((hardware.memoryUsedMB||0)/1024)} / {Math.round((hardware.memoryTotalMB||0)/1024)} Go</b></span></div></> : <p>La latence inclut le chargement du modèle lors de la première transcription.</p>}
    <Link href="/settings"><Settings2 size={13}/> Régler la voix et la transcription</Link>
  </div>;
}
