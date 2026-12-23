import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {startStand, until} from "./stand/stand.mjs";
import {TILE, failure, hangUp, tileWith} from "./stand/upstream.mjs";
import {newTile, reader} from "./stand/visitor.mjs";

const SHORT = {"Cache-Control": "max-age=1"};
const LONG = {"Cache-Control": "max-age=3600"};

const NOT_A_TILE = {
  "an error": failure(503),
  "a page with status 200": failure(200),
  "a tile with a Content-Encoding": tileWith({"Content-Encoding": "gzip"}),
  "a 304 nobody asked for": failure(304),
};

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

const cacheStatus = ({headers}) => headers["x-cache-status"];

const once = async (path, answer) => {
  stand.upstream.answer = () => answer;
  return stand.tile(path, reader());
};

const expired = (path) =>
  until(async () => {
    const response = await stand.tile(path, reader());
    return cacheStatus(response) === "HIT" ? null : response;
  }, `the end of the short life of ${path}`);

for (const layer of ["elevation", "map"]) {
  test(`the second request for a tile of ${layer} is a hit and the upstream saw one request`, async () => {
    const path = newTile(layer);
    const [first, second] = [await stand.tile(path, reader()), await stand.tile(path, reader())];
    assert.deepEqual([first.status, second.status], [200, 200]);
    assert.deepEqual([cacheStatus(first), cacheStatus(second)], ["MISS", "HIT"]);
    assert.deepEqual(second.body, TILE);
    assert.equal(stand.upstream.asked(path.replace(`/${layer}`, "")).length, 1);
  });
}

test("an expired tile is revalidated with a conditional request", async () => {
  const path = newTile("elevation");
  const marks = {ETag: '"first"', "Last-Modified": "Tue, 01 Dec 2026 00:00:00 GMT"};
  await once(path, tileWith({...SHORT, ...marks}));
  stand.upstream.answer = ({headers}) =>
    headers["if-none-match"] === marks.ETag ? {status: 304, headers: LONG} : tileWith(LONG);
  const renewed = await expired(path);
  assert.deepEqual([renewed.status, cacheStatus(renewed)], [200, "REVALIDATED"]);
  assert.deepEqual(renewed.body, TILE);
  const [, conditional] = stand.upstream.asked(path.replace("/elevation", ""));
  assert.equal(conditional.headers["if-none-match"], marks.ETag);
  assert.equal(conditional.headers["if-modified-since"], marks["Last-Modified"]);
});

for (const status of [206, 400, 401, 403, 429, 500, 502, 504, 520]) {
  test(`an expired tile stays in use while the upstream answers ${status}`, async () => {
    const path = newTile("map");
    await once(path, tileWith(SHORT));
    stand.upstream.answer = () => failure(status);
    const old = await expired(path);
    assert.deepEqual([old.status, cacheStatus(old)], [200, "STALE"]);
    assert.deepEqual(old.body, TILE);
  });
}

for (const [name, answer] of Object.entries({...NOT_A_TILE, "no answer": hangUp})) {
  test(`an expired tile stays in use while the upstream sends ${name}`, async () => {
    const path = newTile("map");
    await once(path, tileWith(SHORT));
    stand.upstream.answer = () => answer;
    const old = await expired(path);
    assert.deepEqual([old.status, cacheStatus(old)], [200, "STALE"]);
    assert.deepEqual(old.body, TILE);
  });
}

test("a missing tile is kept as long as the upstream allows, and the visitor is not told", async () => {
  const path = newTile("map");
  const headers = {...SHORT, Expires: "Fri, 01 Jan 2100 00:00:00 GMT"};
  const missing = await once(path, {...failure(404), headers});
  assert.deepEqual([missing.status, missing.headers["cache-control"], missing.headers.expires], [404, undefined, undefined]);
  stand.upstream.answer = () => tileWith({});
  const found = await expired(path);
  assert.deepEqual([found.status, cacheStatus(found)], [200, "EXPIRED"]);
});

for (const status of [200, 404]) {
  for (const [name, value] of Object.entries({"Cache-Control": "no-store", Expires: "Thu, 01 Jan 2026 00:00:00 GMT"})) {
    test(`an answer ${status} the upstream forbids to store with ${name} is fetched every time`, async () => {
      const path = newTile("map");
      const answer = {...tileWith({[name]: value}), status};
      const [first, second] = [await once(path, answer), await once(path, answer)];
      assert.deepEqual([first.status, second.status], [status, status]);
      assert.deepEqual([cacheStatus(first), cacheStatus(second)], ["MISS", "MISS"]);
    });
  }
}

test("an upstream cannot put a tile of its choice in place of the one asked for", async () => {
  const [path, other] = [newTile("map"), newTile("elevation")];
  const answer = await once(path, tileWith({"X-Accel-Redirect": other}));
  assert.deepEqual([answer.status, cacheStatus(answer)], [200, "MISS"]);
  assert.equal(stand.upstream.asked(other.replace("/elevation", "")).length, 0);
});

for (const [name, answer] of Object.entries(NOT_A_TILE)) {
  test(`${name} is not stored, whatever its caching headers say`, async () => {
    const path = newTile("map");
    const broken = await once(path, {...answer, headers: {...answer.headers, ...LONG}});
    assert.deepEqual([broken.status, broken.body.length], [502, 0]);
    const healthy = await once(path, tileWith({}));
    assert.deepEqual([healthy.status, cacheStatus(healthy)], [200, "MISS"]);
  });
}
