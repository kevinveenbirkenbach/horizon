# horizon

The real skyline and a map of the surroundings for any place, as one small
ES module without dependencies, plus a same-origin tile proxy so the visitor's
place never reaches a third party.

## Library

`horizon.mjs` exports:

- `skyline({latitude, longitude, tiles, signal})`: resolves to 360 elevation
  angles in degrees, one per azimuth degree clockwise from north. Rays run
  every 100 m out to 25 km over Terrarium elevation tiles, with Earth
  curvature, 0.13 refraction and the eye 2 m above the ground. Results are
  kept in `localStorage` per place rounded to 0.01 degrees for `CACHE_DAYS` days;
  an older entry is removed and computed again.
- `ground({latitude, longitude, tiles, size, signal})`: resolves to a square
  canvas of `size` pixels with the map in an azimuthal equidistant layout,
  north up, the place at the centre and the 25 km skyline radius at the
  edge; outside that circle it stays transparent.
- `credits`: the attribution texts and links a page must show while it draws
  the tiles.

`tiles` is the base URL of a tile service answering
`<tiles>/elevation/{z}/{x}/{y}.png` and `<tiles>/map/{z}/{x}/{y}.png`,
normally the `web-app-cst-horizon` proxy below. It may also be a function
`(layer, zoom, x, y, signal)` resolving to `{width, height, data}` RGBA
pixels, which tests and offline pages use. Both calls load at most 4 by 4
tiles at the highest zoom whose tile is at least 16.7 km wide at the place,
and reject with an `AbortError` once `signal` aborts.

```js
import {credits, ground, skyline} from "https://cdn.example.org/horizon.mjs";

const tiles = "https://horizon.example.org";
const profile = await skyline({latitude: 47.42, longitude: 10.98, tiles});
const map = await ground({latitude: 47.42, longitude: 10.98, tiles, size: 512});
```

## Tile proxy role

`ansible/roles/web-app-cst-horizon` is an Infinito.Nexus custom role. It
serves `horizon.<primary domain>` with `/elevation/` and `/map/`, caches
every tile 30 days in the front proxy, sends an identifying User-Agent,
strips cookies, referrer and client identity, rate-limits per client and
grants CORS only to the deployment's own origins. See its
[README](ansible/roles/web-app-cst-horizon/README.md).

## Development

```sh
node --test tests/
```

Requirements live in [docs/requirements/](docs/requirements/); third-party
terms in [NOTICE.md](NOTICE.md).
