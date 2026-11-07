import { directions, flags, scenes, type DirectionId, type FlagId, type SceneId } from "./content";
import ShelfButtonsSample from "./ShelfButtonsSample";

/**
 * U.9, stage 1: the notification, message and user buttons, for the user to pick from. Nothing is
 * connected. `?d=teinte|givre|lentille`, `&look=colour|plain` (the same setting as ring and bars),
 * `&flag=french|spanish|german|english`, `&scene=etats|famille|lecture|ouvert|mouvements`, `&menu=hidden` for the menu folded away,
 * `&open=bell|mail|user`, `&foot=line|row`, and `&bare=1` hides the sample's own picker, for shots.
 */
export default async function ShelfButtonsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { d, look, flag, scene, menu, open, foot, bare } = await searchParams;
  return (
    <ShelfButtonsSample
      direction={directions.some((x) => x.id === d) ? (d as DirectionId) : "teinte"}
      plain={look === "plain"}
      flag={flags.some((x) => x.id === flag) ? (flag as FlagId) : "french"}
      scene={scenes.some((x) => x.id === scene) ? (scene as SceneId) : "etats"}
      menuHidden={menu === "hidden"}
      open={open === "bell" || open === "mail" || open === "user" ? open : null}
      foot={foot === "row" ? "row" : "line"}
      bare={bare === "1"}
    />
  );
}
