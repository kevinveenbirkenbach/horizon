const { test, expect } = require("@playwright/test");

const { decodeDotenvQuotedValue, expectHstsWhenTls, ownResponseHeaders, gotoOnion, normalizeBaseUrl } = require("./personas");
test.use({ ignoreHTTPSErrors: true });

const horizonBaseUrl = normalizeBaseUrl(process.env.HORIZON_BASE_URL || "");
const canonicalDomain = decodeDotenvQuotedValue(process.env.CANONICAL_DOMAIN);
const primaryDomain = decodeDotenvQuotedValue(process.env.PRIMARY_DOMAIN);
const TILE = "10/550/335.png";

test.beforeEach(async ({ page }) => {
  expect(horizonBaseUrl, "HORIZON_BASE_URL must be set").toBeTruthy();
  expect(canonicalDomain, "CANONICAL_DOMAIN must be set").toBeTruthy();
  expect(primaryDomain, "PRIMARY_DOMAIN must be set").toBeTruthy();
  await page.context().clearCookies();
});

test("the tile proxy answers on its canonical domain and refuses every other path", async ({ page }) => {
  const response = await gotoOnion(page, `${horizonBaseUrl}/`);
  expect(response, "Expected a root response").toBeTruthy();
  expect(response.status(), "the root serves no page").toBe(404);
  expect(response.url().includes(canonicalDomain), `Expected canonical domain "${canonicalDomain}"`).toBe(true);
  expectHstsWhenTls(await ownResponseHeaders(response), horizonBaseUrl, "Horizon");
  for (const path of ["/elevation/10/550/335.jpg", "/elevation/../etc/passwd", "/map/abc/1/2.png", "/tiles/10/550/335.png", "/map/16/1/2.png", "/map/12/1/2.png", "/elevation/99/1/2.png", "/map/1/2/0.png", "/elevation/10/0/1024.png", "/map/10/0550/335.png"]) {
    const refused = await page.request.get(`${horizonBaseUrl}${path}`, { headers: { Origin: `https://www.${primaryDomain}` } });
    expect(refused.status(), `${path} must not reach an upstream`).toBe(404);
  }
});

for (const layer of ["elevation", "map"]) {
  test(`a ${layer} tile is served as PNG and answered from the cache the second time`, async ({ page }) => {
    const headers = { Origin: `https://www.${primaryDomain}` };
    const first = await page.request.get(`${horizonBaseUrl}/${layer}/${TILE}`, { headers });
    expect(first.status()).toBe(200);
    expect(first.headers()["content-type"]).toContain("image/png");
    const second = await page.request.get(`${horizonBaseUrl}/${layer}/${TILE}`, { headers });
    expect(second.status()).toBe(200);
    expect(second.headers()["x-cache-status"], "the second request is a cache hit").toBe("HIT");
    expect(second.headers()["set-cookie"], "the proxy passes no upstream cookie").toBeUndefined();
  });
}

test("only the deployment's own origins get tiles; foreign, lookalike and missing origins get 403", async ({ page }) => {
  const own = `https://www.${primaryDomain}`;
  const allowed = await page.request.get(`${horizonBaseUrl}/elevation/${TILE}`, { headers: { Origin: own } });
  expect(allowed.status()).toBe(200);
  expect(allowed.headers()["access-control-allow-origin"]).toBe(own);
  expect(allowed.headers()["vary"], "a browser cache keeps one tile per origin").toMatch(/\bOrigin\b/);
  for (const origin of ["https://evil.example", `https://${primaryDomain}.evil.example`, null]) {
    const refused = await page.request.get(`${horizonBaseUrl}/elevation/${TILE}`, origin ? { headers: { Origin: origin } } : {});
    expect(refused.status(), `origin ${origin} must not get tiles`).toBe(403);
    expect(refused.headers()["access-control-allow-origin"], `origin ${origin} gets no CORS grant`).toBeUndefined();
  }
});
