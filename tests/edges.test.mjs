import {test} from "node:test";
import assert from "node:assert/strict";
import {ground, ridges, skyline, zoomFor} from "../horizon.mjs";
import {dice, fieldTiles, heightOn, hillField, landTiles, meridianTiles, smoothed} from "./land/landscape.mjs";
import {bearingAndDistance, placeOf, referenceAngle, sightAngle, stepsOut, travel} from "./land/reference.mjs";
import {colourTiles, elevationTiles, pngHead} from "./land/tiles.mjs";

const HUNDREDS = stepsOut(100, 100);
const LOW_PLACES = {
  "Jericho": [31.86, 35.46, -250],
  "Tiberias": [32.79, 35.54, -200],
  "Furnace Creek": [36.46, -116.87, -58],
  "the Salton Sea": [33.35, -115.73, -69],
  "Turpan": [42.68, 89.2, -150],
  "Lake Assal": [11.65, 42.42, -150],
  "Lake Afrera": [13.28, 40.92, -100],
  "Dallol": [14.24, 40.3, -90],
  "the salt plain north of Dallol": [14.45, 40.25, -120],
  "Laguna del Carbón": [-49.58, -68.35, -105],
  "Qattara": [29.6, 27, -73],
  "Faiyum": [29.45, 30.6, -43],
  "Lake Enriquillo": [18.5, -71.6, -43],
  "Karagiye": [43.45, 51.75, -130],
  "Baku": [40.37, 49.85, -26],
};
const ALL_ROUND = Array.from({length: 120}, (_, index) => index * 3);
const dip = referenceAngle(() => 0, {latitude: 0, longitude: 0}, 0, HUNDREDS);

function near(actual, expected, allowed, what) {
  assert.ok(Math.abs(actual - expected) <= allowed, `${what} is ${actual}, not within ${allowed} of ${expected}`);
}

function matches(profile, place, heightAt) {
  const pixels = smoothed(heightAt, zoomFor(place.latitude));
  for (const azimuth of ALL_ROUND) {
    near(profile[azimuth], referenceAngle(pixels, place, azimuth, HUNDREDS), 0.05, `azimuth ${azimuth} at ${place.latitude}, ${place.longitude}`);
  }
}

function doubled(load) {
  return async (layer, zoom, x, y) => {
    const data = new Uint8ClampedArray(512 * 512 * 4);
    for (const [right, below] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const quarter = await load(layer, zoom + 1, 2 * x + right, 2 * y + below);
      for (let row = 0; row < 256; row += 1) {
        data.set(quarter.data.subarray(row * 1024, (row + 1) * 1024), ((below * 256 + row) * 512 + right * 256) * 4);
      }
    }
    return {width: 512, height: 512, data};
  };
}

test("a place on a tile border and on a tile corner sees the hills on every side of it", async () => {
  for (const place of [{latitude: 47.3, longitude: 11.25}, {latitude: 0, longitude: 33.33}, {latitude: 0, longitude: 11.25}]) {
    const field = hillField(place, dice(7));
    matches(await skyline({...place, tiles: fieldTiles(field)}), place, heightOn(field));
  }
});

test("the date line hides no hill, seen from both sides and from the line itself", async () => {
  const field = hillField({latitude: -16.8, longitude: 180}, dice(11));
  const tiles = fieldTiles(field);
  for (const longitude of [179.95, 180, -179.95]) {
    const place = {latitude: -16.8, longitude};
    matches(await skyline({...place, tiles}), place, heightOn(field));
  }
  assert.deepEqual(await skyline({latitude: -16.8, longitude: -180, tiles}), await skyline({latitude: -16.8, longitude: 180, tiles}));
});

test("the shore of the Dead Sea looks up at the mountains from below sea level", async () => {
  const shore = {latitude: 31.46, longitude: 35.39};
  const heightAt = (point) => {
    const {azimuth, metres} = bearingAndDistance(shore, placeOf(point));
    return azimuth > 180 && metres > 4000 ? 200 : -420;
  };
  const profile = await skyline({...shore, tiles: landTiles(heightAt)});
  near(profile[270], sightAngle(-418, 200, 4100), 0.2, "the mountain in the west");
  near(profile[90], dip, 0.02, "the flat shore in the east");
});

test("every dry basin looks up at its mountains from its own depth", async () => {
  for (const [name, [latitude, longitude, depth]] of Object.entries(LOW_PLACES)) {
    const wall = longitude - 4000 / (111195 * Math.cos((latitude * Math.PI) / 180));
    const profile = await skyline({latitude, longitude, tiles: meridianTiles((at) => (at < wall ? 200 : depth))});
    near(profile[270], sightAngle(depth + 2, 200, 4100), 0.15, `the mountain west of ${name}`);
  }
});

test("a basin west of Greenwich counts as one for a longitude counted from 0 to 360", async () => {
  const [latitude, longitude, depth] = LOW_PLACES["Furnace Creek"];
  const tiles = meridianTiles((at) => (at < longitude - 0.05 ? 200 : depth));
  const [west, counted] = [await skyline({latitude, longitude, tiles}), await skyline({latitude, longitude: longitude + 360, tiles})];
  near(counted[270], west[270], 0.01, "the mountain in the west");
});

test("a hill between the coast and a dry basin still sees the sea at sea level", async () => {
  const galilee = {latitude: 33.02, longitude: 35.27};
  const land = (at) => (at < 35.1 ? -1500 : 5 + 400 * Math.min(1, Math.max(0, (at - 35.2) / 0.07)));
  matches(await skyline({...galilee, tiles: meridianTiles(land)}), galilee, (point) => Math.max(0, land(placeOf(point).longitude)));
});

test("a polder behind a dyke counts as sea level, which hides less than 0.3 degrees of a dyke 1 km away", async () => {
  const polder = {latitude: 52.3, longitude: 4.8};
  const heightAt = (point) => {
    const {azimuth, metres} = bearingAndDistance(polder, placeOf(point));
    if (azimuth > 180 && metres > 1000) {
      return metres < 1300 ? 6 : -20;
    }
    return -4;
  };
  const profile = await skyline({...polder, tiles: landTiles(heightAt)});
  near(profile[270], sightAngle(-2, 6, 1050), 0.3, "the dyke");
  near(profile[90], dip, 0.02, "the polder");
});

test("a cliff above deep water keeps its height up to the shore and the sea stays at sea level", async () => {
  const cliff = {latitude: 43.7, longitude: 7.4};
  const land = (at) => (at < 7.4005 ? 300 : -2500);
  const surface = (point) => Math.max(0, land(placeOf(point).longitude));
  const profile = await skyline({...cliff, tiles: meridianTiles(land)});
  matches(profile, cliff, surface);
  near(profile[90], referenceAngle(surface, cliff, 90, HUNDREDS), 0.1, "the sea");
});

test("a deep, narrow valley shows both rims and stays open along its floor", async () => {
  const floor = {latitude: 46.6, longitude: 7.9};
  const heightAt = (point) => {
    const {azimuth, metres} = bearingAndDistance(floor, placeOf(point));
    return 800 + Math.min(1000, Math.max(0, Math.abs(Math.sin((azimuth * Math.PI) / 180) * metres) - 200));
  };
  const profile = await skyline({...floor, tiles: landTiles(heightAt)});
  near(profile[90], sightAngle(802, 1800, 1200), 0.6, "the eastern rim");
  near(profile[270], sightAngle(802, 1800, 1200), 0.6, "the western rim");
  near(profile[0], dip, 0.02, "the valley to the north");
  near(profile[180], dip, 0.02, "the valley to the south");
});

test("an even slope is as steep in the skyline as on the ground", async () => {
  const slope = {latitude: 46.03, longitude: 8.02};
  const heightAt = (point) => 2000 + (placeOf(point).latitude - slope.latitude) * 111195 * Math.tan(Math.PI / 9);
  const steep = (point) => Math.max(500, Math.min(3500, heightAt(point)));
  const profile = await skyline({...slope, tiles: landTiles(steep)});
  near(profile[0], referenceAngle(steep, slope, 0, stepsOut(10, 25)), 0.1, "uphill");
});

test("a mountain 24 km away sinks by the curvature of the earth, less the refraction", async () => {
  const lookout = {latitude: 47.5, longitude: 8.5};
  const heightAt = (point) => (bearingAndDistance(lookout, placeOf(point)).metres > 23900 ? 1500 : 0);
  const profile = await skyline({...lookout, tiles: landTiles(heightAt)});
  const pixels = smoothed(heightAt, zoomFor(lookout.latitude));
  for (const azimuth of ALL_ROUND) {
    near(profile[azimuth], referenceAngle(pixels, lookout, azimuth, HUNDREDS), 0.01, `azimuth ${azimuth}`);
  }
});

test("a needle-sharp summit 12 km away stands at its azimuth, less than 1 degree too low and never too high", async () => {
  for (const [latitude, longitude, azimuth] of [[43.66, -110.71, 320.5], [-49.33, -72.88, 298.8], [69.65, 18.96, 123.4], [0, 37.3, 45]]) {
    const view = {latitude, longitude};
    const summit = placeOf(travel(view, azimuth, 11700));
    const heightAt = (point) => Math.max(0, 2200 - 1.2 * bearingAndDistance(summit, placeOf(point)).metres);
    const profile = await skyline({...view, tiles: landTiles(heightAt)});
    const top = Math.max(...profile);
    near(top, sightAngle(2, 2200, 11700) - 0.5, 0.5, `the summit at azimuth ${azimuth}`);
    near(profile.indexOf(top), azimuth, 1, "its azimuth");
  }
});

test("tiles of 512 pixels show the finer land they hold", async () => {
  const place = {latitude: 46.03, longitude: 8.02};
  const field = hillField(place, dice(13));
  const profile = await skyline({...place, tiles: doubled(fieldTiles(field))});
  const pixels = smoothed(heightOn(field), zoomFor(place.latitude) + 1);
  for (const azimuth of ALL_ROUND) {
    near(profile[azimuth], referenceAngle(pixels, place, azimuth, HUNDREDS), 0.05, `azimuth ${azimuth}`);
  }
});

test("one small tile among large ones does not coarsen the others", async () => {
  const place = {latitude: 47.3, longitude: 11.3};
  const field = hillField({latitude: 47.3, longitude: 11.45}, dice(17));
  const whole = fieldTiles(field);
  let first = true;
  const mixed = async (...request) => {
    const small = first;
    first = false;
    const tile = await whole(...request);
    return small ? {width: 1, height: 1, data: tile.data.slice(0, 4)} : tile;
  };
  const [profile, right] = [await skyline({...place, tiles: mixed}), await skyline({...place, tiles: whole})];
  for (const azimuth of [90, 120, 150, 180]) {
    near(profile[azimuth], right[azimuth], 0.01, `azimuth ${azimuth}`);
  }
});

test("up to the edge of the map the skyline is right, beyond it the ground counts as flat", async () => {
  const plateau = landTiles((point) => (placeOf(point).latitude < 0 ? 2800 : 0));
  for (const latitude of [85.04, 85.05, 85.06, 86, 90, -85.04, -85.05, -85.06, -86, -90]) {
    const profile = await skyline({latitude, longitude: 170, tiles: plateau});
    for (const azimuth of ALL_ROUND) {
      near(profile[azimuth], dip, 0.1, `azimuth ${azimuth} at latitude ${latitude}`);
    }
  }
});

test("an empty tile among good ones rejects, and the next call can still succeed", async () => {
  const place = {latitude: 46.5, longitude: 9.5};
  const field = hillField(place, dice(3));
  const whole = fieldTiles(field);
  let calls = 0;
  const tiles = async (...request) => {
    calls += 1;
    return calls === 2 ? null : whole(...request);
  };
  await assert.rejects(skyline({...place, tiles}), /elevation tile came back empty/);
  matches(await skyline({...place, tiles}), place, heightOn(field));
});

test("a tile service that misses one tile or sends a broken one rejects and is asked again", async (t) => {
  const answers = {missing: {ok: false, status: 404}, page: {ok: true, blob: async () => new Blob(["<!doctype html><title>Sign in</title>"])}, broken: {ok: true, blob: async () => pngHead(256, 256, "IHDR")}};
  t.after(() => {
    delete globalThis.createImageBitmap;
  });
  globalThis.createImageBitmap = async () => {
    throw new DOMException("The source image could not be decoded.", "InvalidStateError");
  };
  for (const [name, expected] of [["missing", /elevation tile .* answered HTTP 404/], ["page", /elevation tile .* is no PNG/], ["broken", {name: "InvalidStateError"}]]) {
    const asked = t.mock.method(globalThis, "fetch", async () => answers[name]);
    const call = () => skyline({latitude: 46.5, longitude: 9.5, tiles: `https://${name}.example.org`});
    await assert.rejects(call(), expected);
    const before = asked.mock.callCount();
    await assert.rejects(call(), expected);
    assert.ok(asked.mock.callCount() > before, `${name}: the second call asked for no tile`);
    asked.mock.restore();
  }
});

test("a tile of more than 1024 pixels is refused before the browser unpacks it", async (t) => {
  t.after(() => {
    delete globalThis.createImageBitmap;
  });
  const unpacked = [];
  globalThis.createImageBitmap = async (file) => {
    unpacked.push(file);
    throw new DOMException("The source image could not be decoded.", "InvalidStateError");
  };
  const asked = (file, name) => {
    const mocked = t.mock.method(globalThis, "fetch", async () => ({ok: true, blob: async () => file}));
    return skyline({latitude: 46.5, longitude: 9.5, tiles: `https://${name}.example.org`}).finally(() => mocked.mock.restore());
  };
  const good = pngHead(256, 256, "IHDR");
  const refused = {
    wide: pngHead(1025, 256, "IHDR"),
    high: pngHead(256, 1025, "IHDR"),
    hidden: pngHead(256, 256, "CgBI"),
    short: good.slice(0, 23),
    foreign: new Blob([new Uint8Array(1), good.slice(1)]),
    halfway: new Blob([good.slice(0, 4), new Uint8Array(4), good.slice(8)]),
  };
  for (const [name, file] of Object.entries(refused)) {
    await assert.rejects(asked(file, name), /is no PNG of at most 1024 pixels a side/);
    assert.equal(unpacked.length, 0, `${name}: the browser got the file`);
  }
  await assert.rejects(asked(pngHead(1024, 1024, "IHDR"), "largest"), {name: "InvalidStateError"});
  assert.ok(unpacked.length > 0);
});

test("a place outside the globe is refused before any tile is asked for", async () => {
  const seen = [];
  for (const [latitude, longitude] of [[90.01, 0], [-90.01, 0], [90.001, 0], [-90.001, 0], [0, 360.01], [0, 360.001], [0, -360.001], [0, 1e18], [0, -Infinity], [NaN, 0]]) {
    const tiles = elevationTiles(() => 0, seen);
    await assert.rejects(skyline({latitude, longitude, tiles}), RangeError);
    await assert.rejects(ridges({latitude, longitude, tiles, bands: [100]}), RangeError);
    await assert.rejects(ground({latitude, longitude, size: 9, tiles: colourTiles(seen)}), RangeError);
  }
  const tiles = async (...tile) => {
    seen.push(tile);
    return {width: 1, height: 1, data: new Uint8ClampedArray(4)};
  };
  for (const [latitude, longitude] of [["9", "35"], [9, "35"], ["9", 35], [9, null]]) {
    await assert.rejects(ground({latitude, longitude, size: 9, tiles}), RangeError);
  }
  assert.deepEqual(seen, []);
});

test("aborting one of two calls for the same place leaves the other one right", async () => {
  const place = {latitude: 46.5, longitude: 9.5};
  const field = hillField(place, dice(5));
  const load = fieldTiles(field);
  const controller = new AbortController();
  const tiles = async (layer, zoom, x, y, signal) => {
    const tile = await load(layer, zoom, x, y);
    signal?.throwIfAborted();
    return tile;
  };
  const aborted = skyline({...place, tiles, signal: controller.signal});
  const kept = skyline({...place, tiles});
  controller.abort();
  await assert.rejects(aborted, {name: "AbortError"});
  matches(await kept, place, heightOn(field));
});
