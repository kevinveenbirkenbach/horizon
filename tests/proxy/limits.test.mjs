import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {DAY_LIMIT, VIEW} from "./stand/settings.mjs";
import {startStand, until} from "./stand/stand.mjs";
import {tileWith} from "./stand/upstream.mjs";
import {newTile, newVisitor, reader} from "./stand/visitor.mjs";

const CLIENT_BURST = 64;
const CROWD = 100;
const AFTER_SHORT_LIFE = 2100;

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

const together = (count, ask) => Promise.all(Array.from({length: count}, ask));

const statuses = (answers) => new Set(answers.map(({status}) => status));

test("a visitor above the burst gets 429 while another one still gets tiles", async () => {
  const path = newTile("elevation");
  await stand.tile(path, reader());
  const from = newVisitor();
  const answers = await together(DAY_LIMIT, () => stand.tile(path, {...reader(), from}));
  assert.ok(answers.slice(0, CLIENT_BURST).every(({status}) => status === 200));
  assert.deepEqual(statuses(answers), new Set([200, 429]));
  assert.equal((await stand.tile(path, reader())).status, 200);
});

test("a visitor gets a day's number of tiles and then 429 for a cached and a new one, while another one gets a whole view", async () => {
  const path = newTile("elevation");
  await stand.tile(path, reader());
  const walker = {...reader(), from: newVisitor()};
  let served = 0;
  await until(async () => {
    served += (await stand.tile(path, walker)).status === 200;
    return served === DAY_LIMIT;
  }, "the last tile of the day");
  const unseen = newTile("elevation");
  assert.deepEqual([(await stand.tile(path, walker)).status, (await stand.tile(unseen, walker)).status], [429, 429]);
  assert.equal(stand.upstream.asked(unseen).length, 0);
  const other = {...reader(), from: newVisitor()};
  assert.deepEqual(statuses(await together(VIEW, () => stand.tile(path, other))), new Set([200]));
});

const crowdForNewTiles = () => together(CROWD, () => stand.tile(newTile("map"), reader()));

const globalLimitReached = () =>
  until(async () => statuses(await crowdForNewTiles()).has(429), "the global limit");

test("cached tiles do not count against the global limit", async () => {
  const path = newTile("elevation");
  await stand.tile(path, reader());
  await globalLimitReached();
  const [cached, uncached] = await Promise.all([together(CROWD, () => stand.tile(path, reader())), crowdForNewTiles()]);
  assert.ok(statuses(uncached).has(429));
  assert.deepEqual(statuses(cached), new Set([200]));
  assert.equal(stand.upstream.asked(path).length, 1);
});

test("an expired tile stays in use while the global limit is reached", async () => {
  const path = newTile("elevation");
  stand.upstream.answer = () => tileWith({"Cache-Control": "max-age=1"});
  await until(async () => (await stand.tile(path, reader())).status === 200, "room for one more fetch");
  await globalLimitReached();
  const old = await until(async () => {
    const before = stand.upstream.asked(path).length;
    await new Promise((done) => setTimeout(done, AFTER_SHORT_LIFE));
    const [, answer] = await Promise.all([crowdForNewTiles(), stand.tile(path, reader()), crowdForNewTiles()]);
    return stand.upstream.asked(path).length === before ? answer : null;
  }, "an expired tile the limit keeps from being renewed");
  assert.equal(old.status, 200);
});
