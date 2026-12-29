import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts"], env: loadEnv(mode, process.cwd(), "NEXT_PUBLIC_") },
}));
