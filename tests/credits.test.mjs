import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {credits} from "../horizon.mjs";

const lines = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8").split("\n");

function section(heading) {
  const all = lines("NOTICE.md");
  const start = all.indexOf(heading);
  assert.notEqual(start, -1, `NOTICE.md lacks ${heading}`);
  const end = all.findIndex((line, index) => index > start && line.startsWith("## "));
  return all.slice(start + 1, end === -1 ? all.length : end);
}

test("the elevation notices are eleven distinct, non-empty, trimmed strings", () => {
  const notices = credits.elevationNotices;
  assert.ok(Array.isArray(notices));
  assert.equal(notices.length, 11);
  assert.equal(new Set(notices).size, notices.length);
  for (const notice of notices) {
    assert.equal(typeof notice, "string");
    assert.notEqual(notice, "");
    assert.equal(notice, notice.trim());
  }
});

test("the elevation head is a string without the notice separator", () => {
  assert.equal(typeof credits.elevationHead, "string");
  assert.ok(!credits.elevationHead.includes("; "));
});

test("the elevation credit is the head and the notices joined", () => {
  assert.equal(credits.elevation, [credits.elevationHead, ...credits.elevationNotices].join("; "));
});

test("the author is a non-empty, trimmed string", () => {
  assert.equal(typeof credits.author, "string");
  assert.notEqual(credits.author, "");
  assert.equal(credits.author, credits.author.trim());
});

test("the module declares one notice per line as JSON strings", () => {
  const source = lines("horizon.mjs");
  const opening = source.filter((line) => line === "const ELEVATION_NOTICES = [");
  assert.equal(opening.length, 1);
  const start = source.indexOf("const ELEVATION_NOTICES = [");
  const end = source.indexOf("];", start);
  assert.ok(end > start);
  const block = source.slice(start + 1, end);
  assert.ok(block.every((line) => line.endsWith(",")));
  assert.deepEqual(
    block.map((line) => JSON.parse(line.slice(0, -1))),
    credits.elevationNotices,
  );
});

test("the first sentence of NOTICE.md names the author of the export", () => {
  const intro = section("# Notice").join(" ").trim();
  const first = intro.slice(0, intro.indexOf(". ") + 1);
  assert.ok(first.includes(credits.author), first);
});

test("the Elevation section of NOTICE.md lists the notices of the export in order", () => {
  const bullets = section("## Elevation: Terrain Tiles")
    .filter((line) => line.startsWith("  - "))
    .map((line) => line.slice(4));
  assert.deepEqual(bullets, credits.elevationNotices);
});
