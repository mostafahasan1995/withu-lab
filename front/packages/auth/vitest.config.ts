import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // `server-only` throws outside a React Server environment; tests run on the server anyway.
    alias: { "server-only": new URL("./src/test/server-only-stub.ts", import.meta.url).pathname },
  },
});
