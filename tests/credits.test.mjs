import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {credits} from "../horizon.mjs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8").split("\n");

function section(lines, heading) {
  const start = lines.indexOf(heading);
  assert.notEqual(start, -1, `${heading} missing`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  return lines.slice(start + 1, end === -1 ? lines.length : end);
}

test("the elevation notices are distinct, non-empty, trimmed strings", () => {
  const notices = credits.elevationNotices;
  assert.ok(Array.isArray(notices));
  assert.notEqual(notices.length, 0);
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

test("the notices block of the module holds one JSON string per line", () => {
  const lines = read("horizon.mjs");
  const start = lines.indexOf("const ELEVATION_NOTICES = [");
  const end = lines.indexOf("];", start);
  assert.ok(start !== -1 && end > start);
  const parsed = lines.slice(start + 1, end).map((line) => JSON.parse(line.trim().replace(/,$/, "")));
  assert.deepEqual(parsed, credits.elevationNotices);
});

test("the notice names the exported author before its first section", () => {
  const lines = read("NOTICE.md");
  const head = lines.slice(0, lines.findIndex((line) => line.startsWith("## "))).join(" ");
  assert.ok(head.includes(`by ${credits.author},`));
});

test("the notice lists the exported elevation notices as bullets in order", () => {
  const bullets = section(read("NOTICE.md"), "## Elevation: Terrain Tiles")
    .filter((line) => /^\s+- /.test(line))
    .map((line) => line.replace(/^\s+- /, ""));
  assert.deepEqual(bullets, credits.elevationNotices);
});

test("the author is a non-empty, trimmed string", () => {
  assert.equal(typeof credits.author, "string");
  assert.notEqual(credits.author, "");
  assert.equal(credits.author, credits.author.trim());
});
