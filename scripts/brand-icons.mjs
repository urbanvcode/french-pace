// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Exports the app icon PNGs for phone home screens from the brand SVGs in public/brand.
//   node scripts/brand-icons.mjs
// 180 px is the iOS home-screen size, 192 and 512 are the web-manifest sizes. The SVGs are the
// source: change them (docs/brand/build-logos.py) and run this again.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/brand");
for (const theme of ["light", "dark"]) {
  const svg = fs.readFileSync(path.join(folder, `app-icon-${theme}.svg`));
  for (const size of [180, 192, 512]) {
    // A high density keeps the edges of the P sharp when the 64-unit SVG is scaled up.
    await sharp(svg, { density: Math.ceil((72 * size) / 64) * 2 })
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toFile(path.join(folder, `app-icon-${theme}-${size}.png`));
  }
}
// Browsers without SVG favicons (older Safari) take a PNG tab icon; it is the light one.
await sharp(fs.readFileSync(path.join(folder, "favicon-light.svg")), { density: 576 })
  .resize(32, 32)
  .png({ compressionLevel: 9 })
  .toFile(path.join(folder, "favicon-32.png"));
console.log("Exported app-icon PNGs to public/brand");
