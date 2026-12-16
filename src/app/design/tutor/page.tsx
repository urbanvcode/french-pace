// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { directions, scenes, type Direction, type Scene } from "./content";
import TutorSample from "./TutorSample";

/**
 * T.2: tutor directions for the user to pick from. `?d=thread|desk|page`, `&form=full|mini`,
 * `&scene=first|chat|long|wait|error|offline|history`, `&at=correction|word|rule|quiz|actions` for a
 * place in the conversation, `&images=1` for a connection that accepts images, and `&bare=1` hides
 * the sample's own picker, for screenshots.
 */
export default async function TutorPage({
  searchParams,
}: {
  searchParams: Promise<{
    d?: string;
    form?: string;
    scene?: string;
    at?: string;
    images?: string;
    bare?: string;
  }>;
}) {
  const { d, form, scene, at, images, bare } = await searchParams;
  return (
    <TutorSample
      direction={directions.some((x) => x.id === d) ? (d as Direction) : "thread"}
      form={form === "mini" ? "mini" : "full"}
      scene={scenes.some((x) => x.id === scene) ? (scene as Scene) : "chat"}
      at={at ?? ""}
      images={images === "1"}
      bare={bare === "1"}
    />
  );
}
