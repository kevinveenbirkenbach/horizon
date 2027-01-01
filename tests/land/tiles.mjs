import {EARTH, TILE, unproject} from "../../horizon.mjs";

const RAD = Math.PI / 180;

export function encode(height) {
  const value = Math.round(height) + 32768;
  return [Math.floor(value / 256), value % 256, 0, 255];
}

export function meters(from, to) {
  const east = (to.longitude - from.longitude) * Math.cos(from.latitude * RAD) * EARTH * RAD;
  const north = (to.latitude - from.latitude) * EARTH * RAD;
  return Math.hypot(east, north);
}

export function elevationTiles(heightAt, seen) {
  return async (layer, zoom, x, y) => {
    seen.push(`${layer}/${zoom}/${x}/${y}`);
    const data = new Uint8ClampedArray(TILE * TILE * 4);
    for (let row = 0; row < TILE; row += 1) {
      for (let column = 0; column < TILE; column += 1) {
        const spot = unproject(x * TILE + column + 0.5, y * TILE + row + 0.5, zoom);
        data.set(encode(heightAt(spot.latitude, spot.longitude)), (row * TILE + column) * 4);
      }
    }
    return {width: TILE, height: TILE, data};
  };
}

export function colourTiles(seen) {
  return async (layer, zoom, x, y) => {
    seen.push(`${layer}/${zoom}/${x}/${y}`);
    const data = new Uint8ClampedArray(TILE * TILE * 4);
    for (let index = 0; index < data.length; index += 4) {
      data.set([x % 256, y % 256, zoom, 255], index);
    }
    return {width: TILE, height: TILE, data};
  };
}

export function pngHead(width, height, first) {
  const head = new DataView(new ArrayBuffer(33));
  [0x89504e47, 0x0d0a1a0a, 13].forEach((value, index) => head.setUint32(index * 4, value));
  [...first].forEach((letter, index) => head.setUint8(12 + index, letter.charCodeAt(0)));
  head.setUint32(16, width);
  head.setUint32(20, height);
  return new Blob([head.buffer]);
}

export class FakeCanvas {
  image = null;

  constructor(width, height) {
    this.width = width;
    this.height = height;
  }

  getContext() {
    return {
      createImageData: (width, height) => ({width, height, data: new Uint8ClampedArray(width * height * 4)}),
      putImageData: (image) => {
        this.image = image;
      },
    };
  }
}
