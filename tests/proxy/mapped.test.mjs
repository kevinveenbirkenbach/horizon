import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {DAY_LIMIT, VIEW} from "./stand/settings.mjs";
import {startStand, until} from "./stand/stand.mjs";
import {newTile, newVisitor, reader} from "./stand/visitor.mjs";

let stand;
before(async () => {
  stand = await startStand({dualStack: true});
});
after(() => stand?.stop());

test("IPv4 visitors that arrive as IPv4-mapped IPv6 addresses have a burst each", async () => {
  const path = newTile("elevation");
  const [greedy, other] = [newVisitor(), newVisitor()];
  const crowd = async (from, count) => {
    const answers = await Promise.all(Array.from({length: count}, () => stand.tile(path, {...reader(), from})));
    return new Set(answers.map(({status}) => status));
  };
  await stand.tile(path, reader());
  await stand.get("/marker", {...reader(), from: greedy, Host: "localhost"});
  await until(() => stand.logs().includes(`::ffff:${greedy} `), "the log line with the mapped address");
  assert.deepEqual(await crowd(greedy, DAY_LIMIT), new Set([200, 429]));
  assert.deepEqual(await crowd(other, VIEW), new Set([200]));
});
