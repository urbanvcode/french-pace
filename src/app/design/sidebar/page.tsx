import SidebarSample, { type Direction, type SamplePage } from "./SidebarSample";

/**
 * Chunk 12.20: three ways to remake the menu, samples only. Each sits over the real home page in a
 * frame, with the real shelf above it, so the fit and the room are the real ones.
 *   ?d=a|b|c  ?page=<item id>  ?collapsed=1  ?open=1 (a phone's menu, or c's group)  ?bare=1 (no switcher)
 */
export default async function SidebarSamplePage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; page?: string; collapsed?: string; open?: string; bare?: string }>;
}) {
  const { d, page, collapsed, open, bare } = await searchParams;
  const direction: Direction = d === "b" || d === "c" ? d : "a";
  return (
    <SidebarSample
      key={direction}
      direction={direction}
      initialPage={(page ?? "home") as SamplePage}
      initiallyCollapsed={collapsed === "1"}
      initiallyOpen={open === "1"}
      bare={bare === "1"}
    />
  );
}
