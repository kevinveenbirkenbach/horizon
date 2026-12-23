import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {docker, startStand} from "./stand/stand.mjs";
import {newTile, reader} from "./stand/visitor.mjs";

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

for (const [name, fault] of Object.entries({selfmade: "a foreign authority", misnamed: "another name"})) {
  test(`an upstream with a certificate of ${fault} is refused without a fallback`, async () => {
    const {certificates, upstream} = stand;
    const path = newTile("elevation");
    upstream.present(certificates[name]);
    assert.equal((await stand.tile(path, reader())).status, 502);
    assert.equal(upstream.requests.length, 0);
    upstream.present(certificates.service);
    assert.equal((await stand.tile(path, reader())).status, 200);
    upstream.requests.length = 0;
  });
}

test("the proxy serves tiles again after it was killed", async () => {
  docker("kill", "--signal", "KILL", stand.container);
  docker("start", stand.container);
  await stand.serving();
  assert.equal((await stand.tile(newTile("elevation"), reader())).status, 200);
});
