import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["extension/src/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "extension/src"),
    },
  },
});
