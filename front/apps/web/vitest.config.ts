import { defineConfig } from "vitest/config";

export default defineConfig({
  // Same `@/` alias as tsconfig.json.
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
});
