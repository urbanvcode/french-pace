import type { NextConfig } from "next";
const config: NextConfig = {
  // Browser tests get their own build folder so they never collide with another dev server.
  distDir:
    process.env.FRENCHPREP_NEXT_DIST ||
    (process.env.FRENCHPREP_TEST_DATABASE_URL ? ".next-schedule-test" : ".next"),
  serverExternalPackages: ["@prisma/client", "node-lefff"],
  // Test runs may use linked dependencies outside the project; let Turbopack
  // resolve them from the common parent (never set for the everyday app).
  ...(process.env.FRENCHPREP_TURBOPACK_ROOT
    ? { turbopack: { root: process.env.FRENCHPREP_TURBOPACK_ROOT } }
    : {}),
};
export default config;
