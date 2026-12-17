import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const ignores = globalIgnores([
  "**/.next/**",
  "**/node_modules/**",
  "**/dist/**",
  "**/coverage/**",
  "**/next-env.d.ts",
  "**/src/schema.d.ts",
  // Third-party build served as is (map labels: Arabic shaping).
  "**/public/map/mapbox-gl-rtl-text.js",
]);

/** The other app of the monorepo: apps never import each other, only packages. */
const OTHER_APP = { web: "admin", admin: "web" };

/**
 * ESLint for a Next.js app (`web` or `admin`).
 * Colour and RTL rules live in `withu-lint-styles` (scripts/lint-styles.mjs).
 */
export function nextApp(app) {
  const other = OTHER_APP[app];
  if (!other) throw new Error(`Unknown app "${app}"`);
  return defineConfig([
    ignores,
    ...nextVitals,
    ...nextTs,
    {
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [
              {
                name: `@withu/${other}`,
                message: `apps/${app} must not import from apps/${other}. Move shared code to packages/.`,
              },
            ],
            patterns: [
              {
                group: [
                  `**/apps/${other}`,
                  `**/apps/${other}/**`,
                  `../${other}/**`,
                  `../../${other}/**`,
                ],
                message: `apps/${app} must not import from apps/${other}. Move shared code to packages/.`,
              },
            ],
          },
        ],
      },
    },
  ]);
}

/** ESLint for a shared package. Packages never import from apps. */
export function library() {
  return defineConfig([
    ignores,
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["@withu/web", "@withu/admin", "**/apps/**"],
                message: "Packages must not import from apps.",
              },
            ],
          },
        ],
      },
    },
  ]);
}
