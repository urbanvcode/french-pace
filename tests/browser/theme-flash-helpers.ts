// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import sharp from "sharp";
import type { Page } from "./fixtures";

/**
 * Samples every frame the browser paints, through Chrome's screencast, and reads each frame's mean
 * brightness (0 to 255). A dark page averages about 20 and a light one about 245, so a frame on the
 * wrong side of the middle is a flash of the other theme. The old page stays on screen until the
 * new one's first paint, so a reload or a navigation from a themed page shows only real flashes.
 */
export async function sampleFrames(page: Page, action: () => Promise<unknown>, settleMs = 1200) {
  const client = await page.context().newCDPSession(page);
  const raw: string[] = [];
  client.on("Page.screencastFrame", (frame) => {
    raw.push(frame.data);
    void client.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
  });
  await client.send("Page.startScreencast", { format: "jpeg", quality: 40, everyNthFrame: 1 });
  try {
    await action();
    await page.waitForTimeout(settleMs);
  } finally {
    await client.send("Page.stopScreencast").catch(() => {});
    await client.detach().catch(() => {});
  }
  const brightness: number[] = [];
  for (const data of raw) {
    const { channels } = await sharp(Buffer.from(data, "base64")).stats();
    brightness.push(Math.round(channels.slice(0, 3).reduce((sum, channel) => sum + channel.mean, 0) / 3));
  }
  return brightness;
}

export const theme = (page: Page, theme: "light" | "dark") =>
  page.addInitScript((theme) => {
    try {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    } catch {}
  }, theme);
