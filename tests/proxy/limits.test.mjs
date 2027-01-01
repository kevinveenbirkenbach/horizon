import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {DAY_LIMIT, PAGE, PRIMARY, VIEW} from "./stand/settings.mjs";
import {startStand, until} from "./stand/stand.mjs";
import {tileWith} from "./stand/upstream.mjs";
import {newTile, newVisitor, reader} from "./stand/visitor.mjs";

const CLIENT_BURST = 64;
const CROWD = 100;
const AFTER_SHORT_LIFE = 2100;
const GLOBAL_REST = 5000;
const SECOND_APP = `https://second.${PRIMARY}`;

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

const together = (count, ask) => Promise.all(Array.from({length: count}, ask));

const pause = (duration) => new Promise((done) => setTimeout(done, duration));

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

const oneDayOf = (ask, awaited) => {
  let served = 0;
  return until(async () => {
    served += (await ask()).status === 200;
    return served === DAY_LIMIT;
  }, awaited);
};

const newTilesOfOneDay = (visitor) =>
  oneDayOf(() => stand.tile(newTile("elevation"), visitor()), "the last new tile of the day");

const disguised = () => {
  const from = newVisitor();
  return () => ({...reader(), from, "X-Horizon-Household": newVisitor()});
};

test("a visitor who names other households gets a day's number of new tiles, then 429 for each tile, new, cached or expired, while another one gets new ones", async () => {
  const [cached, expired] = [newTile("elevation"), newTile("elevation")];
  await stand.tile(cached, reader());
  stand.upstream.answer = () => tileWith({"Cache-Control": "max-age=1"});
  await stand.tile(expired, reader());
  stand.upstream.answer = () => tileWith({});
  const walker = disguised();
  await newTilesOfOneDay(walker);
  await pause(GLOBAL_REST);
  const unseen = newTile("elevation");
  const asked = [unseen, cached, expired].map((path) => stand.tile(path, walker()));
  assert.deepEqual((await Promise.all(asked)).map(({status}) => status), [429, 429, 429]);
  assert.deepEqual([unseen, cached, expired].map((path) => stand.upstream.asked(path).length), [0, 1, 1]);
  assert.equal((await stand.tile(unseen, reader())).status, 200);
});

test("a day of changes between two apps behind one address leaves its new tiles, and a foreign origin gets none meanwhile", async () => {
  const path = newTile("elevation");
  const office = {...reader(), from: newVisitor()};
  assert.equal((await stand.tile(path, {...office, Origin: PAGE})).status, 200);
  await oneDayOf(() => stand.tile(path, {...office, Origin: SECOND_APP}), "the last change between the apps");
  const foreign = await stand.tile(path, {...reader(), Origin: "https://foreign.test"});
  assert.deepEqual([foreign.status, foreign.headers["access-control-allow-origin"]], [403, undefined]);
  assert.equal(stand.upstream.asked(path).length, 1);
  await until(async () => (await stand.tile(newTile("elevation"), office)).status === 200, "a new tile after all the changes");
});

test("a visitor above the day takes nothing of the global limit from the others", async () => {
  const walker = disguised();
  await newTilesOfOneDay(walker);
  await pause(GLOBAL_REST);
  const before = stand.upstream.requests.length;
  assert.deepEqual(statuses(await together(CLIENT_BURST, () => stand.tile(newTile("map"), walker()))), new Set([429]));
  assert.equal(stand.upstream.requests.length, before);
  assert.deepEqual(statuses(await together(VIEW, () => stand.tile(newTile("map"), reader()))), new Set([200]));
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
    await pause(AFTER_SHORT_LIFE);
    const [, answer] = await Promise.all([crowdForNewTiles(), stand.tile(path, reader()), crowdForNewTiles()]);
    return stand.upstream.asked(path).length === before ? answer : null;
  }, "an expired tile the limit keeps from being renewed");
  assert.equal(old.status, 200);
});
