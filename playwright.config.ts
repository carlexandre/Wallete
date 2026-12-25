import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: process.env.TEST_URL || "https://wallete.test",
    serviceWorkers: process.env.TEST_URL ? "allow" : "block",
    reducedMotion: "reduce",
  },
});
