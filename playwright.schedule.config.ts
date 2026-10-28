import { defineConfig } from "@playwright/test";
import config from "./playwright.config";

// Schedule specs share the isolated server and database from the main config.
export default defineConfig(config);
