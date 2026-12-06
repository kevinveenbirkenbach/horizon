export const EARTH = 6371008.8;
export const REFRACTION = 0.13;
export const EYE = 2;
export const REACH = 25000;
export const STEP = 100;
export const TILE = 256;
export const MIN_TILE_METERS = 16700;
export const MAX_ZOOM = 15;
export const CIRCUMFERENCE = 40075016.686;
export const CACHE_PREFIX = "horizon:v1:";
export const CACHE_DAYS = 30;
export const DAY = 86400000;
export const credits = {
  elevation: "Terrain Tiles: Mapzen and AWS Open Data; ArcticDEM from DigitalGlobe, Inc. imagery, NSF awards 1043681, 1559691 and 1542736; © Commonwealth of Australia (Geoscience Australia) 2017; © offene Daten Österreichs, Digitales Geländemodell (DGM) Österreich; Open Government Licence – Canada; Copernicus data and information funded by the European Union, EU-DEM layers; ETOPO1 by U.S. NOAA; INEGI, Continental relief, 2016; Crown copyright 2011 Land Information New Zealand and the New Zealand Government; © Kartverket; © Environment Agency copyright and/or database right 2015; 3DEP, GMTED2010 and SRTM courtesy of the U.S. Geological Survey",
  elevationUrl: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
  map: "© OpenStreetMap contributors",
  mapUrl: "https://www.openstreetmap.org/copyright",
};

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
  const tiles = [];
  for (let y = Math.floor(north.y / TILE); y <= Math.floor(south.y / TILE); y += 1) {
    for (let x = Math.floor(north.x / TILE); x <= Math.floor(south.x / TILE); x += 1) {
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

function fetcher(base) {
  const root = base.replace(/\/+$/, "");
  return async (layer, zoom, x, y, signal) => {
    const response = await fetch(`${root}/${layer}/${zoom}/${x}/${y}.png`, {signal, credentials: "omit", referrerPolicy: "no-referrer"});
    if (!response.ok) {
      throw new Error(`horizon: ${layer} tile ${zoom}/${x}/${y} answered HTTP ${response.status}`);
    }
    const bitmap = await createImageBitmap(await response.blob(), {colorSpaceConversion: "none", premultiplyAlpha: "none"});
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

async function layer(tiles, name, place, zoom, signal) {
  signal?.throwIfAborted();
  const read = reader(tiles);
  const wanted = tilesAround(place.latitude, place.longitude, zoom);
  const loaded = await Promise.all(wanted.map(({x, y}) => read(name, zoom, x, y, signal)));
  signal?.throwIfAborted();
  const found = new Map(wanted.map(({x, y}, index) => [`${x}/${y}`, loaded[index]]));
  const count = 2 ** zoom;
  return (latitude, longitude) => {
    const at = project(latitude, longitude, zoom);
    const column = Math.floor(at.x / TILE);
    const row = Math.floor(at.y / TILE);
    const tile = found.get(`${((column % count) + count) % count}/${row}`);
    if (!tile) {
      return null;
    }
    const px = Math.min(tile.width - 1, Math.floor(((at.x - column * TILE) * tile.width) / TILE));
    const py = Math.min(tile.height - 1, Math.floor(((at.y - row * TILE) * tile.height) / TILE));
    const index = (py * tile.width + px) * 4;
    return tile.data.subarray(index, index + 4);
  };
}

function remembered(key) {
  try {
    const value = JSON.parse(globalThis.localStorage.getItem(key));
    if (Array.isArray(value?.profile) && value.profile.length === 360 && Date.now() - value.at < CACHE_DAYS * DAY) {
      return value.profile;
    }
    globalThis.localStorage.removeItem(key);
  } catch {
    return null;
  }
  return null;
}

function remember(key, profile) {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify({at: Date.now(), profile}));
  } catch {
    return;
  }
}

export function rayAngle(height, place, eye, azimuth) {
  let best = -90;
  for (let distance = STEP; distance <= REACH; distance += STEP) {
    const spot = destination(place.latitude, place.longitude, azimuth, distance);
    const ground = height(spot.latitude, spot.longitude);
    if (ground !== null) {
      const drop = (distance * distance * (1 - REFRACTION)) / (2 * EARTH);
      best = Math.max(best, Math.atan2(ground - eye - drop, distance) / RAD);
    }
  }
  return best;
}

export async function skyline({latitude, longitude, tiles, signal}) {
  const place = rounded(latitude, longitude);
  const key = `${CACHE_PREFIX}${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}`;
  signal?.throwIfAborted();
  const kept = remembered(key);
  if (kept) {
    return kept;
  }
  const pick = await layer(tiles, "elevation", place, zoomFor(place.latitude), signal);
  const height = (lat, lon) => terrarium(pick(lat, lon));
  const base = height(place.latitude, place.longitude);
  const eye = (base === null ? 0 : base) + EYE;
  const profile = Array.from({length: 360}, (_, azimuth) => Math.round(rayAngle(height, place, eye, azimuth) * 100) / 100);
  remember(key, profile);
  return profile;
}

export async function ground({latitude, longitude, tiles, size, signal}) {
  if (!Number.isInteger(size) || size < 2) {
    throw new RangeError("horizon: `size` must be an integer of at least 2 pixels");
  }
  const place = {latitude, longitude};
  const pick = await layer(tiles, "map", place, zoomFor(latitude), signal);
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
      const pixel = pick(spot.latitude, spot.longitude);
      if (pixel) {
        image.data.set(pixel, (row * size + column) * 4);
      }
    }
  }
  paint.putImageData(image, 0, 0);
  return canvas;
}
