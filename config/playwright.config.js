import { defineConfig, devices } from "@playwright/test";
import process from "node:process";

export default defineConfig({
  globalSetup: "../playwright/globalSetup.ts",
  projects: [
    {
      name: "Chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  testDir: "../playwright",
  webServer: {
    // Only serves the files; run `pnpm build-with-coverage` first. Run
    // node directly instead of through pnpm: pnpm 12.6 leaves the child
    // running when Playwright stops the server, so Playwright never exits.
    command: "node config/playwrightServer.mjs",
    cwd: "..",
    port: 8080,
  },
  workers: process.env.CI ? 1 : undefined,
});
