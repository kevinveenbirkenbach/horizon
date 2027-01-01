import {test} from "node:test";
import assert from "node:assert/strict";
import {EARTH, EYE, REFRACTION, destination, rayAngle, ridges, skyline, zoomFor} from "../horizon.mjs";
import {dice, fieldTiles, heightOn, hillField, landTiles, meridianTiles, smoothed} from "./land/landscape.mjs";
import {bearingAndDistance, placeOf, referenceAngle, sightAngle, stepsOut} from "./land/reference.mjs";
import {elevationTiles, meters} from "./land/tiles.mjs";

const BERLIN = {latitude: 52.5, longitude: 13.4};
const DIP = -Math.sqrt((2 * EYE * (1 - REFRACTION)) / EARTH) * (180 / Math.PI);
const HUNDREDS = stepsOut(100, 100);
const BANDS = [2000, 8000, 25000];
const ALPS = {latitude: 46.5, longitude: 9.5};
const HILLS = hillField(ALPS, dice(23));
const PLACES = [ALPS, {latitude: 0, longitude: 33.33}, {latitude: -16.8, longitude: 180}, {latitude: 69.65, longitude: 18.96}, {latitude: -49.33, longitude: -72.88}];
const ALL_ROUND = Array.from({length: 120}, (_, index) => index * 3);
const highest = (layers) => layers[0].angles.map((_, azimuth) => Math.max(...layers.map(({angles}) => angles[azimuth])));

function near(actual, expected, allowed, what) {
  assert.ok(Math.abs(actual - expected) <= allowed, `${what} is ${actual}, not within ${allowed} of ${expected}`);
}

function counted(load) {
  const reads = {tiles: 0, pixels: 0};
  const tiles = async (...request) => {
    reads.tiles += 1;
    const {width, height, data} = await load(...request);
    const subarray = (from, to) => {
      reads.pixels += 1;
      return data.subarray(from, to);
    };
    return {width, height, data: {subarray}};
  };
  return {reads, tiles};
}

test("a flat plain dips the whole skyline by the curvature dip of the eye height", async () => {
  const profile = await skyline({...BERLIN, tiles: elevationTiles(() => 0, [])});
  assert.equal(profile.length, 360);
  for (const angle of profile) {
    assert.ok(Math.abs(angle - DIP) <= 0.1, `${angle} is not within 0.1 of the dip ${DIP}`);
  }
});

test("open sea counts as sea level, so a coast with 200 m deep water dips only by the curvature", async () => {
  const profile = await skyline({latitude: 54.2, longitude: 7.9, tiles: elevationTiles(() => -200, [])});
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

test("one skyline needs at most 4 by 4 tiles from the equator to the poles", async () => {
  for (const latitude of [0, 31, 52, 60, 70, 85, 90, -90]) {
    const seen = [];
    await skyline({latitude, longitude: 10, tiles: elevationTiles(() => 0, seen)});
    assert.ok(seen.length <= 16, `${seen.length} tiles at latitude ${latitude}`);
    assert.ok(seen.every((name) => name.startsWith(`elevation/${zoomFor(latitude)}/`)), `zoom at latitude ${latitude}`);
  }
  assert.deepEqual([0, 52, 70].map(zoomFor), [11, 10, 9]);
});

test("a second call for the same rounded place and tile source loads no tile and stores nothing on the device", async () => {
  const seen = [];
  const tiles = elevationTiles(() => 0, seen);
  const stored = [];
  globalThis.localStorage = {setItem: (key) => stored.push(key), getItem: () => null};
  const first = await skyline({...BERLIN, tiles});
  const loaded = seen.length;
  const second = await skyline({latitude: 52.501, longitude: 13.399, tiles});
  delete globalThis.localStorage;
  assert.ok(loaded > 0);
  assert.equal(seen.length, loaded);
  assert.deepEqual(second, first);
  assert.deepEqual(stored, []);
});

test("another tile source computes its own skyline for the same place", async () => {
  await skyline({...BERLIN, tiles: elevationTiles(() => 0, [])});
  const seen = [];
  await skyline({...BERLIN, tiles: elevationTiles(() => 0, seen)});
  assert.ok(seen.length > 0);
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

test("the highest value over all bands is the skyline, value by value, on made-up hills all over the globe", async () => {
  for (const [index, place] of PLACES.entries()) {
    const tiles = fieldTiles(hillField(place, dice(index + 31)));
    const whole = await skyline({...place, tiles});
    for (const bands of [BANDS, [25000], [950.5, 1100, 7777.7, 25000]]) {
      assert.deepEqual(highest(await ridges({...place, tiles, bands})), whole, `${bands} at ${place.latitude}, ${place.longitude}`);
    }
  }
});

test("the highest value over all bands is the skyline on a plain, at sea, behind a hill, in a basin and at a pole", async () => {
  const fixtures = [
    [BERLIN, elevationTiles(() => 0, [])],
    [{latitude: 54.2, longitude: 7.9}, elevationTiles(() => -200, [])],
    [BERLIN, elevationTiles((latitude, longitude) => (meters({latitude: 52.5, longitude: 13.55}, {latitude, longitude}) <= 150 ? 1000 : 0), [])],
    [{latitude: 31.46, longitude: 35.39}, meridianTiles((longitude) => (longitude < 35.34 ? 200 : -420))],
    [{latitude: 90, longitude: 0}, elevationTiles(() => 0, [])],
  ];
  for (const [place, tiles] of fixtures) {
    assert.deepEqual(highest(await ridges({...place, tiles, bands: BANDS})), await skyline({...place, tiles}), `${place.latitude}, ${place.longitude}`);
  }
});

test("each band holds the highest angle of its own terrain, as a second computation finds it", async () => {
  for (const [index, place] of PLACES.entries()) {
    const field = hillField(place, dice(index + 41));
    const pixels = smoothed(heightOn(field), zoomFor(place.latitude));
    const layers = await ridges({...place, tiles: fieldTiles(field), bands: BANDS});
    assert.deepEqual(layers.map(({from, to}) => [from, to]), [[0, 2000], [2000, 8000], [8000, 25000]]);
    for (const {from, to, angles} of layers) {
      const steps = HUNDREDS.filter((metres) => metres > from && metres <= to);
      assert.equal(angles.length, 360);
      for (const azimuth of ALL_ROUND) {
        near(angles[azimuth], referenceAngle(pixels, place, azimuth, steps), 0.05, `${from} to ${to} m at azimuth ${azimuth} from ${place.latitude}, ${place.longitude}`);
      }
    }
  }
});

test("a mountain behind a hill and a hill in front of a mountain each stand in their own band", async () => {
  const heightAt = (point) => {
    const {azimuth, metres} = bearingAndDistance(ALPS, placeOf(point));
    const [hill, mountain] = azimuth < 180 ? [150, 2500] : [900, 1500];
    if (metres > 4000 && metres < 5000) {
      return hill;
    }
    return metres > 15000 && metres < 17000 ? mountain : 0;
  };
  const [plain, hills, mountains] = await ridges({...ALPS, tiles: landTiles(heightAt), bands: BANDS});
  near(hills.angles[90], sightAngle(2, 150, 4100), 0.1, "the low hill in the east");
  near(mountains.angles[90], sightAngle(2, 2500, 15100), 0.1, "the high mountain behind it");
  near(hills.angles[270], sightAngle(2, 900, 4100), 0.3, "the high hill in the west");
  near(mountains.angles[270], sightAngle(2, 1500, 15100), 0.1, "the mountain it hides");
  assert.ok(Math.max(...plain.angles) < 0, "the plain in front stays below the eye");
});

test("bands that end early leave out what lies beyond them and read no ground there", async () => {
  const load = landTiles((point) => (bearingAndDistance(ALPS, placeOf(point)).metres > 9000 ? 3000 : 0));
  const [early, whole] = [counted(load), counted(load)];
  const layers = await ridges({...ALPS, tiles: early.tiles, bands: [2000, 8000]});
  assert.equal(layers.length, 2);
  assert.ok(Math.max(...highest(layers)) < 0);
  await skyline({...ALPS, tiles: whole.tiles});
  assert.ok(early.reads.pixels < whole.reads.pixels / 3, `${early.reads.pixels} of ${whole.reads.pixels} reads for 8 of 25 km`);
});

test("three bands read the ground exactly as often as the skyline does", async () => {
  const [once, thrice] = [counted(fieldTiles(HILLS)), counted(fieldTiles(HILLS))];
  await skyline({...ALPS, tiles: once.tiles});
  await ridges({...ALPS, tiles: thrice.tiles, bands: BANDS});
  assert.ok(once.reads.pixels > 0);
  assert.deepEqual(thrice.reads, once.reads);
});

test("a wrong list of bands is refused by its rule before any tile is asked for", async () => {
  const seen = [];
  const tiles = elevationTiles(() => 0, seen);
  const wrong = [undefined, null, 2000, "2000", {0: 2000, length: 1}, [], [8000, 2000], [2000, 2000], [0, 2000], [-2000, 2000], [2000, 2099], [99], [NaN], [2000, Infinity], ["2000", "8000"], [2000, null], Object.assign([2000], {length: 2}), [2000n], [2000, 25000.5]];
  for (const bands of wrong) {
    await assert.rejects(ridges({...ALPS, tiles, bands}), {name: "RangeError", message: /`bands` must be a list of rising distances in metres/});
  }
  assert.deepEqual(seen, []);
});

test("a list of bands changed during the call changes nothing", async () => {
  const load = fieldTiles(HILLS);
  const bands = [...BANDS];
  const tiles = async (...request) => {
    bands.splice(0, 3, 100, 200);
    return load(...request);
  };
  assert.deepEqual(await ridges({...ALPS, tiles, bands}), await ridges({...ALPS, tiles: load, bands: BANDS}));
});

test("a second call for the same place and bands loads no tile, and other bands get their own answer", async () => {
  const {reads, tiles} = counted(fieldTiles(HILLS));
  const first = await ridges({...ALPS, tiles, bands: BANDS});
  const loaded = reads.tiles;
  assert.deepEqual(await ridges({latitude: 46.501, longitude: 9.499, tiles, bands: BANDS}), first);
  assert.equal(reads.tiles, loaded);
  const [near, far] = await ridges({...ALPS, tiles, bands: [8000, 25000]});
  assert.deepEqual(near.angles, highest(first.slice(0, 2)));
  assert.deepEqual(far.angles, first[2].angles);
  const moved = {...ALPS, bands: [5000, 12000, 25000]};
  assert.deepEqual(await ridges({...moved, tiles}), await ridges({...moved, tiles: fieldTiles(HILLS)}));
});

test("a page that changes the ridges or the skyline it got changes no later answer", async () => {
  const tiles = fieldTiles(HILLS);
  const request = {...ALPS, tiles, bands: [25000]};
  const ofRidges = async () => (await ridges(request))[0].angles;
  const ofSkyline = () => skyline({...ALPS, tiles});
  const before = [...await ofSkyline()];
  for (const angles of [ofSkyline, ofRidges]) {
    (await angles()).fill(7);
    assert.deepEqual(await ofSkyline(), before);
    assert.deepEqual(await ofRidges(), before);
  }
});

test("a band may be so narrow that it holds one point of the ground", async () => {
  const tiles = elevationTiles(() => 0, []);
  for (const bands of [[100, 200], [1000.1, 1100.1], [2050, 2100]]) {
    for (const {to, angles} of await ridges({...BERLIN, tiles, bands})) {
      near(angles[0], sightAngle(EYE, 0, Math.floor(to / 100) * 100), 0.01, `the band up to ${to} m`);
    }
  }
});

test("a single ray still gives the highest angle of its direction", () => {
  const wall = (latitude, longitude) => (longitude > BERLIN.longitude && meters(BERLIN, {latitude, longitude}) > 9950 ? 1000 : 0);
  near(rayAngle(wall, BERLIN, EYE, 90), sightAngle(EYE, 1000, 10000), 0.05, "the wall in the east");
  near(rayAngle(wall, BERLIN, EYE, 270), DIP, 0.01, "the plain in the west");
});

test("an aborted signal rejects the ridges with an AbortError, also when the answer is known", async () => {
  const tiles = fieldTiles(HILLS);
  await ridges({...ALPS, tiles, bands: BANDS});
  await assert.rejects(ridges({...ALPS, tiles, bands: BANDS, signal: AbortSignal.abort()}), {name: "AbortError"});
  await assert.rejects(ridges({...ALPS, tiles, bands: [25000], signal: AbortSignal.abort()}), {name: "AbortError"});
});
