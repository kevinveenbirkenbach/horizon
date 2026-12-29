# Notice

horizon, by Kevin Veen-Birkenbach, is released under the MIT licence (see
`LICENSE`). It ships no third-party data. At run time it reads tiles from
the upstreams its role proxies; a page that draws them must show their
attribution, which the library exports as `credits`.

## Elevation: Terrain Tiles

- **Name**: Terrain Tiles, Terrarium encoding, built by Mapzen (Tilezen
  joerd) and hosted by Amazon Web Services as AWS Open Data.
- **URL**: <https://registry.opendata.aws/terrain-tiles/>,
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`
- **Attribution**: one notice per source, word for word as the "Required
  attribution" block of `docs/attribution.md` in `tilezen/joerd` states
  them at commit `0b86765156d0612d837548c2cf70376c43b3405c`, read on
  2026-12-16; each source's licence is listed in
  <https://github.com/tilezen/joerd/blob/master/docs/attribution.md>.
  - ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736
  - Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017
  - Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich
  - Canada terrain data contains information licensed under the Open Government Licence – Canada
  - Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers
  - Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration
  - Mexico terrain data source: INEGI, Continental relief, 2016
  - New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)
  - Norway terrain data © Kartverket
  - United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved
  - United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
- **Provider licences**, as the attribution page of Terrain Tiles names
  them, read on 2026-12-23:
  - Australia: CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>)
  - Austria: CC BY 3.0 AT
    (<https://creativecommons.org/licenses/by/3.0/at/>)
  - Canada: Open Government Licence – Canada
    (<https://open.canada.ca/en/open-government-licence-canada>)
  - Mexico: INEGI, free use of information
    (<https://www.inegi.org.mx/inegi/terminos.html>)
  - New Zealand: CC BY 3.0 NZ
    (<https://creativecommons.org/licenses/by/3.0/nz/>)
  - Norway: CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>)
  - United Kingdom: Open Government Licence v3.0
    (<https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/>)
  - Europe: EU-DEM, attribution to Copernicus
  - ArcticDEM: use, distribution and change without permission
  - ETOPO1, 3DEP, GMTED2010 and SRTM: public domain
- **Changes**: Terrain Tiles merges the providers' data into one grid of
  tiles; horizon computes the skyline and its ridges from those tiles. No
  provider endorses horizon.

## Map: OpenStreetMap

- **Name**: OpenStreetMap standard tile layer
- **URL**: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`
- **Attribution**: "© OpenStreetMap contributors", data under the Open
  Database License; see <https://www.openstreetmap.org/copyright>. A page
  that draws the map shows this line on the map or next to it, visible
  without a click and linked to that address
  (<https://osmfoundation.org/wiki/Licence/Attribution_Guidelines>).
- **Usage policy**: <https://operations.osmfoundation.org/policies/tiles/>.
  The role meets it with a caching proxy that honours the server's
  caching headers and revalidates expired tiles, an identifying
  User-Agent naming the deployment, its own origin as referrer, a
  per-client rate limit and the attribution above; heavy use
  needs an own tile server or a commercial provider set through
  `HORIZON_MAP_UPSTREAM`.
