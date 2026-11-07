import SidebarSample from "./SidebarSample";

/**
 * Chunk 12.20: the menu the user chose, as a sample, full and compact, with the real side tab
 * switching between them. It sits over the real home page in a frame, with the real shelf above it,
 * so the fit and the room are the real ones. The three first directions are in commit 9c652cb2.
 *   ?page=<item id>  ?open=1 (compact: the icons already down)  ?shelf=left|center|right
 */
export default async function SidebarSamplePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; open?: string; shelf?: string }>;
}) {
  const { page, open, shelf } = await searchParams;
  return <SidebarSample initialPage={page ?? "home"} initiallyOpen={open === "1"} initialShelf={shelf} />;
}
