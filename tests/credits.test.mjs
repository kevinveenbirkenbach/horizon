import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {credits} from "../horizon.mjs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8").split("\n");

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

test("the author is a non-empty, trimmed string", () => {
  assert.equal(typeof credits.author, "string");
  assert.notEqual(credits.author, "");
  assert.equal(credits.author, credits.author.trim());
});
