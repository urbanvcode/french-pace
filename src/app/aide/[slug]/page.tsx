// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";
import GuidePage from "@/components/help/GuidePage";
import PageWash from "@/components/ui/PageWash";
import { guideBySlug, guides } from "@/lib/help-guides";

/** Only the guides that exist; any other /aide/… is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  return {
    title: guide ? `${guide.name.fr} · Aide · FrenchPace` : "Aide · FrenchPace",
  };
}

/** One guide of Aide: a space of the menu or a feature that works across the app. */
export default async function AideGuide({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!guideBySlug(slug)) notFound();
  return (
    <>
      <PageWash />
      <GuidePage slug={slug} />
    </>
  );
}
