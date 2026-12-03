// Compares the before and after screenshots and metrics of tests/shots.spec.ts.
//   node compare.mjs [shotsDir]   (default ./shots, with before/ and after/ inside)
// Checks:
//   - 1440 (the design width): no horizontal scroll after, and the after screenshot differs from
//     the before one by at most MAX_DIFF_PERCENT of its pixels (same page size);
//   - 1920 and 2560: no horizontal scroll after, root font-size larger, and the main content block
//     wider than before (or as wide, when before already filled the space and had no cap to lift).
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
  const a = PNG.sync.read(readFileSync(path.join(SHOTS, "before", "1440", `${name}.png`)));
  const b = PNG.sync.read(readFileSync(path.join(SHOTS, "after", "1440", `${name}.png`)));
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
  const d = existsSync(path.join(SHOTS, "before", "1440", `${name}.png`))
    ? diff1440(name)
    : { percent: 100, note: "no before screenshot" };
  row.diff1440 = Number(d.percent.toFixed(3));
  row.diffNote = d.note;
  row.hscroll1440 = a1440.scrollWidth > a1440.clientWidth;
  if (row.hscroll1440) failures.push(`${name} @1440: horizontal scroll (${a1440.scrollWidth} > ${a1440.clientWidth})`);
  if (d.percent > MAX_DIFF_PERCENT) failures.push(`${name} @1440: ${d.percent.toFixed(3)}% pixels differ (${d.note})`);

  for (const w of [1920, 2560]) {
    const b = before[name][w];
    const n = after[name][w];
    row[`content${w}`] = `${b.contentWidth} -> ${n.contentWidth}`;
    row[`root${w}`] = `${b.rootFontSize} -> ${n.rootFontSize}`;
    if (n.scrollWidth > n.clientWidth) failures.push(`${name} @${w}: horizontal scroll (${n.scrollWidth} > ${n.clientWidth})`);
    if (!(n.rootFontSize > b.rootFontSize)) failures.push(`${name} @${w}: root font-size did not grow`);
    // Held by its max-width before: it must be wider now. Already filling its room: as wide.
    const cappedBefore = b.contentWidth < b.availableWidth - 1;
    if (cappedBefore ? n.contentWidth <= b.contentWidth : n.contentWidth < b.contentWidth) {
      failures.push(`${name} @${w}: content width did not grow (${b.contentWidth} -> ${n.contentWidth}, room before ${b.availableWidth})`);
    }
  }
  rows.push(row);
}

const md = [
  `| page | 1440 diff % | 1440 h-scroll | content 1920 (before -> after) | content 2560 | root px 1920 | root px 2560 |`,
  `|---|---|---|---|---|---|---|`,
  ...rows.map(
    (r) =>
      `| ${r.page} | ${r.diff1440} | ${r.hscroll1440 ? "yes" : "no"} | ${r.content1920} | ${r.content2560} | ${r.root1920} | ${r.root2560} |`,
  ),
  "",
  failures.length ? `**${failures.length} failed checks**\n\n${failures.map((f) => `- ${f}`).join("\n")}` : "All checks passed.",
].join("\n");
writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ rows, failures }, null, 2));
writeFileSync(path.join(OUT, "report.md"), md + "\n");
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n", { flag: "a" });
process.exit(failures.length ? 1 : 0);
