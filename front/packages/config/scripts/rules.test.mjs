import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSource } from "./rules.mjs";

const ids = (src) => checkSource(src).map((p) => p.rule);

test("rejects raw colours", () => {
  assert.deepEqual(ids(`<div className="bg-[#ff0000]" />`), ["no-hex-color"]);
  assert.deepEqual(ids(`const c = "#fff";`), ["no-hex-color"]);
  assert.deepEqual(ids(`color: rgb(0 0 0);`), ["no-hex-color"]);
});

test("rejects raw Tailwind palette colours", () => {
  assert.deepEqual(ids(`<p className="text-blue-600" />`), ["no-raw-palette"]);
  assert.deepEqual(ids(`<p className="hover:bg-gray-100/50" />`), ["no-raw-palette"]);
  assert.deepEqual(ids(`<p className="bg-white" />`), ["no-raw-palette"]);
});

test("rejects physical direction classes", () => {
  for (const cls of [
    "ml-2",
    "mr-auto",
    "pl-4",
    "pr-0",
    "-ml-1",
    "left-0",
    "right-2",
    "md:pl-6",
    "text-left",
    "border-l",
    "rounded-r-md",
  ]) {
    assert.deepEqual(ids(`<p className="${cls}" />`), ["no-physical-direction"], cls);
  }
});

test("accepts semantic and logical classes", () => {
  const ok = `<p className="bg-primary text-primary-foreground border-border ms-2 me-auto ps-4 pe-0 start-0 end-2 text-start rounded-s-md border-e hover:bg-muted" />`;
  assert.deepEqual(ids(ok), []);
  assert.deepEqual(ids(`<a href="#main">skip</a>`), []);
  assert.deepEqual(ids(`const id = "panel-left-x"; // style-lint-ignore`), []);
});
