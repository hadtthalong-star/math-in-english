import { defineConfig } from "@playwright/test";

// Needs the local Supabase stack (npm run db:start) and a build (npm run build).
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: 3,
  reporter: "list",
  use: { actionTimeout: 8_000, navigationTimeout: 15_000, baseURL: "http://127.0.0.1:3000", locale: "vi-VN" },
  webServer: [
    { command: "npm start", url: "http://127.0.0.1:3000", reuseExistingServer: true },
    // The same build with AI on, talking to the stand-in that studio-ai.spec.ts starts. Nothing reaches the real service.
    { command: "npx next start -H 127.0.0.1 -p 3001", url: "http://127.0.0.1:3001", reuseExistingServer: false, env: { ANTHROPIC_API_KEY: "stand-in", ANTHROPIC_BASE_URL: "http://127.0.0.1:3999" } },
  ],
});
