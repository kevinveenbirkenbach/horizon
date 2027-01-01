import {parentPort, workerData} from "node:worker_threads";
import {skyline, zoomFor} from "../../horizon.mjs";
import {dice, fieldTiles, heightOn, hillField, smoothed} from "./landscape.mjs";
import {referenceAngle, stepsOut} from "./reference.mjs";

const FIELDS = 25;
const SPREAD = 15;
const FINE = stepsOut(10, 50);
const COARSE = stepsOut(100, 100);

async function compareField(place, field, first) {
  const land = heightOn(field);
  const pixels = smoothed(land, zoomFor(place.latitude));
  const profile = await skyline({...place, tiles: fieldTiles(field)});
  const rays = [];
  for (let azimuth = first; azimuth < 360; azimuth += SPREAD) {
    const seen = profile[azimuth];
    rays.push({
      place,
      azimuth,
      seen,
      fromLand: Math.abs(seen - referenceAngle(land, place, azimuth, FINE)),
      fromPixels: Math.abs(seen - referenceAngle(pixels, place, azimuth, COARSE)),
    });
  }
  return rays;
}

export async function compareBand(south) {
  const roll = dice(south + 1000);
  const rays = [];
  for (let index = 0; index < FIELDS; index += 1) {
    const place = {latitude: Math.round(roll(south, south + 20) * 100) / 100, longitude: Math.round(roll(-180, 180) * 100) / 100};
    rays.push(...(await compareField(place, hillField(place, roll), index % SPREAD)));
  }
  return rays;
}

parentPort?.postMessage(await compareBand(workerData));
