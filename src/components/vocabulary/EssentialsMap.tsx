// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PlaceIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";

const french = (text: string) => <InteractiveText text={text} className="" />;

/** The simplified neighbourhood of the position notion, beside its lesson and its questions. */
export default function NeighborhoodMap() {
  return <section className="essentials-map-panel" aria-label="Plan simplifié du quartier"><div><PlaceIcon size={iconSize.sm} aria-hidden="true" /><b>{french("Repères dans le quartier")}</b><small>{french("Observez la position des lieux.")}</small></div><div className="essentials-map-grid"><span className="map-home">🏠<small>{french("Maison")}</small></span><span className="map-bank">🏦<small>{french("Banque")}</small></span><span className="map-park">🌳<small>{french("Parc")}</small></span><span className="map-cafe">☕<small>{french("Café")}</small></span></div><p>{french("Repérez les lieux et décrivez leur position.")}</p></section>;
}
