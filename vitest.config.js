import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    globalSetup: "./tests/setup/mongoServer.js",
    setupFiles: "./tests/setup/testEnv.js",
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
