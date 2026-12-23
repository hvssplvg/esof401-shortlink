import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // The application keeps its links in memory, so two test files running at
    // the same time would see each other's data.
    fileParallelism: false,
    // Keep the test output readable, and make the identity fields predictable.
    env: {
      LOG_LEVEL: "silent",
      STUDENT_NAME: "Test Student",
      STUDENT_ID: "TEST-0001",
      PUBLIC_BASE_URL: "http://localhost:3000",
    },
    reporters: ["verbose"],
  },
});
