# Notice

horizon is released under the MIT licence (see `LICENSE`). It ships no
third-party data. At run time it reads tiles from the upstreams its role
proxies; a page that draws them must show their attribution, which the
library exports as `credits`.

## Elevation: Terrain Tiles

- **Name**: Terrain Tiles, Terrarium encoding, built by Mapzen (Tilezen
  joerd) and hosted by Amazon Web Services as AWS Open Data.
- **URL**: <https://registry.opendata.aws/terrain-tiles/>,
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`
- **Sources and attribution**: SRTM, GMTED2010, ETOPO1, NED, 3DEP,
  ArcticDEM, EU-DEM and further national models, each with its own terms
  listed in
  <https://github.com/tilezen/joerd/blob/master/docs/attribution.md>.

## Map: OpenStreetMap

- **Name**: OpenStreetMap standard tile layer
- **URL**: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`
- **Attribution**: "© OpenStreetMap contributors", data under the Open
  Database License; see <https://www.openstreetmap.org/copyright>.
- **Usage policy**: <https://operations.osmfoundation.org/policies/tiles/>.
  The role meets it with a caching proxy that honours the server's
  caching headers and revalidates expired tiles, an identifying
  User-Agent naming the deployment, its own origin as referrer, a
  per-client rate limit and the attribution above; heavy use
  needs an own tile server or a commercial provider set through
  `HORIZON_MAP_UPSTREAM`.
