# Horizon tile proxy

## Description

A same-origin caching proxy for elevation and map tiles. Pages that draw the
real skyline or the map around a visitor with the `horizon` library load
their tiles here, so the upstream tile services never learn where the
visitor is.

## Overview

The role adds the vhost `horizon.<primary domain>` to the front proxy. It
answers only `/elevation/{z}/{x}/{y}.png` and `/map/{z}/{x}/{y}.png`; every
other path returns 404. Each tile is fetched once from its upstream and kept
30 days in the front proxy's shared cache (`X-Cache-Status: HIT` on later
requests). Upstream requests carry `HORIZON_USER_AGENT` and no cookie,
referrer, authorization or client identity. Clients are limited to
`HORIZON_RATE` requests per second with a burst of `HORIZON_BURST`, above
which they get HTTP 429. Cross-origin reads are granted only to origins
matching `HORIZON_CORS_ORIGIN_PATTERN`, by default the primary domain and its
subdomains.

## Configuration

| Variable | Default |
| --- | --- |
| `HORIZON_ELEVATION_UPSTREAM` | AWS Open Data Terrain Tiles, Terrarium encoding |
| `HORIZON_MAP_UPSTREAM` | OpenStreetMap standard tiles |
| `HORIZON_USER_AGENT` | `horizon-tile-proxy/0.1 (+https://github.com/kevinveenbirkenbach/horizon)` |
| `HORIZON_CORS_ORIGIN_PATTERN` | `https://` plus the primary domain or one of its subdomains |
| `HORIZON_RATE` | 10 requests per second |
| `HORIZON_BURST` | 64 requests |

The shared cache evicts a tile that nobody requested for 14 days, the
inactive limit of the front proxy's cache zone.

## Credits

- Elevation: Terrain Tiles by Mapzen and AWS Open Data, from SRTM,
  GMTED2010, ETOPO1, NED, 3DEP, ArcticDEM, EU-DEM and others; see
  <https://github.com/tilezen/joerd/blob/master/docs/attribution.md>.
- Map: © OpenStreetMap contributors, see
  <https://www.openstreetmap.org/copyright>. The OpenStreetMap tile usage
  policy (<https://operations.osmfoundation.org/policies/tiles/>) allows
  this caching proxy; heavy use needs an own tile server set through
  `HORIZON_MAP_UPSTREAM`.

## Further Resources

- Library and requirements: <https://github.com/kevinveenbirkenbach/horizon>
