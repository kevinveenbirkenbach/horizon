import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {startStand} from "./stand/stand.mjs";
import {PAGE, PRIMARY} from "./stand/settings.mjs";
import {newTile, reader} from "./stand/visitor.mjs";

const REFUSED = {
  "a foreign origin": "https://foreign.test",
  "the own name in front of a foreign domain": `https://${PRIMARY}.foreign.test`,
  "the own name behind a foreign one": `https://foreign${PRIMARY}`,
  "a character in place of the dot": `https://${PRIMARY.replace(".", "x")}`,
  "the own name as a user": `https://${PRIMARY}@foreign.test`,
  "another port": `${PAGE}:8443`,
  "no encryption": PAGE.replace("https", "http"),
  "two origins": `https://foreign.test, ${PAGE}`,
  "the null origin": "null",
  "no origin": undefined,
};

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

const variesByOrigin = ({vary}) => vary.split(/,\s*/).includes("Origin");

const asking = (path, origin) => stand.get(path, origin ? {...reader(), Origin: origin} : reader());

const assertRefused = async (path, origin) => {
  const before = stand.upstream.requests.length;
  const {status, headers} = await asking(path, origin);
  assert.equal(status, 403);
  assert.equal(headers["access-control-allow-origin"], undefined);
  assert.ok(variesByOrigin(headers));
  assert.equal(stand.upstream.requests.length, before);
};

for (const [label, origin] of Object.entries(REFUSED)) {
  test(`${label} gets no tile, neither a new nor a cached one`, async () => {
    const path = newTile("elevation");
    await assertRefused(path, origin);
    assert.equal((await stand.tile(path, reader())).status, 200);
    await assertRefused(path, origin);
  });
}

test("an own origin gets exactly itself back, also from the cache", async () => {
  const path = newTile("elevation");
  for (const origin of [PAGE, `https://${PRIMARY}`, `https://deep.page.${PRIMARY}`]) {
    const {status, headers} = await asking(path, origin);
    assert.equal(status, 200);
    assert.equal(headers["access-control-allow-origin"], origin);
    assert.ok(variesByOrigin(headers));
  }
  assert.equal(stand.upstream.asked(path.replace("/elevation", "")).length, 1);
});
