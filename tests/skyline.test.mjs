import {beforeEach, test} from "node:test";
import assert from "node:assert/strict";
import {CACHE_DAYS, DAY, EARTH, EYE, REFRACTION, destination, skyline, zoomFor} from "../horizon.mjs";
import {MemoryStorage, elevationTiles, meters} from "./tiles.mjs";

const BERLIN = {latitude: 52.5, longitude: 13.4};
const DIP = -Math.sqrt((2 * EYE * (1 - REFRACTION)) / EARTH) * (180 / Math.PI);

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

test("a flat plain dips the whole skyline by the curvature dip of the eye height", async () => {
  const profile = await skyline({...BERLIN, tiles: elevationTiles(() => 0, [])});
  assert.equal(profile.length, 360);
  for (const angle of profile) {
    assert.ok(Math.abs(angle - DIP) <= 0.1, `${angle} is not within 0.1 of the dip ${DIP}`);
  }
});

test("a 1000 m hill 10 km east rises about 5.7 degrees at azimuth 90 only", async () => {
  const hill = destination(BERLIN.latitude, BERLIN.longitude, 90, 10000);
  const heightAt = (latitude, longitude) => (meters(hill, {latitude, longitude}) <= 150 ? 1000 : 0);
  const profile = await skyline({...BERLIN, tiles: elevationTiles(heightAt, [])});
  assert.ok(Math.abs(profile[90] - 5.7) <= 0.2, `azimuth 90 is ${profile[90]}`);
  assert.ok(Math.abs(profile[270] - DIP) <= 0.1, `azimuth 270 is ${profile[270]}`);
});

test("one skyline needs at most 4 by 4 tiles from the equator to the far north", async () => {
  for (const latitude of [0, 31, 52, 60, 70]) {
    const seen = [];
    await skyline({latitude, longitude: 10, tiles: elevationTiles(() => 0, seen)});
    assert.ok(seen.length <= 16, `${seen.length} tiles at latitude ${latitude}`);
    assert.ok(seen.every((name) => name.startsWith(`elevation/${zoomFor(latitude)}/`)), `zoom at latitude ${latitude}`);
  }
  assert.deepEqual([0, 52, 70].map(zoomFor), [11, 10, 9]);
});

test("a second call for the same rounded place loads no tile", async () => {
  const seen = [];
  const first = await skyline({...BERLIN, tiles: elevationTiles(() => 0, seen)});
  const loaded = seen.length;
  const second = await skyline({latitude: 52.501, longitude: 13.399, tiles: elevationTiles(() => 0, seen)});
  assert.ok(loaded > 0);
  assert.equal(seen.length, loaded);
  assert.deepEqual(second, first);
});

test("a kept skyline older than the cache days loads its tiles again and is kept anew", async () => {
  await skyline({...BERLIN, tiles: elevationTiles(() => 0, [])});
  const [key] = globalThis.localStorage.keys();
  const stale = Date.now() - CACHE_DAYS * DAY - 1;
  globalThis.localStorage.setItem(key, JSON.stringify({at: stale, profile: Array(360).fill(9)}));
  const seen = [];
  const profile = await skyline({...BERLIN, tiles: elevationTiles(() => 0, seen)});
  assert.ok(seen.length > 0);
  assert.notEqual(profile[0], 9);
  assert.ok(JSON.parse(globalThis.localStorage.getItem(key)).at > stale);
});

test("without a storage the skyline still computes", async () => {
  delete globalThis.localStorage;
  const profile = await skyline({...BERLIN, tiles: elevationTiles(() => 0, [])});
  assert.equal(profile.length, 360);
});

test("an aborted signal rejects with an AbortError, before and during the tile load", async () => {
  const early = new AbortController();
  early.abort();
  await assert.rejects(skyline({...BERLIN, tiles: elevationTiles(() => 0, []), signal: early.signal}), {name: "AbortError"});
  const late = new AbortController();
  const load = elevationTiles(() => 0, []);
  const aborting = async (...args) => {
    late.abort();
    return load(...args);
  };
  await assert.rejects(skyline({...BERLIN, tiles: aborting, signal: late.signal}), {name: "AbortError"});
});

test("a missing tile source fails early and names the option", async () => {
  await assert.rejects(skyline({...BERLIN, tiles: undefined}), /`tiles` must be/);
});
