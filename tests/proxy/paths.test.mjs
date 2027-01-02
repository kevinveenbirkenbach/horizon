import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {startStand} from "./stand/stand.mjs";
import {newTile, reader} from "./stand/visitor.mjs";

const NO_TILES = {
  "a zoom above the limit": "/elevation/12/1/1.png",
  "a zoom far above the limit": "/elevation/99/1/1.png",
  "a negative zoom": "/elevation/-1/0/0.png",
  "x out of range": "/elevation/10/1024/1.png",
  "y out of range": "/elevation/10/1/1024.png",
  "x out of range at zoom 0": "/elevation/0/1/0.png",
  "a leading zero in the zoom": "/elevation/010/1/1.png",
  "a leading zero in x": "/elevation/10/01/1.png",
  "a leading zero in y": "/elevation/10/1/01.png",
  "an encoded slash": "/elevation/10/1%2F1.png",
  "an encoded digit": "/elevation/%31%30/1/1.png",
  "an encoded dot": "/elevation/10/1/1%2epng",
  "a double slash in front": "//elevation/10/1/1.png",
  "a double slash inside": "/elevation//10/1/1.png",
  "a dot segment": "/elevation/./10/1/1.png",
  "a second address": "/elevation/10/1/1.png@other.upstream.test/",
  "a path behind the tile": "/elevation/10/1/1.png/",
  "another picture format": "/elevation/10/1/1.jpg",
  "another layer": "/other/10/1/1.png",
  "capital letters": "/ELEVATION/10/1/1.png",
};

const REFUSED_BY_CORE = {
  "a parent segment": "/map/../elevation/10/1/1.png",
  "an encoded parent segment": "/map/%2e%2e/elevation/10/1/1.png",
  "a parent segment out of the tiles": "/elevation/10/1/../../../etc/passwd",
};

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

const assertNotFetched = async (path, options, expected) => {
  const before = stand.upstream.requests.length;
  assert.equal((await stand.tile(path, options)).status, expected);
  assert.equal(stand.upstream.requests.length, before);
};

for (const [paths, status] of [[NO_TILES, 404], [REFUSED_BY_CORE, 400]]) {
  for (const [label, path] of Object.entries(paths)) {
    test(`${label} answers ${status} and never reaches the upstream`, () => assertNotFetched(path, reader(), status));
  }
}

for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS", "PROPFIND"]) {
  test(`${method} never reaches the upstream`, () => assertNotFetched(newTile("elevation"), {...reader(), method}, 403));
}

for (const host of ["other.upstream.test", "localhost", "127.0.0.1"]) {
  test(`the host ${host} never reaches the upstream`, () => assertNotFetched(newTile("elevation"), {...reader(), Host: host}, 421));
}

test("GET and HEAD reach the upstream with the plain path of the tile", async () => {
  const [read, probed] = [newTile("elevation"), newTile("elevation")];
  assert.equal((await stand.tile(read, reader())).status, 200);
  assert.equal((await stand.tile(probed, {...reader(), method: "HEAD"})).status, 200);
  const seen = stand.upstream.requests.slice(-2).map(({method, url}) => `${method} ${url}`);
  assert.deepEqual(seen, [read, probed].map((path) => `GET ${path.replace("/elevation", "/tiles/terrarium")}`));
});
