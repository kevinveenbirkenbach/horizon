import {placeOf, pointAt, travel} from "./reference.mjs";

const SIDE = 256;
const GLOBE = 6371000;
const METRES_PER_DEGREE = 111195;

export function dice(seed) {
  let state = seed;
  return (low, high) => {
    state = (state * 48271) % 2147483647;
    return low + ((high - low) * state) / 2147483647;
  };
}

export function hillField(place, roll) {
  const base = roll(0, 800);
  const hills = Array.from({length: 40}, () => {
    const radius = roll(800, 5000);
    return {top: travel(place, roll(0, 360), roll(0, 27000)), radius, rise: radius * roll(0.05, 0.4)};
  });
  return {base, hills};
}

function rise({top, radius, rise: peak}, point) {
  const gap = ((point[0] - top[0]) ** 2 + (point[1] - top[1]) ** 2 + (point[2] - top[2]) ** 2) * (GLOBE / radius) ** 2;
  return gap < 1 ? peak * (1 - gap) ** 2 : 0;
}

export function heightOn({base, hills}) {
  return (point) => hills.reduce((height, hill) => height + rise(hill, point), base);
}

export const mercator = {
  column: (longitude, zoom) => ((longitude + 180) / 360) * SIDE * 2 ** zoom,
  row: (latitude, zoom) => (0.5 - Math.atanh(Math.sin((latitude * Math.PI) / 180)) / (2 * Math.PI)) * SIDE * 2 ** zoom,
  longitude: (column, zoom) => (column / (SIDE * 2 ** zoom)) * 360 - 180,
  latitude: (row, zoom) => (Math.atan(Math.exp(Math.PI * (1 - row / (SIDE * 2 ** (zoom - 1))))) * 360) / Math.PI - 90,
};

export function smoothed(heightAt, zoom) {
  const pixel = (column, row) => heightAt(pointAt(mercator.latitude(row + 0.5, zoom), mercator.longitude(column + 0.5, zoom)));
  const mix = (from, to, share) => from + (to - from) * share;
  return (point) => {
    const {latitude, longitude} = placeOf(point);
    const column = mercator.column(longitude, zoom) - 0.5;
    const row = mercator.row(latitude, zoom) - 0.5;
    const [left, upper] = [Math.floor(column), Math.floor(row)];
    const along = (line) => mix(pixel(left, line), pixel(left + 1, line), column - left);
    return mix(along(upper), along(upper + 1), row - upper);
  };
}

export function paint(data, index, height) {
  const level = Math.round((height + 32768) * 256);
  data[index] = level >> 16;
  data[index + 1] = (level >> 8) & 255;
  data[index + 2] = level & 255;
  data[index + 3] = 255;
}

function hillBox({top, radius}, zoom, x, y) {
  const {latitude, longitude} = placeOf(top);
  const tall = radius / METRES_PER_DEGREE;
  const wide = (tall / Math.cos(((Math.abs(latitude) + tall) * Math.PI) / 180)) * 1.01;
  const turns = Math.round((mercator.longitude((x + 0.5) * SIDE, zoom) - longitude) / 360) * 360;
  const clip = (value) => Math.max(0, Math.min(SIDE, value));
  return {
    left: clip(Math.floor(mercator.column(longitude + turns - wide, zoom) - x * SIDE)),
    right: clip(Math.ceil(mercator.column(longitude + turns + wide, zoom) - x * SIDE)),
    upper: clip(Math.floor(mercator.row(latitude + tall, zoom) - y * SIDE)),
    lower: clip(Math.ceil(mercator.row(latitude - tall, zoom) - y * SIDE)),
  };
}

export function meridianTiles(heightAtLongitude) {
  return async (layer, zoom, x) => {
    const data = new Uint8ClampedArray(SIDE * SIDE * 4);
    for (let column = 0; column < SIDE; column += 1) {
      paint(data, column * 4, heightAtLongitude(mercator.longitude(x * SIDE + column + 0.5, zoom)));
    }
    for (let row = 1; row < SIDE; row += 1) {
      data.copyWithin(row * SIDE * 4, 0, SIDE * 4);
    }
    return {width: SIDE, height: SIDE, data};
  };
}

function raise(heights, hill, zoom, x, y) {
  const {left, right, upper, lower} = hillBox(hill, zoom, x, y);
  for (let row = upper; row < lower; row += 1) {
    const latitude = mercator.latitude(y * SIDE + row + 0.5, zoom);
    for (let column = left; column < right; column += 1) {
      heights[row * SIDE + column] += rise(hill, pointAt(latitude, mercator.longitude(x * SIDE + column + 0.5, zoom)));
    }
  }
}

export function landTiles(heightAt) {
  return async (layer, zoom, x, y) => {
    const data = new Uint8ClampedArray(SIDE * SIDE * 4);
    for (let row = 0; row < SIDE; row += 1) {
      const latitude = mercator.latitude(y * SIDE + row + 0.5, zoom);
      for (let column = 0; column < SIDE; column += 1) {
        paint(data, (row * SIDE + column) * 4, heightAt(pointAt(latitude, mercator.longitude(x * SIDE + column + 0.5, zoom))));
      }
    }
    return {width: SIDE, height: SIDE, data};
  };
}

export function fieldTiles({base, hills}) {
  return async (layer, zoom, x, y) => {
    const heights = new Float64Array(SIDE * SIDE).fill(base);
    for (const hill of hills) {
      raise(heights, hill, zoom, x, y);
    }
    const data = new Uint8ClampedArray(SIDE * SIDE * 4);
    paint(data, 0, base);
    const pixels = new Uint32Array(data.buffer).fill(new Uint32Array(data.buffer)[0]);
    pixels.forEach((_, index) => heights[index] === base || paint(data, index * 4, heights[index]));
    return {width: SIDE, height: SIDE, data};
  };
}
