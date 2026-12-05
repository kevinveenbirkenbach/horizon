import {afterEach, beforeEach, test} from "node:test";
import assert from "node:assert/strict";
import {TILE, ground, project, zoomFor} from "../horizon.mjs";
import {FakeCanvas, colourTiles} from "./tiles.mjs";

const BERLIN = {latitude: 52.5, longitude: 13.4};
const pixel = (image, column, row) => [...image.data.subarray((row * image.width + column) * 4, (row * image.width + column) * 4 + 4)];

beforeEach(() => {
  globalThis.OffscreenCanvas = FakeCanvas;
});

afterEach(() => {
  delete globalThis.OffscreenCanvas;
});

test("the centre pixel of the ground comes from the map tile that holds the place", async () => {
  const canvas = await ground({...BERLIN, size: 65, tiles: colourTiles([])});
  const zoom = zoomFor(BERLIN.latitude);
  const at = project(BERLIN.latitude, BERLIN.longitude, zoom);
  assert.deepEqual(pixel(canvas.image, 32, 32), [Math.floor(at.x / TILE) % 256, Math.floor(at.y / TILE) % 256, zoom, 255]);
});

test("north is up and the corners outside the skyline radius stay transparent", async () => {
  const canvas = await ground({...BERLIN, size: 65, tiles: colourTiles([])});
  const zoom = zoomFor(BERLIN.latitude);
  const top = pixel(canvas.image, 32, 0);
  const bottom = pixel(canvas.image, 32, 64);
  assert.ok(top[1] <= bottom[1], `north row ${top[1]} must not lie south of ${bottom[1]}`);
  assert.equal(top[2], zoom);
  assert.deepEqual(pixel(canvas.image, 0, 0), [0, 0, 0, 0]);
});

test("the ground needs at most 4 by 4 map tiles and only map tiles", async () => {
  const seen = [];
  await ground({...BERLIN, size: 33, tiles: colourTiles(seen)});
  assert.ok(seen.length > 0 && seen.length <= 16, `${seen.length} tiles`);
  assert.ok(seen.every((name) => name.startsWith("map/")));
});

test("a size that is no whole pixel count fails early and names the option", async () => {
  await assert.rejects(ground({...BERLIN, size: 0, tiles: colourTiles([])}), /`size` must be/);
  await assert.rejects(ground({...BERLIN, size: 10.5, tiles: colourTiles([])}), /`size` must be/);
});

test("an aborted signal rejects the ground with an AbortError", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(ground({...BERLIN, size: 33, tiles: colourTiles([]), signal: controller.signal}), {name: "AbortError"});
});
