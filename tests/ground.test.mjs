import {afterEach, beforeEach, test} from "node:test";
import assert from "node:assert/strict";
import {TILE, ground, project, zoomFor} from "../horizon.mjs";
import {landTiles} from "./land/landscape.mjs";
import {bearingAndDistance, placeOf, travel} from "./land/reference.mjs";
import {FakeCanvas, colourTiles} from "./land/tiles.mjs";

const BERLIN = {latitude: 52.5, longitude: 13.4};
const pixel = (image, column, row) => [...image.data.subarray((row * image.width + column) * 4, (row * image.width + column) * 4 + 4)];

const markedTiles = (mark) => landTiles((point) => (bearingAndDistance(mark, placeOf(point)).metres <= 400 ? 32767 : 0));

function middleOfMark({width, height, data}) {
  const marked = Array.from({length: width * height}, (_, index) => index).filter((index) => data[index * 4] === 255);
  const mean = (values) => values.reduce((sum, value) => sum + value + 0.5, 0) / values.length;
  return {count: marked.length, column: mean(marked.map((index) => index % width)), row: mean(marked.map((index) => Math.floor(index / width)))};
}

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

test("a mark 10 km north-east lies there on the ground, at the equator, at 65 N and across the date line", async () => {
  for (const place of [{latitude: 0, longitude: 20}, {latitude: 65, longitude: 25}, {latitude: 65, longitude: 179.95}, {latitude: -45, longitude: -179.99}]) {
    const mark = placeOf(travel(place, 45, 10000));
    const canvas = await ground({...place, size: 250, tiles: markedTiles(mark)});
    const {column, row, count} = middleOfMark(canvas.image);
    assert.ok(count > 0, `no mark at ${place.latitude}, ${place.longitude}`);
    const east = (column - 125) * 200;
    const north = (125 - row) * 200;
    assert.ok(Math.abs(east - 7071) <= 200 && Math.abs(north - 7071) <= 200, `${east} m east, ${north} m north at ${place.latitude}, ${place.longitude}`);
  }
});
