// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { NextConfig } from "next";
const config: NextConfig = {
  // Browser tests get their own build folder so they never collide with another dev server.
  distDir:
    process.env.FRENCHPREP_NEXT_DIST ||
    (process.env.FRENCHPREP_TEST_DATABASE_URL ? ".next-schedule-test" : ".next"),
  // The release workflow runs `npm run typecheck` on its own first; a local release build can skip
  // Next's pass, which also reads stale type files left in other build folders.
  ...(process.env.FRENCHPREP_SKIP_BUILD_TYPECHECK === "1"
    ? { typescript: { ignoreBuildErrors: true } }
    : {}),
  serverExternalPackages: ["@prisma/client", "node-lefff"],
  // Test runs may use linked dependencies outside the project; let Turbopack
  // resolve them from the common parent (never set for the everyday app).
  ...(process.env.FRENCHPREP_TURBOPACK_ROOT
    ? { turbopack: { root: process.env.FRENCHPREP_TURBOPACK_ROOT } }
    : {}),
};
export default config;
