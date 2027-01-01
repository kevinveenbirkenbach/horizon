export const EARTH = 6371008.8;
export const REFRACTION = 0.13;
export const EYE = 2;
export const REACH = 25000;
export const STEP = 100;
export const TILE = 256;
export const MIN_TILE_METERS = 16700;
export const MAX_ZOOM = 11;
export const MAX_TILE_PIXELS = 1024;
export const SLICE_MS = 8;
const PNG = 0x89504e470d0a1a0an;
const IHDR = 0x49484452;
export const CIRCUMFERENCE = 40075016.686;
const ELEVATION_NOTICES = [
  "ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736",
  "Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017",
  "Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich",
  "Canada terrain data contains information licensed under the Open Government Licence – Canada",
  "Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers",
  "Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration",
  "Mexico terrain data source: INEGI, Continental relief, 2016",
  "New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)",
  "Norway terrain data © Kartverket",
  "United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved",
  "United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.",
];
export const credits = {
  author: "Kevin Veen-Birkenbach",
  get elevation() {
    return [this.elevationHead, ...this.elevationNotices].join("; ");
  },
  elevationHead: "Terrain Tiles: Mapzen and AWS Open Data",
  elevationNotices: ELEVATION_NOTICES,
  elevationUrl: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
  map: "© OpenStreetMap contributors",
  mapUrl: "https://www.openstreetmap.org/copyright",
};

const BASINS = [
  {name: "Dead Sea", south: 30.4, west: 35.15, north: 31.9, east: 35.8, lowest: -440},
  {name: "Jordan Valley", south: 31.9, west: 35.36, north: 33, east: 35.8, lowest: -440},
  {name: "Death Valley", south: 35.6, west: -117.3, north: 36.8, east: -116.5, lowest: -86},
  {name: "Salton Trough", south: 32.15, west: -116.4, north: 33.75, east: -115.1, lowest: -72},
  {name: "Turpan", south: 42.4, west: 88.3, north: 43.1, east: 90, lowest: -154},
  {name: "Lake Assal", south: 11.56, west: 42.3, north: 11.78, east: 42.5, lowest: -155},
  {name: "Danakil, south", south: 12.6, west: 40, north: 13.6, east: 41.4, lowest: -125},
  {name: "Danakil, middle", south: 13.6, west: 40, north: 14.25, east: 41, lowest: -125},
  {name: "Danakil, north", south: 14.25, west: 40, north: 14.7, east: 40.55, lowest: -125},
  {name: "Laguna del Carbón", south: -49.75, west: -68.6, north: -49.4, east: -68.1, lowest: -105},
  {name: "Qattara and Siwa", south: 28.6, west: 25, north: 30.45, east: 29.1, lowest: -133},
  {name: "Faiyum", south: 29, west: 30.25, north: 29.65, east: 31.1, lowest: -45},
  {name: "Lake Enriquillo", south: 18.35, west: -72, north: 18.6, east: -71.35, lowest: -46},
  {name: "Karagiye", south: 43.2, west: 51.45, north: 43.75, east: 51.95, lowest: -132},
  {name: "Caspian Sea", south: 36.4, west: 46.4, north: 47.6, east: 54.9, lowest: -29},
];

const RAD = Math.PI / 180;

export function zoomFor(latitude) {
  const fit = Math.floor(Math.log2((Math.cos(latitude * RAD) * CIRCUMFERENCE) / MIN_TILE_METERS));
  return Math.max(0, Math.min(MAX_ZOOM, fit));
}

export function project(latitude, longitude, zoom) {
  const size = TILE * 2 ** zoom;
  const phi = latitude * RAD;
  return {
    x: ((longitude + 180) / 360) * size,
    y: ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * size,
  };
}

export function unproject(x, y, zoom) {
  const size = TILE * 2 ** zoom;
  const n = Math.PI * (1 - (2 * y) / size);
  return {latitude: Math.atan(Math.sinh(n)) / RAD, longitude: (x / size) * 360 - 180};
}

export function destination(latitude, longitude, bearing, distance) {
  const delta = distance / EARTH;
  const theta = bearing * RAD;
  const phi = latitude * RAD;
  const lat = Math.asin(Math.sin(phi) * Math.cos(delta) + Math.cos(phi) * Math.sin(delta) * Math.cos(theta));
  const lon = longitude * RAD + Math.atan2(Math.sin(theta) * Math.sin(delta) * Math.cos(phi), Math.cos(delta) - Math.sin(phi) * Math.sin(lat));
  return {latitude: lat / RAD, longitude: ((((lon / RAD + 180) % 360) + 360) % 360) - 180};
}

export function tilesAround(latitude, longitude, zoom) {
  const span = REACH / EARTH / RAD;
  const wide = span / Math.max(Math.cos(latitude * RAD), 1e-6);
  const corner = (lat, lon) => project(Math.max(-85, Math.min(85, lat)), lon, zoom);
  const north = corner(latitude + span, longitude - wide);
  const south = corner(latitude - span, longitude + wide);
  const count = 2 ** zoom;
  const west = Math.floor(north.x / TILE);
  const east = Math.min(Math.floor(south.x / TILE), west + count - 1);
  const tiles = [];
  for (let y = Math.floor(north.y / TILE); y <= Math.floor(south.y / TILE); y += 1) {
    for (let x = west; x <= east; x += 1) {
      tiles.push({x: ((x % count) + count) % count, y});
    }
  }
  return tiles;
}

export function terrarium(pixel) {
  return pixel ? pixel[0] * 256 + pixel[1] + pixel[2] / 256 - 32768 : null;
}

export function rounded(latitude, longitude) {
  return {latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100};
}

async function smallPicture(file) {
  const head = new DataView(await file.slice(0, 24).arrayBuffer());
  const png = head.byteLength === 24 && head.getBigUint64(0) === PNG && head.getUint32(12) === IHDR;
  return png && Math.max(head.getUint32(16), head.getUint32(20)) <= MAX_TILE_PIXELS;
}

function fetcher(base) {
  const root = base.replace(/\/+$/, "");
  return async (layer, zoom, x, y, signal) => {
    const response = await fetch(`${root}/${layer}/${zoom}/${x}/${y}.png`, {signal, credentials: "omit", referrerPolicy: "no-referrer"});
    if (!response.ok) {
      throw new Error(`horizon: ${layer} tile ${zoom}/${x}/${y} answered HTTP ${response.status}`);
    }
    const file = await response.blob();
    if (!await smallPicture(file)) {
      throw new Error(`horizon: ${layer} tile ${zoom}/${x}/${y} is no PNG of at most ${MAX_TILE_PIXELS} pixels a side`);
    }
    const bitmap = await createImageBitmap(file, {colorSpaceConversion: "none", premultiplyAlpha: "none"});
    const paint = surface(bitmap.width, bitmap.height).getContext("2d", {willReadFrequently: true});
    paint.drawImage(bitmap, 0, 0);
    return paint.getImageData(0, 0, bitmap.width, bitmap.height);
  };
}

function reader(tiles) {
  if (typeof tiles === "function") {
    return tiles;
  }
  if (typeof tiles === "string" && tiles) {
    return fetcher(tiles);
  }
  throw new TypeError("horizon: `tiles` must be the base URL of a tile service or a loader function");
}

function surface(width, height) {
  if ("OffscreenCanvas" in globalThis) {
    return new OffscreenCanvas(width, height);
  }
  return Object.assign(document.createElement("canvas"), {width, height});
}

function refuseOutside({latitude, longitude}) {
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 360) {
    throw new RangeError("horizon: `latitude` must be a number within 90 and `longitude` one within 360 degrees of 0");
  }
}

async function layer(tiles, name, place, zoom, signal) {
  signal?.throwIfAborted();
  if (![place.latitude, place.longitude].every(Number.isFinite)) {
    throw new RangeError("horizon: `latitude` and `longitude` must be numbers");
  }
  refuseOutside(place);
  const read = reader(tiles);
  const wanted = tilesAround(place.latitude, place.longitude, zoom);
  const loaded = await Promise.all(wanted.map(({x, y}) => read(name, zoom, x, y, signal)));
  signal?.throwIfAborted();
  const count = 2 ** zoom;
  const found = new Map(wanted.map(({x, y}, index) => [y * count + x, loaded[index]]));
  const pick = (x, y) => {
    const column = Math.floor(x / TILE);
    const row = Math.floor(y / TILE);
    const tile = found.get(row * count + (((column % count) + count) % count));
    if (!tile) {
      return null;
    }
    const px = Math.min(tile.width - 1, Math.floor(((x - column * TILE) * tile.width) / TILE));
    const py = Math.min(tile.height - 1, Math.floor(((y - row * TILE) * tile.height) / TILE));
    const index = (py * tile.width + px) * 4;
    return tile.data.subarray(index, index + 4);
  };
  return {pick, loaded};
}

function lowestLevel({latitude, longitude}) {
  const turned = longitude - 360 * Math.round(longitude / 360);
  const basin = BASINS.find(({south, west, north, east}) => latitude >= south && latitude <= north && turned >= west && turned <= east);
  return basin ? basin.lowest : 0;
}

function relief({pick, loaded}, zoom, lowest) {
  if (!loaded.every((tile) => tile?.width > 0)) {
    throw new Error("horizon: an elevation tile came back empty, so the skyline would have a gap");
  }
  const grain = TILE / Math.max(...loaded.map((tile) => tile.width));
  return (latitude, longitude) => {
    const at = project(latitude, longitude, zoom);
    const x = at.x / grain - 0.5;
    const y = at.y / grain - 0.5;
    const left = Math.floor(x);
    const top = Math.floor(y);
    let sum = 0;
    let weight = 0;
    for (let corner = 0; corner < 4; corner += 1) {
      const column = left + (corner % 2);
      const row = top + Math.floor(corner / 2);
      const meters = terrarium(pick((column + 0.5) * grain, (row + 0.5) * grain));
      if (meters !== null) {
        const share = (1 - Math.abs(x - column)) * (1 - Math.abs(y - row));
        sum += Math.max(lowest, meters) * share;
        weight += share;
      }
    }
    return weight > 0 ? sum / weight : null;
  };
}

const profiles = new Map();

function rayAngles(height, place, eye, azimuth, bands) {
  const best = bands.map(() => -90);
  const end = bands[bands.length - 1];
  let band = 0;
  for (let distance = STEP; distance <= end; distance += STEP) {
    while (distance > bands[band]) {
      band += 1;
    }
    const spot = destination(place.latitude, place.longitude, azimuth, distance);
    const ground = height(spot.latitude, spot.longitude);
    if (ground !== null) {
      const drop = (distance * distance * (1 - REFRACTION)) / (2 * EARTH);
      best[band] = Math.max(best[band], Math.atan2(ground - eye - drop, distance) / RAD);
    }
  }
  return best;
}

export function rayAngle(height, place, eye, azimuth) {
  return rayAngles(height, place, eye, azimuth, [REACH])[0];
}

function giveWay() {
  return new Promise((resolve) => {
    const {port1, port2} = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

async function allRound(ray, signal) {
  const rays = [];
  let until = performance.now() + SLICE_MS;
  for (let azimuth = 0; azimuth < 360; azimuth += 1) {
    if (performance.now() >= until) {
      await giveWay();
      signal?.throwIfAborted();
      until = performance.now() + SLICE_MS;
    }
    rays.push(ray(azimuth));
  }
  return rays;
}

async function profile({latitude, longitude, tiles, signal}, bands) {
  const place = rounded(latitude, longitude);
  const key = [place.latitude.toFixed(2), place.longitude.toFixed(2), ...bands].join(",");
  signal?.throwIfAborted();
  refuseOutside({latitude, longitude});
  const kept = profiles.get(tiles)?.get(key);
  if (kept) {
    return kept;
  }
  const zoom = zoomFor(place.latitude);
  const height = relief(await layer(tiles, "elevation", place, zoom, signal), zoom, lowestLevel(place));
  const base = height(place.latitude, place.longitude);
  const terrain = (lat, lon) => {
    if (base === null) {
      return 0;
    }
    const meters = height(lat, lon);
    return meters === null ? base : meters;
  };
  const eye = terrain(place.latitude, place.longitude) + EYE;
  const rays = await allRound((azimuth) => rayAngles(terrain, place, eye, azimuth, bands), signal);
  const angles = bands.map((_, band) => rays.map((ray) => Math.round(ray[band] * 100) / 100));
  if (!profiles.has(tiles)) {
    profiles.set(tiles, new Map());
  }
  profiles.get(tiles).set(key, angles);
  return angles;
}

export async function skyline({latitude, longitude, tiles, signal}) {
  const [angles] = await profile({latitude, longitude, tiles, signal}, [REACH]);
  return [...angles];
}

function edgesOf(bands) {
  const edges = Array.isArray(bands) ? [0, ...bands] : [];
  const rising = edges.slice(1).every((to, band) => Number.isFinite(to) && Math.floor(to / STEP) > Math.floor(edges[band] / STEP));
  if (edges.length < 2 || !rising || edges[edges.length - 1] > REACH) {
    throw new RangeError(`horizon: \`bands\` must be a list of rising distances in metres with a multiple of ${STEP} in each band, the last at most ${REACH}`);
  }
  return edges;
}

export async function ridges({latitude, longitude, tiles, signal, bands}) {
  const edges = edgesOf(bands);
  const layers = await profile({latitude, longitude, tiles, signal}, edges.slice(1));
  return layers.map((angles, band) => ({from: edges[band], to: edges[band + 1], angles: [...angles]}));
}

export async function ground({latitude, longitude, tiles, size, signal}) {
  if (!Number.isInteger(size) || size < 2) {
    throw new RangeError("horizon: `size` must be an integer of at least 2 pixels");
  }
  const place = {latitude, longitude};
  const zoom = zoomFor(latitude);
  const {pick} = await layer(tiles, "map", place, zoom, signal);
  const canvas = surface(size, size);
  const paint = canvas.getContext("2d");
  const image = paint.createImageData(size, size);
  const scale = (2 * REACH) / size;
  const centre = size / 2;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const east = (column + 0.5 - centre) * scale;
      const north = (centre - row - 0.5) * scale;
      const distance = Math.hypot(east, north);
      if (distance > REACH) {
        continue;
      }
      const spot = destination(latitude, longitude, Math.atan2(east, north) / RAD, distance);
      const at = project(spot.latitude, spot.longitude, zoom);
      const pixel = pick(at.x, at.y);
      if (pixel) {
        image.data.set(pixel, (row * size + column) * 4);
      }
    }
  }
  paint.putImageData(image, 0, 0);
  return canvas;
}
