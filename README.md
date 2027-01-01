# horizon

The real skyline and a map of the surroundings for any place, as one small
ES module without dependencies, plus a same-origin tile proxy so the visitor's
place never reaches a third party.

## Library

`horizon.mjs` exports:

- `skyline({latitude, longitude, tiles, signal})`: resolves to 360 elevation
  angles in degrees, one per azimuth degree clockwise from north. Rays run
  every 100 m out to 25 km over Terrarium elevation tiles, with Earth
  curvature, 0.13 refraction and the eye 2 m above the ground. Heights
  between two pixels are interpolated; a pixel is 65 to 130 m wide, so a
  slope close by can be a few degrees off, a narrow gorge more than 10, and a
  sharp summit comes out lower than it is. Depths below sea level count as
  sea level, except in the dry basins the library knows, from the Dead Sea to
  Death Valley. Beyond 85.05 degrees north or south, where no tile exists, the
  ground counts as flat. A missing elevation tile rejects the call instead of
  drawing a gap. Results are
  kept in memory per tile source and place rounded to 0.01 degrees for the
  page's lifetime; nothing is stored on the visitor's device. The rays give
  way to the page every 8 ms, so a slow device scrolls and answers clicks
  meanwhile.
- `ridges({latitude, longitude, tiles, signal, bands})`: resolves to the
  ridges behind one another, so that a page can draw near hills darker and
  far mountains paler. `bands` lists rising distances in metres up to at
  most 25000, for example `[2000, 8000, 25000]`. The rays read the ground
  every 100 m, so each band must hold a multiple of 100; any other list is
  refused with a `RangeError`. Each band becomes one entry
  `{from, to, angles}`, the nearest first: `angles` holds 360 elevation
  angles like those of `skyline`, but only of the terrain beyond `from` and
  up to `to`. A nearer band can hide a farther one, so draw the farthest band
  first. The highest value over all bands is the skyline when the last band
  ends at 25000, so a page that calls `ridges` needs no second call for it.
  Method, limits and memory are those of `skyline`, with one answer kept per
  list of bands. It reads the same elevation tiles, so the page shows the
  same elevation credit.
- `ground({latitude, longitude, tiles, size, signal})`: resolves to a square
  `OffscreenCanvas` of `size` pixels, a canvas element where the browser has
  none (draw either with `drawImage` or read it with `getImageData`) with the
  map in an azimuthal equidistant layout, north up, the place at the centre
  and the 25 km skyline radius at the edge; outside that circle it stays
  transparent.
- `credits`: the attribution texts and links a page must show while it draws
  the tiles. `author` names horizon's author, `elevationHead` heads the
  elevation credit and `elevationNotices` lists its source notices, one
  string per source in the order of the tile set's attribution page;
  `elevation` is the head and the notices joined by `"; "`. `elevationUrl`,
  `map` and `mapUrl` hold the elevation attribution page, the map credit
  and its link.

`tiles` is the base URL of a tile service answering
`<tiles>/elevation/{z}/{x}/{y}.png` and `<tiles>/map/{z}/{x}/{y}.png`,
normally the `web-app-cst-horizon` proxy below. It may also be a function
`(layer, zoom, x, y, signal)` resolving to `{width, height, data}` RGBA
pixels, which tests and offline pages use. Each call loads at most 4 by 4
tiles at the highest zoom whose tile is at least 16.7 km wide at the place,
and rejects with an `AbortError` once `signal` aborts. All three reject a
place beyond 90 degrees of latitude or 360 degrees of longitude with a
`RangeError`; `ground` also one that comes as text instead of numbers. From
a tile service they take only PNG files of at most 1024 pixels a side, and
refuse any other file before the browser unpacks it.

```js
import {credits, ground, ridges, skyline} from "https://cdn.example.org/horizon.mjs";

const tiles = "https://horizon.example.org";
const profile = await skyline({latitude: 47.42, longitude: 10.98, tiles});
const layers = await ridges({latitude: 47.42, longitude: 10.98, tiles, bands: [2000, 8000, 25000]});
const map = await ground({latitude: 47.42, longitude: 10.98, tiles, size: 512});
```

## Tile proxy role

`ansible/roles/web-app-cst-horizon` is an Infinito.Nexus custom role. It
serves `horizon.<primary domain>` with `/elevation/` and `/map/`, caches
every tile in the front proxy as long as the upstream's caching headers
allow (30 days without them) and somebody asks for it once in seven days,
sends an identifying User-Agent and its own origin as referrer, strips
cookies and client identity, limits the requests of each client per second
and the tiles it fetches for a household per day, and grants CORS only to the
deployment's own origins. See its
[README](ansible/roles/web-app-cst-horizon/README.md).

## Development

```sh
node --test "tests/*.test.mjs" ".github/automerge/*.test.mjs"
```

The tests in `tests/proxy/` run the tile proxy in the web server of
Infinito.Nexus against a fake map service. They need Linux with IPv6, Docker,
the Python packages of `tests/proxy/stand/requirements.txt` and a checkout of
[infinito-nexus/core](https://github.com/infinito-nexus/core) at the commit
`ci.yml` names, in which they place two links. That repository has a licence
of its own, the `LICENSE.md` of the checkout: read it before you use core.
Horizon contains none of its files. The ports 5399, 8443, 18080 and 18443 must
be free. One test gives the loopback device of the machine seven addresses from
`2001:db8::/32`, the network for examples, and takes them away at its end.

```sh
export CORE_DIR=../core RENDER_DIR=/tmp/horizon-rendered
node tests/proxy/stand/render.mjs
node --test --test-concurrency=1 "tests/proxy/*.test.mjs"
```

Requirements live in [docs/requirements/](docs/requirements/); third-party
terms in [NOTICE.md](NOTICE.md).
