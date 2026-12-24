import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {posix} from "node:path";
import {docker, startStand, until} from "./stand/stand.mjs";
import {TILE, failure, hangUp, tileWith} from "./stand/upstream.mjs";
import {newTile, reader} from "./stand/visitor.mjs";

const SHORT = {"Cache-Control": "max-age=1"};
const LONG = {"Cache-Control": "max-age=3600"};

const MAX_BYTES = 2 ** 21;

const NOT_A_TILE = {
  "an error": failure(503),
  "a page with status 200": failure(200),
  "a tile with a Content-Encoding": tileWith({"Content-Encoding": "gzip"}),
  "a tile without a Content-Length": tileWith({"Transfer-Encoding": "chunked"}),
  "a tile above the size limit": {...tileWith({}), body: Buffer.alloc(MAX_BYTES + 1)},
  "a 304 nobody asked for": failure(304),
};

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

const fetches = (path) => stand.upstream.asked(path).length;

const once = async (path, answer) => {
  stand.upstream.answer = () => answer;
  return stand.tile(path, reader());
};

const expired = (path) =>
  until(async () => {
    const before = fetches(path);
    const response = await stand.tile(path, reader());
    return fetches(path) > before ? response : null;
  }, `the end of the short life of ${path}`);

const askedAgain = async (path) => {
  const before = fetches(path);
  await stand.tile(path, reader());
  return fetches(path) > before;
};

for (const layer of ["elevation", "map"]) {
  test(`the second request for a tile of ${layer} comes from the cache: the upstream saw one request`, async () => {
    const path = newTile(layer);
    const [first, second] = [await stand.tile(path, reader()), await stand.tile(path, reader())];
    assert.deepEqual([first.status, second.status], [200, 200]);
    assert.deepEqual(second.body, TILE);
    assert.equal(fetches(path), 1);
  });
}

const changedFiles = () => docker("diff", stand.container).trim().split("\n").map((line) => line.slice(2));

const cacheFolders = () => {
  const settings = docker("exec", stand.container, "openresty", "-T");
  return Object.fromEntries(Array.from(settings.matchAll(/proxy_cache_path (\S+) .*keys_zone=(\w+):/g), ([, folder, zone]) => [zone, folder]));
};

const within = (folder) => (file) => !posix.relative(folder, file).startsWith("..");

test("a tile lies in the folder of the zone horizon_cache and in no other place", async () => {
  const {horizon_cache: own, cache: shared} = cacheFolders();
  const before = new Set(changedFiles());
  const path = newTile("map");
  await stand.tile(path, reader());
  await stand.tile(path, reader());
  assert.equal(fetches(path), 1);
  const added = changedFiles().filter((file) => !before.has(file));
  assert.ok(added.length > 0);
  assert.deepEqual(added.filter((file) => !within(own)(file)), []);
  assert.ok(!added.some(within(shared)));
});

test("an expired tile is revalidated with a conditional request", async () => {
  const path = newTile("elevation");
  const marks = {ETag: '"first"', "Last-Modified": "Tue, 01 Dec 2026 00:00:00 GMT"};
  await once(path, tileWith({...SHORT, ...marks}));
  stand.upstream.answer = ({headers}) =>
    headers["if-none-match"] === marks.ETag ? {status: 304, headers: LONG} : tileWith(LONG);
  const renewed = await expired(path);
  assert.equal(renewed.status, 200);
  assert.deepEqual(renewed.body, TILE);
  const [, conditional] = stand.upstream.asked(path);
  assert.equal(conditional.headers["if-none-match"], marks.ETag);
  assert.equal(conditional.headers["if-modified-since"], marks["Last-Modified"]);
});

for (const status of [206, 400, 401, 403, 429, 500, 502, 504, 520]) {
  test(`an expired tile stays in use while the upstream answers ${status}`, async () => {
    const path = newTile("map");
    await once(path, tileWith(SHORT));
    stand.upstream.answer = () => failure(status);
    const old = await expired(path);
    assert.equal(old.status, 200);
    assert.deepEqual(old.body, TILE);
    assert.ok(await askedAgain(path));
  });
}

for (const [name, answer] of Object.entries({...NOT_A_TILE, "no answer": hangUp})) {
  test(`an expired tile stays in use while the upstream sends ${name}`, async () => {
    const path = newTile("map");
    await once(path, tileWith(SHORT));
    stand.upstream.answer = () => answer;
    const old = await expired(path);
    assert.equal(old.status, 200);
    assert.deepEqual(old.body, TILE);
    assert.ok(await askedAgain(path));
  });
}

test("a missing tile is kept as long as the upstream allows, and the visitor is not told", async () => {
  const path = newTile("map");
  const headers = {...SHORT, Expires: "Fri, 01 Jan 2100 00:00:00 GMT"};
  const missing = await once(path, {...failure(404), headers});
  assert.deepEqual([missing.status, missing.headers["cache-control"], missing.headers.expires], [404, undefined, undefined]);
  assert.equal(await askedAgain(path), false);
  stand.upstream.answer = () => tileWith({});
  const found = await expired(path);
  assert.equal(found.status, 200);
});

for (const status of [200, 404]) {
  for (const [name, value] of Object.entries({"Cache-Control": "no-store", Expires: "Thu, 01 Jan 2026 00:00:00 GMT"})) {
    test(`an answer ${status} the upstream forbids to store with ${name} is fetched every time`, async () => {
      const path = newTile("map");
      const answer = {...tileWith({[name]: value}), status};
      const [first, second] = [await once(path, answer), await once(path, answer)];
      assert.deepEqual([first.status, second.status], [status, status]);
      assert.equal(fetches(path), 2);
    });
  }
}

test("a tile of exactly the size limit is served", async () => {
  const largest = await once(newTile("map"), {...tileWith({}), body: Buffer.alloc(MAX_BYTES)});
  assert.deepEqual([largest.status, largest.body.length], [200, MAX_BYTES]);
});

test("an upstream cannot put a tile of its choice in place of the one asked for", async () => {
  const [path, other] = [newTile("map"), newTile("elevation")];
  const answer = await once(path, tileWith({"X-Accel-Redirect": other}));
  assert.equal(answer.status, 200);
  assert.deepEqual([fetches(path), fetches(other)], [1, 0]);
});

for (const [name, answer] of Object.entries(NOT_A_TILE)) {
  test(`${name} is not stored, whatever its caching headers say`, async () => {
    const path = newTile("map");
    const broken = await once(path, {...answer, headers: {...answer.headers, ...LONG}});
    assert.deepEqual([broken.status, broken.body.length], [502, 0]);
    const healthy = await once(path, tileWith({}));
    assert.deepEqual([healthy.status, fetches(path)], [200, 2]);
  });
}
