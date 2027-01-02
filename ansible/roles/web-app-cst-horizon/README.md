# Horizon tile proxy

## Description

A same-origin caching proxy for elevation and map tiles. Pages that draw the
real skyline or the map around a visitor with the `horizon` library load
their tiles here, so the upstream tile services never see the visitor's
address or browser. A tile missing from the cache is still fetched from
upstream, which then learns the area of that tile, not who asked for it.

## Overview

The role adds the vhost `horizon.<primary domain>` to the front proxy. It
answers only `/elevation/{z}/{x}/{y}.png` and `/map/{z}/{x}/{y}.png` up to
zoom `HORIZON_MAX_ZOOM`, with `x` and `y` written without leading zeros and
below 2^z; every other path returns 404, also one that names a tile with
encoded characters, double slashes or dot segments. Tiles go only to
requests whose `Origin` matches `HORIZON_CORS_ORIGIN_PATTERN`, by default the
primary domain and its subdomains, which also get the CORS grant with
`Vary: Origin`, so a browser caches each tile per origin and asks again in a
second app, which the proxy answers from its cache; a missing or foreign
`Origin` gets 403. Each tile is fetched from its upstream, whose
TLS certificate is verified against `HORIZON_UPSTREAM_CA`, and kept in the
proxy's own cache zone, apart from the front proxy's shared one, as long as
the upstream's `Cache-Control` and `Expires` allow, 30 days when it sends
neither, but no longer than `HORIZON_CACHE_INACTIVE` after its last request;
an expired tile is revalidated with a conditional request. While the upstream
fails, refuses or limits the proxy, and while the proxy's own fetch limit is
reached, an expired tile stays in use. Only `GET` and `HEAD` reach a tile
path. No header, body or query of the visitor's request is forwarded:
upstream requests carry only `HORIZON_USER_AGENT`, the proxy's own origin as
referrer and the cache's conditional headers. Of the upstream's answer the
visitor gets the picture, its type and length, `ETag` and `Last-Modified`,
so a map service cannot set a cookie or name an address the browser would
call; a browser keeps a tile for 7 days. Only an answer 200
with the type `image/png`, without a `Content-Encoding` and with a
`Content-Length` of at most `HORIZON_TILE_MAX_BYTES` counts as a tile.
Of an answer 404 or 429 the visitor gets the status alone. Every other
answer of the upstream counts as an error, 502 without a text, also a
redirect, a page with the status 200, and a 304 the proxy did not ask for.
No request below `/elevation/` or `/map/` gets an access line, and the role's
servers write no error log, because a line there would hold the tile of a
visitor's home next to their address or the time of their visit; an upstream
that fails shows only as 502. The answers tell the browser to send no
referrer, and `/favicon.ico`, which a browser that shows a tile asks for, gets
no access line either. Every other request gets an access line, so an attack on
this address is seen. It is the line core writes for its other sites: address,
time, method, path without the query, status, size, browser, app, class of
request and a mark for the onion address, each text cut to core's longest
logged field. Only the referrer stays out, because it can name the page a
visitor came from, and the line stays the same when the front proxy runs in
debug mode. Address and browser can be personal data; a privacy notice should
name them. The fields come from Infinito.Nexus Core 18.1.0 or newer; on an
older core the role stops before it writes a file.
Clients, an IPv4 address or an IPv6 /64 network each, are limited to
`HORIZON_RATE` requests per second with a burst of
`HORIZON_BURST`; above it the answer is HTTP 429. For an IPv4 address or an
IPv6 /56 network, the unit a household holds, the proxy fetches at most
`HORIZON_DAY_LIMIT` tiles from the map services within 24 hours of the first
one. After that every tile gets HTTP 429, whether the cache holds it or not. A
tile the cache answers alone does not count, so an office behind one address
does not use up its day by changing between apps; asking the map service
whether an expired tile is still valid counts as one fetch.
For the day limit the proxy keeps that address or network and a number in
memory, not on disk, for at least 24 hours, and then until later requests
clear it away, which can take another day or, on a quiet proxy, longer; a
privacy notice should name this. A tile missing from the cache is fetched
through an internal server on the Unix socket `HORIZON_FETCH_SOCKET`, which
limits the upstream fetches of all clients together to `HORIZON_GLOBAL_RATE`
per second with a burst of `HORIZON_GLOBAL_BURST` and answers 429 above it;
cached tiles never count against that limit. An upstream gets 5 seconds to accept the connection
and 15 seconds to answer.

## Features

- **Private tiles:** The tile services see the proxy, never the address,
  browser or page of a visitor.
- **Own cache:** A tile is fetched once and kept as long as its service
  allows; an expired one stays in use while the service fails.
- **Own pages only:** Only pages of the deployment get tiles; every other
  origin gets 403.
- **Fair use:** Limits per client, per household and day, and for all clients
  together protect the tile services.
- **No tile in a log:** The proxy writes no access line for a tile and no
  error log.

## Configuration

The settings stand in `meta/services.yml` below `services.horizon`; an inventory
overrides them at `applications.web-app-cst-horizon.services.horizon`. Each
variable reads its setting.

| Variable | Setting | Default |
| --- | --- | --- |
| `HORIZON_ELEVATION_UPSTREAM` | `upstream.elevation` | AWS Open Data Terrain Tiles, Terrarium encoding |
| `HORIZON_MAP_UPSTREAM` | `upstream.map` | OpenStreetMap standard tiles |
| `HORIZON_USER_AGENT` | `upstream.user_agent` | names horizon, its repository and the primary domain |
| `HORIZON_CORS_ORIGIN_PATTERN` | `origin_pattern` | `https://` plus the primary domain or one of its subdomains |
| `HORIZON_UPSTREAM_CA` | `upstream.ca` | the front proxy image's public CA bundle |
| `HORIZON_MAX_ZOOM` | `tile.max_zoom` | 11, the library's highest zoom |
| `HORIZON_TILE_MAX_BYTES` | `tile.max_bytes` | 2 MiB per tile |
| `HORIZON_CACHE_KEYS_SIZE` | `cache.keys_size` | 20m of key index |
| `HORIZON_CACHE_MAX_SIZE` | `cache.max_size` | 2g on disk |
| `HORIZON_CACHE_INACTIVE` | `cache.inactive` | 7 days |
| `HORIZON_RATE` | `limits.client.rate` | 10 requests per second |
| `HORIZON_BURST` | `limits.client.burst` | 64 requests |
| `HORIZON_DAY_LIMIT` | `limits.household.day` | 640 tiles fetched in 24 hours per household |
| `HORIZON_GLOBAL_RATE` | `limits.global.rate` | 50 upstream fetches per second |
| `HORIZON_GLOBAL_BURST` | `limits.global.burst` | 200 upstream fetches |

The tile cache evicts a tile that nobody requested for
`HORIZON_CACHE_INACTIVE` and the oldest tiles beyond `HORIZON_CACHE_MAX_SIZE`.

## Tile sources

- Elevation: Terrain Tiles by Mapzen and AWS Open Data with every source
  notice of <https://github.com/tilezen/joerd/blob/master/docs/attribution.md>,
  as `credits.elevationNotices` of the library lists them.
- Map: © OpenStreetMap contributors, see
  <https://www.openstreetmap.org/copyright>. The OpenStreetMap tile usage
  policy (<https://operations.osmfoundation.org/policies/tiles/>) does not
  recommend own caching proxies; one in front of it must send a
  contactable User-Agent and honour the server's caching headers, which
  this proxy does with `HORIZON_USER_AGENT`, the upstream's
  `Cache-Control` and `Expires`, and conditional requests for expired
  tiles. Heavy use needs an own tile server set through
  `HORIZON_MAP_UPSTREAM`.

## Further Resources

- Library and requirements: <https://github.com/kevinveenbirkenbach/horizon>
