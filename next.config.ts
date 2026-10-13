import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.FRENCHPREP_TEST_DATABASE_URL
    ? ".next-schedule-test"
    : ".next",
  serverExternalPackages: ["@prisma/client", "node-lefff"],
};
export default config;
