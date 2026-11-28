import { defineConfig } from "vitest/config";

export default defineConfig({
  // Same `@/` alias as tsconfig.json.
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  // tsconfig keeps JSX for Next.js ("preserve"); tests compile it with the React runtime.
  esbuild: { jsx: "automatic" },
  test: {
    // `server-only` throws outside a React Server environment; tests run on the server anyway.
    alias: {
      "server-only": new URL("./src/test/server-only-stub.ts", import.meta.url).pathname,
    },
  },
});
