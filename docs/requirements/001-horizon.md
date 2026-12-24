# 001 - Horizon

## User Story

As a developer of a sky, a sunrise clock or a map view, I want one small
library that turns a place into its real skyline and a map of its
surroundings, served through my own domain, so that any page can show the
landscape around a visitor without telling a third party where they are.

## Decisions (operator-confirmed 2026-12-05; do not re-litigate)

1. **Repository**: `github.com/kevinveenbirkenbach/horizon`, MIT, created by
   the operator. It holds the library `horizon.mjs` and the Infinito.Nexus
   custom role at `ansible/roles/web-app-cst-horizon/`, which Core pulls
   like the cosmos role. Rejected: a module inside cosmos, because the
   operator wants a reusable tool in its own repository.
2. **Library API**: an ES module without dependencies exporting
   `skyline({latitude, longitude, tiles, signal})`, which resolves to 360
   elevation angles in degrees, one per azimuth degree from north, and
   `ground({latitude, longitude, tiles, size, signal})`, which resolves to a
   square canvas of the map in an azimuthal equidistant layout, north up,
   the place at its centre and the skyline radius at its edge, plus
   `credits`, the attribution strings to show.
3. **Skyline method**: Terrarium-encoded elevation tiles, rays every
   azimuth degree out to 25 km with Earth curvature and 0.13 refraction, the
   eye 2 m above the ground at the place. The zoom is the highest whose tile
   at the place's latitude is at least 16.7 km wide (zoom 11 near the
   equator, 10 at mid latitudes, 9 in the far north), so the 50 km circle
   never needs more than 4 by 4 tiles. Results are cached per tile source
   and place rounded to 0.01 degrees in memory for the page's lifetime
   (operator 2026-12-06: nothing on the visitor's device, § 25 TDDDG;
   rejected: `localStorage`, which stores the place without consent).
4. **Role**: `web-app-cst-horizon` runs an nginx cache in front of the
   upstreams under `/elevation/` and `/map/`, keeps tiles as long as the
   upstream's caching headers allow and revalidates expired ones (30 days
   when the upstream sends none; amended by 004, decision 11: a tile nobody
   asks for leaves after 7 days), sends an identifying User-Agent,
   rate-limits per client and answers with CORS for the configured origins
   only. Upstreams default to the AWS Open Data Terrain Tiles (no key, no
   usage cap) and the OpenStreetMap standard tiles, whose usage policy a
   caching proxy with attribution, a valid User-Agent and honoured caching
   headers meets; both are variables. Rejected: browsers calling the
   upstreams directly, because the upstream learns the visitor's place;
   a fixed 30-day cache that ignores the headers (operator 2026-12-06,
   decision fa83e3683a4c733d: OSM policy sections 3.2 and 5).
5. **Credits**: the role's README and `credits` name Mapzen/AWS Terrain
   Tiles with their source list and "© OpenStreetMap contributors".

## Approach

```mermaid
flowchart TD
    subgraph P["🧭 0 · Preparation"]
        P1["📋 Write requirement"] --> P2{"✅ Operator approves, repo created?"}
        P2 -- "✏️ corrections" --> P1
    end
    P2 -- "🤖 yes" --> A1
    subgraph A["📐 A · Library"]
        A1["⛰️ skyline + 🗺️ ground"] --> A2{"🧪 Unit tests on fixture tiles green?"}
        A2 -- "🔴 no: fix" --> A1
    end
    A2 -- "🟢 yes" --> B1
    subgraph B["🧱 B · Proxy role"]
        B1["🗄️ nginx cache role"] --> B2{"🧪 Core compose deploy + Playwright green?"}
        B2 -- "🔴 no: fix" --> B1
        B2 -- "🟢 yes" --> BF{"💬 Operator feedback?"}
        BF -- "✏️ changes" --> B1
    end
    BF -- "👍 fits" --> D1["🏁 Commit on OK, release, cosmos 005"]
```

## Acceptance Criteria

### Library

- [x] `skyline` on a fixture of a flat plain returns 360 values all within
  0.1 degrees of the curvature dip.
- [x] `skyline` on a fixture with a 1000 m hill 10 km east returns about
  5.7 degrees at azimuth 90, within 0.2 degrees.
- [x] `skyline` requests at most 16 tiles each for places at latitudes 0,
  31, 52, 60 and 70.
- [x] A second call for the same rounded place requests no tile.
- [x] `ground` returns a canvas whose centre pixel comes from the tile that
  contains the place.
- [x] An aborted `signal` rejects both calls with an `AbortError`.

### Role

- [x] A second request for the same tile is answered from the cache: the
  upstream sees one request (amended by 004, decision 11).
- [x] A request from an origin outside the configured list gets no
  `Access-Control-Allow-Origin` header.
- [x] Upstream requests carry the configured User-Agent.

### Tests

- Unit: `tests/skyline.test.mjs`, `tests/truth.test.mjs`,
  `tests/edges.test.mjs` and `tests/ground.test.mjs` on generated fixture
  tiles.
- Integration: the role's compose deploy in Core serves a cached tile.
- E2E: the role's `playwright.spec.js` loads a test page that draws the
  skyline from the deployed proxy.
