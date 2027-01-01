import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {DAY_LIMIT, IMAGE} from "./stand/settings.mjs";
import {docker, startStand, until} from "./stand/stand.mjs";
import {newTile, reader} from "./stand/visitor.mjs";

const ABOVE_ONE_BURST = 96;
const GLOBAL_REST = 5000;
const HOME = {desk: "2001:db8:0:100::1", sofa: "2001:db8:0:1ff::1"};
const NEIGHBOUR = "2001:db8:0:200::1";
const ONE_NETWORK = ["2001:db8:0:300::1", "2001:db8:0:300::2"];
const TWO_NETWORKS = ["2001:db8:0:400::1", "2001:db8:0:401::1"];
const ADDRESSES = [...Object.values(HOME), NEIGHBOUR, ...ONE_NETWORK, ...TWO_NETWORKS];

const loopback = (verb) => {
  const commands = ADDRESSES.map((address) => `ip -6 addr ${verb} ${address}/128 dev lo`);
  docker("run", "--rm", "--network", "host", "--cap-add", "NET_ADMIN", IMAGE, "sh", "-ec", commands.join("\n"));
};

let stand;
const stops = [];
before(async () => {
  stand = await startStand();
  stops.push(stand.stop);
  loopback("replace");
  stops.push(() => loopback("del"));
});
after(() => stops.reverse().forEach((stop) => stop()));

const cachedTile = async () => {
  const path = newTile("elevation");
  await stand.tile(path, reader());
  return path;
};

const status = async (path, from) => (await stand.tile(path, {...reader(), from})).status;

const newTilesOfOneDay = async (from) => {
  let served = 0;
  await until(async () => {
    served += (await status(newTile("elevation"), from)) === 200;
    return served === DAY_LIMIT;
  }, "the last tile of the day");
};

const refused = async (addresses) => {
  const path = await cachedTile();
  const asked = Array.from({length: ABOVE_ONE_BURST}, (_, index) => status(path, addresses[index % 2]));
  return (await Promise.all(asked)).filter((seen) => seen === 429).length;
};

test("two addresses of one IPv6 /64 share the burst, two of different networks do not", async () => {
  assert.ok((await refused(ONE_NETWORK)) > 0);
  assert.equal(await refused(TWO_NETWORKS), 0);
});

test("a household with an IPv6 /56 shares the tiles of a day, its neighbour has their own", async () => {
  await newTilesOfOneDay(HOME.desk);
  await new Promise((done) => setTimeout(done, GLOBAL_REST));
  assert.equal(await status(newTile("elevation"), HOME.sofa), 429);
  assert.equal(await status(newTile("elevation"), NEIGHBOUR), 200);
});
