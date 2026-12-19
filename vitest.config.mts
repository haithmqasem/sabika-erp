import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts"],
    alias: { "server-only": fileURLToPath(new URL("./tests/integration/server-only-stub.ts", import.meta.url)) },
    environment: "node",
  },
});
