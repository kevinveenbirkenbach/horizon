import {once} from "node:events";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Worker} from "node:worker_threads";

const BANDS = [-80, -60, -40, -20, 0, 20, 40, 60];
const comparisons = BANDS.map((south) => once(new Worker(new URL("./land/truth.mjs", import.meta.url), {workerData: south}), "message"));
const middle = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

for (const [index, south] of BANDS.entries()) {
  test(`the skyline agrees with a second computation on made-up hills between latitude ${south} and ${south + 20}`, async (t) => {
    const [rays] = await comparisons[index];
    const gaps = rays.map(({fromLand}) => fromLand);
    const largest = Math.max(...gaps);
    const visible = gaps.filter((gap) => gap >= 0.3).length / gaps.length;
    t.diagnostic(`${rays.length} rays: median ${middle(gaps).toFixed(3)}, largest ${largest.toFixed(2)}, 0.3 degrees or more ${(visible * 100).toFixed(1)} %`);
    for (const {place, azimuth, seen, fromPixels} of rays) {
      assert.ok(fromPixels <= 0.05, `${place.latitude}, ${place.longitude} at azimuth ${azimuth} is ${seen}, ${fromPixels} from the same pixels`);
    }
    assert.ok(middle(gaps) <= 0.05, `the median ray is ${middle(gaps)} from the land`);
    assert.ok(visible <= 0.25, `${visible} of the rays are visibly wrong`);
    assert.ok(largest <= 5, `the worst ray is ${largest} from the land`);
  });
}
