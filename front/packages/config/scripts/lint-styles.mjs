#!/usr/bin/env node
/**
 * Usage: withu-lint-styles [dir ...]   (default: src)
 * Fails when a file uses a raw colour, a raw Tailwind palette colour or a physical
 * direction class. packages/theme is the only place allowed to hold real colours.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { checkSource } from "./rules.mjs";

const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"]);
const SKIP_DIRS = new Set(["node_modules", ".next", ".turbo", "dist", "coverage"]);

function* walk(path) {
  const stat = statSync(path);
  if (stat.isFile()) {
    if (EXTENSIONS.has(extname(path))) yield path;
    return;
  }
  for (const entry of readdirSync(path)) {
    if (SKIP_DIRS.has(entry)) continue;
    yield* walk(join(path, entry));
  }
}

const roots = process.argv.slice(2);
let count = 0;
for (const root of roots.length ? roots : ["src"]) {
  for (const file of walk(root)) {
    for (const p of checkSource(readFileSync(file, "utf8"))) {
      count++;
      console.error(
        `${relative(process.cwd(), file)}:${p.line}:${p.column}  ${p.rule}  "${p.text}"  ${p.message}`,
      );
    }
  }
}
if (count) {
  console.error(`\n${count} style problem(s).`);
  process.exit(1);
}
console.log("withu-lint-styles: no problems");
