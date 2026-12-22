# Changelog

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
