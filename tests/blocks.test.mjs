import {test} from "node:test";
import assert from "node:assert/strict";
import {ridges, skyline} from "../horizon.mjs";
import {dice, fieldTiles, hillField} from "./land/landscape.mjs";

const ALPS = {latitude: 46.5, longitude: 9.5};
const HILLS = hillField(ALPS, dice(23));
const LONGEST = 50;
const SLOW_READ = 861 / (360 * 250 * 4);

function slowDevice(context) {
  const device = {now: 0, load: fieldTiles(HILLS)};
  context.mock.method(performance, "now", () => device.now);
  device.tiles = async (...request) => {
    const {width, height, data} = await device.load(...request);
    const subarray = (from, to) => {
      device.now += SLOW_READ;
      return data.subarray(from, to);
    };
    return {width, height, data: {subarray}};
  };
  return device;
}

function page(context, device, turn) {
  const {port1, port2} = new MessageChannel();
  const seen = {longest: 0, last: device.now};
  const look = () => {
    seen.longest = Math.max(seen.longest, device.now - seen.last);
    seen.last = device.now;
    return seen.longest;
  };
  port1.onmessage = () => {
    look();
    turn?.();
    port2.postMessage(null);
  };
  port2.postMessage(null);
  context.after(() => port1.close());
  return look;
}

for (const [name, ask] of Object.entries({
  "the skyline": (request) => skyline(request),
  "the ridges": (request) => ridges({...request, bands: [2000, 8000, 25000]}),
})) {
  test(`on a device that needs 861 ms for ${name} the page never waits longer than ${LONGEST} ms, and the values stay the same`, async (context) => {
    const device = slowDevice(context);
    const longestWait = page(context, device);
    const slow = await ask({...ALPS, tiles: device.tiles});
    assert.ok(device.now > 800, `the whole call took ${device.now} ms`);
    const waited = longestWait();
    assert.ok(waited <= LONGEST, `the page waited ${waited} ms`);
    assert.deepEqual(slow, await ask({...ALPS, tiles: fieldTiles(HILLS)}));
  });
}

test("a page that leaves while the rays run ends the call, and a later call works the skyline out anew", async (context) => {
  const device = slowDevice(context);
  const leaving = new AbortController();
  page(context, device, () => device.now > 100 && leaving.abort());
  await assert.rejects(skyline({...ALPS, tiles: device.tiles, signal: leaving.signal}), {name: "AbortError"});
  const stopped = device.now;
  assert.ok(stopped < 400, `the rays went on until ${stopped} ms`);
  assert.equal((await skyline({...ALPS, tiles: device.tiles})).length, 360);
  assert.ok(device.now > stopped + 800);
});
