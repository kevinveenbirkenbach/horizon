import {after, before, test} from "node:test";
import assert from "node:assert/strict";
import {startStand, until} from "./stand/stand.mjs";
import {ELEVATION, HOST, MAP, PAGE, USER_AGENT} from "./stand/settings.mjs";
import {TILE, hangUp, tileWith} from "./stand/upstream.mjs";
import {newTile, newVisitor, reader} from "./stand/visitor.mjs";

const MARK = "tracker.test";
const LARGE = 2 ** 20;
const TILE_PATH = /\/(elevation|map|terrarium|\d+)\/\d+\//;

const VISITOR_HEADERS = {
  Cookie: "session=visitor",
  Authorization: "Bearer visitor",
  Referer: `${PAGE}/?place=47.42,10.98`,
  "User-Agent": "Visitor/1.0",
  "Accept-Language": "de-AT",
  "Sec-Fetch-Site": "same-site",
  "Sec-CH-UA-Platform": "visitor",
  "If-None-Match": '"visitor"',
  "X-Visitor": "visitor",
};

const UPSTREAM_HEADERS = {
  "Set-Cookie": `id=1; Domain=${MARK}`,
  NEL: `{"report_to":"${MARK}","max_age":60}`,
  "Report-To": `{"group":"${MARK}","max_age":60,"endpoints":[{"url":"https://${MARK}"}]}`,
  "Reporting-Endpoints": `default="https://${MARK}"`,
  "Alt-Svc": `h2="${MARK}:443"`,
  Link: `<https://${MARK}>; rel=preconnect`,
  Refresh: `0; url=https://${MARK}`,
  "Clear-Site-Data": `"${MARK}"`,
  "Access-Control-Allow-Origin": `https://${MARK}`,
  "Access-Control-Expose-Headers": MARK,
  "X-Any": MARK,
  X_Any: MARK,
  Set_Cookie: `id=1; Domain=${MARK}`,
  "Cache-Control": `max-age=60, place="${MARK}"`,
};

const REFUSED = [301, 302, 303, 307, 308, 400, 403, 500, 503];
const NO_TILE = [...REFUSED.map((status) => [status, 502]), [404, 404], [429, 429]];

let stand;
before(async () => {
  stand = await startStand();
});
after(() => stand?.stop());

for (const [layer, host] of Object.entries({elevation: ELEVATION, map: MAP})) {
  test(`the upstream of ${layer} learns the tile and the proxy, nothing of the visitor`, async () => {
    const path = newTile(layer);
    const from = newVisitor();
    const addresses = {"X-Forwarded-For": from, "X-Real-IP": from, Forwarded: `for=${from}`};
    const body = {body: "visitor", "Content-Length": "7"};
    const {status} = await stand.tile(`${path}?visitor=home`, {...reader(), from, ...VISITOR_HEADERS, ...addresses, ...body});
    assert.equal(status, 200);
    const [seen, ...more] = stand.upstream.asked(path);
    assert.equal(more.length, 0);
    assert.deepEqual(seen.headers, {host, "user-agent": USER_AGENT, referer: `https://${HOST}/`});
  });
}

for (const [status, body] of [[200, TILE], [404, Buffer.alloc(0)]]) {
  test(`an answer ${status} has no header of the upstream that names another place`, async () => {
    const path = newTile("map");
    stand.upstream.answer = () => ({...tileWith(UPSTREAM_HEADERS), status});
    for (const _ of ["new", "cached"]) {
      const answer = await stand.tile(path, reader());
      assert.deepEqual([answer.status, answer.headers["x-cache-status"], answer.headers["referrer-policy"]], [status, undefined, "no-referrer"]);
      assert.deepEqual(answer.body, body);
      assert.ok(!JSON.stringify(answer.headers).includes(MARK), JSON.stringify(answer.headers));
    }
    assert.equal(stand.upstream.asked(path).length, 1);
  });
}

for (const [status, seen] of NO_TILE) {
  test(`an upstream answer ${status} brings the visitor neither its text nor its address`, async () => {
    const headers = {"Content-Type": `text/html; place=${MARK}`, Location: `https://${MARK}/`};
    stand.upstream.answer = () => ({status, headers, body: Buffer.alloc(LARGE, MARK)});
    const answer = await stand.tile(newTile("map"), reader());
    assert.deepEqual([answer.status, answer.body.length], [seen, 0]);
    assert.ok(!JSON.stringify(answer.headers).includes(MARK), JSON.stringify(answer.headers));
  });
}

test("no log names a tile, whatever the answer is", async () => {
  const from = newVisitor();
  const [served, failed] = [newTile("elevation"), newTile("map")];
  stand.upstream.answer = () => ({...tileWith({}), body: Buffer.alloc(LARGE)});
  assert.equal((await stand.tile(served, {...reader(), from})).status, 200);
  assert.equal((await stand.tile(served, {...reader(), from, method: "POST"})).status, 403);
  assert.equal((await stand.get(served, {...reader(), from})).status, 403);
  stand.upstream.answer = () => hangUp;
  assert.equal((await stand.tile(failed, {...reader(), from})).status, 502);
  const crowd = await Promise.all(Array.from({length: 200}, () => stand.tile(served, {...reader(), from})));
  assert.ok(crowd.some(({status}) => status === 429));
  const refused = ["/elevation/19/281456/182345.png", "/map/19/281456/182345.png", served.replace("elevation", "Elevation"), `/${failed}/`];
  for (const path of refused) {
    assert.equal((await stand.tile(path, {...reader(), from})).status, 404);
  }
  assert.equal((await stand.get("/favicon.ico", {...reader(), from, Referer: `https://${HOST}${served}`})).status, 404);
  assert.equal((await stand.get("/marker", {...reader(), from})).status, 404);
  const lines = await until(() => {
    const written = stand.logs().split("\n");
    return written.some((line) => line.includes("/marker")) && written;
  }, "the log line of a request for no tile");
  assert.deepEqual(lines.filter((line) => TILE_PATH.test(line) || line.includes("/favicon.ico")), []);
});

const lineOf = (path) => until(() => stand.logs().split("\n").find((written) => written.includes(path)), `the log line of ${path}`);

test("a log line stays short, however long the method of the request is", async () => {
  await stand.get("/long-method", {...reader(), method: "A".repeat(4000)});
  const line = await lineOf("/long-method");
  assert.match(line, /"A+ \/long-method /);
  assert.doesNotMatch(line, /A{2000}/);
});

test("a log line names browser, app and class of request as core does, but no referrer and no query", async () => {
  const from = newVisitor();
  const headers = {...reader(), from, "User-Agent": "Visitor/1.0", Referer: `${PAGE}/?place=47.42,10.98`};
  await stand.get("/.env?place=47.42,10.98", headers);
  const line = await lineOf("/.env");
  assert.match(line, /"GET \/\.env HTTP\/1\.1" 404 \d+ "-" "Visitor\/1\.0" "web-app-cst-horizon" "probe" "-"$/);
  assert.ok(line.startsWith(`${from} - - [`), line);
});

test("neither an old tile nor a refusal nor a failure carries the header X-Cache-Status", async () => {
  const [path, failed] = [newTile("map"), newTile("map")];
  const from = newVisitor();
  stand.upstream.answer = () => tileWith({"Cache-Control": "max-age=1"});
  await stand.tile(path, reader());
  stand.upstream.answer = () => hangUp;
  const old = await until(async () => {
    const answer = await stand.tile(path, reader());
    return stand.upstream.asked(path).length > 1 && answer;
  }, "the end of the short life of the tile");
  const answers = [
    old,
    await stand.tile(failed, reader()),
    await stand.tile(path, {...reader(), method: "POST"}),
    await stand.get(path, reader()),
    await stand.get("/", reader()),
    await stand.get("/", {...reader(), Host: "localhost"}),
    ...(await Promise.all(Array.from({length: 100}, () => stand.tile(path, {...reader(), from})))),
  ];
  assert.deepEqual(new Set(answers.map(({status}) => status)), new Set([200, 502, 403, 404, 421, 429]));
  assert.deepEqual(answers.filter(({headers}) => "x-cache-status" in headers).map(({status}) => status), []);
});
