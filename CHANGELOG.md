# Changelog

## [0.3.2] - 2027-01-01

Changed:

- Tile proxy: logs every request but tiles and the favicon; 0.3.1 logged none
- Tile proxy: tells the browser to send no referrer
- Role: one variant deploys the menu, the other leaves it out

Fixed:

- Role: passes the lint, variant and proxy tests of infinito-nexus/core 18

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): role, tile proxy, tests

## [0.3.1] - 2026-12-30

Changed:

- Role: passes the lint suite of infinito-nexus/core as a listed role
- Role: *services.horizon* in *meta/services.yml* holds the fifteen settings
- Role: *meta/legal.yml* declares that the day limit processes technical data

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): role, tile proxy, tests

## [0.3.0] - 2026-12-29

Added:

- Ridges: *ridges()* returns the hills in bands, from near to far
- Ridges: near hills can be drawn darker and far mountains paler

Fixed:

- Skyline: a place just off the globe, like 90.001 degrees, is refused
- Skyline: a page that changes its result no longer changes later answers

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): skyline, ridges, tests

## [0.2.1] - 2026-12-26

Changed:

- Tile proxy: *HORIZON_USER_AGENT* names no version; it said 0.1 until now
- Tests: visitor addresses in IPv6 form and the limit of a day are proven

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): tile proxy, tests

## [0.2.0] - 2026-12-24

Added:

- Tile proxy: 640 tiles a day per visitor (*HORIZON_DAY_LIMIT*), then HTTP 429
- Tile proxy: expired tiles stay in use while a map service fails
- Tile proxy: tiles over 2 MiB are refused (*HORIZON_TILE_MAX_BYTES*)
- Tests: every pull request proves that the tile proxy keeps a home private

Changed:

- Tile proxy: no tile request is logged and no visitor data goes upstream
- Tile proxy: only plain PNG tiles pass; no redirects, no error pages
- Skyline and map: a place outside the globe fails at once with an error
- Skyline and map: tiles over 1024 pixels are refused
- Tile proxy: *X-Cache-Status* is gone; unused tiles leave after 7 days
- Tile proxy: tiles live in a cache of their own with its own disk limit
- Notice: the licence of every elevation provider is named

Fixed:

- Skyline: slopes are smooth; up to 37.5 degrees wrong before, now 3.6
- Skyline: fifteen basins below sea level, like the Dead Sea, keep their depth
- Skyline: basins are also found for longitudes from 0 to 360 degrees
- Skyline: the poles count as flat instead of failing for lack of tiles
- Skyline: an empty elevation tile fails the call; it left a gap before

Upgrade notes:

- Tile proxy: the cache key is new; every tile is fetched once more
- Skyline: one view takes about 65 ms instead of 30 ms, once per place

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): skyline, tile proxy, tests, CI

## [0.1.1] - 2026-12-21

Changed:

- Tests: role Playwright spec moves to *tests/e2e/playwright*
- Tests: Infinito.Nexus now finds it where it looks for role-local tests

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): test layout

## [0.1.0] - 2026-12-21

First release; no earlier tag, so this covers the whole history.

Added:

- Library: *skyline()* returns the real horizon for any place, 360 angles
- Library: *ground()* draws a map of the surroundings, place at the centre
- Library: *credits* lists every elevation and map source with links
- Library: results cached in memory only; nothing kept on the device
- Tile proxy: *web-app-cst-horizon* role serves elevation and map tiles
- Tile proxy: caches tiles as long as the upstream allows, 30 days if silent
- Tile proxy: strips cookies and client identity, grants CORS to own origins
- Tile proxy: accepts only tiles the library requests, one global budget
- Tests: public test list as a check run on every pull request

Contributors:

- [Kevin Veen-Birkenbach](https://veen.world): library, tile proxy, CI
