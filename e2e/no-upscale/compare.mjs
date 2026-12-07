// Compares the before and after screenshots and metrics of tests/shots.spec.ts.
//   node compare.mjs [shotsDir]   (default ./shots, with before/ and after/ inside)
// Checks:
//   - 1440 (the design width): no horizontal scroll after, and the after full-page screenshot
//     differs from the before one by at most MAX_DIFF_PERCENT of its pixels (same page size);
//   - 1920 and 2560: no horizontal scroll after; the root font-size is the same as at 1440 after
//     (16px, no upscaling) and was larger before; the main content block keeps the max-width it
//     has at 1440 (caps no longer grow with the screen).
// Writes report.json, report.md and 1440 diff images to ./compare-out; exits 1 when a check fails.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const SHOTS = path.resolve(process.argv[2] ?? "shots");
const OUT = path.resolve("compare-out");
const MAX_DIFF_PERCENT = Number(process.env.MAX_DIFF_PERCENT ?? "1");
mkdirSync(OUT, { recursive: true });

const load = (tree) => JSON.parse(readFileSync(path.join(SHOTS, tree, "metrics.json"), "utf8")).metrics;
const before = load("before");
const after = load("after");
const failures = [];
const rows = [];

function diff1440(name) {
  const file = (tree) => path.join(SHOTS, tree, "1440", "full", `${name}.png`);
  if (!existsSync(file("before")) || !existsSync(file("after"))) return { percent: 100, note: "missing screenshot" };
  const a = PNG.sync.read(readFileSync(file("before")));
  const b = PNG.sync.read(readFileSync(file("after")));
  if (a.width !== b.width || a.height !== b.height) {
    return { percent: 100, note: `size ${a.width}x${a.height} -> ${b.width}x${b.height}` };
  }
  const out = new PNG({ width: a.width, height: a.height });
  const changed = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 });
  writeFileSync(path.join(OUT, `diff-1440-${name}.png`), PNG.sync.write(out));
  return { percent: (changed * 100) / (a.width * a.height), note: `${changed} px of ${a.width}x${a.height}` };
}

for (const name of Object.keys(after).sort()) {
  if (!before[name]) {
    failures.push(`${name}: missing in before`);
    continue;
  }
  const row = { page: name };
  const a1440 = after[name][1440];
  const d = diff1440(name);
  row.diff1440 = Number(d.percent.toFixed(3));
  row.diffNote = d.note;
  row.hscroll1440 = a1440.scrollWidth > a1440.clientWidth;
  if (row.hscroll1440) failures.push(`${name} @1440: horizontal scroll (${a1440.scrollWidth} > ${a1440.clientWidth})`);
  if (d.percent > MAX_DIFF_PERCENT) failures.push(`${name} @1440: ${d.percent.toFixed(3)}% pixels differ (${d.note})`);

  for (const w of [1920, 2560]) {
    const b = before[name][w];
    const n = after[name][w];
    row[`root${w}`] = `${b.rootFontSize} -> ${n.rootFontSize}`;
    row[`content${w}`] = `${b.contentWidth} (max ${b.contentMaxWidth}) -> ${n.contentWidth} (max ${n.contentMaxWidth})`;
    if (n.scrollWidth > n.clientWidth) failures.push(`${name} @${w}: horizontal scroll (${n.scrollWidth} > ${n.clientWidth})`);
    if (n.rootFontSize !== a1440.rootFontSize) {
      failures.push(`${name} @${w}: root font-size ${n.rootFontSize}px, ${a1440.rootFontSize}px at 1440`);
    }
    if (!(b.rootFontSize > n.rootFontSize)) failures.push(`${name} @${w}: before was not scaled (${b.rootFontSize}px)`);
    if (n.contentMaxWidth !== a1440.contentMaxWidth) {
      failures.push(`${name} @${w}: content max-width ${n.contentMaxWidth}, ${a1440.contentMaxWidth} at 1440`);
    }
  }
  rows.push(row);
}

const md = [
  `| page | 1440 diff % | 1440 h-scroll | root px 1920 (before -> after) | root px 2560 | content 1920 | content 2560 |`,
  `|---|---|---|---|---|---|---|`,
  ...rows.map(
    (r) =>
      `| ${r.page} | ${r.diff1440} | ${r.hscroll1440 ? "yes" : "no"} | ${r.root1920} | ${r.root2560} | ${r.content1920} | ${r.content2560} |`,
  ),
  "",
  failures.length ? `**${failures.length} failed checks**\n\n${failures.map((f) => `- ${f}`).join("\n")}` : "All checks passed.",
].join("\n");
writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ rows, failures }, null, 2));
writeFileSync(path.join(OUT, "report.md"), md + "\n");
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n", { flag: "a" });
process.exit(failures.length ? 1 : 0);
