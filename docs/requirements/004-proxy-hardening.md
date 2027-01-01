# 004 - Proxy Hardening

## User Story

As the owner who releases horizon and runs its tile proxy, I want the proxy
to forward nothing of the visitor, to accept only reads, to rate-limit
clients by the unit an end user holds and to cache in a zone of its own, and
I want the repository's workflows to keep their keys, tokens and approvals
away from code a pull request or a bump can change, so that the findings of
the 0.1.0 release audit end as fixed or as proven non-issues before the next
release.

## Decisions (operator-confirmed 2026-12-20; do not re-litigate)

The operator approved this work in the night plan of 2026-12-20 (pick
9d164c9f, "Alles 1-7"). The input is the security audit of the 0.1.0
release: its hardening notes and its two leads that need validation.

1. **No visitor header forwarded**: both server blocks of
   `proxy.conf.j2` set `proxy_pass_request_headers off` and
   `proxy_pass_request_body off`. The upstream request then carries only
   what the template names (`Host`, the fixed `HORIZON_USER_AGENT`, the
   proxy's own origin as `Referer`) and, on the fetch hop, `If-None-Match`
   and `If-Modified-Since`, which only the first hop's cache sets there,
   since that hop already dropped the visitor's own.
   Rejected: blanking Accept-Language, Origin, Sec-Fetch-* and the client
   hints one by one, because every header a browser adds later would leak
   until someone extends the list; a shared include of identity strips, which
   the switch makes redundant.
2. **Reads only**: the tile locations carry `limit_except GET HEAD` with
   `deny all`, so another method gets 403 before it can bypass the cache.
   Rejected: a `$request_method` test with `return 405`, because the
   directive states the allowed set instead of the denied one.
3. **Rate key per network**: the per-client zone is keyed by a map over
   `$binary_remote_addr`: an IPv4 address keeps its four bytes, an IPv6
   address is reduced to its /64 prefix (first eight bytes), and an
   IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) is reduced to its four IPv4
   bytes, so dual-stack listeners do not collapse every IPv4 client into one
   key. Rejected: keying on `$remote_addr` text with a regex, because
   compressed IPv6 notation defeats a prefix match; keeping the full
   address, because one end user holds a whole /64 and walks past the limit.
4. **Own cache zone**: the proxy declares `proxy_cache_path` for the zone
   `horizon_cache` in its own directory beside the shared cache's, with a
   key index, disk limit and inactivity time set by role variables, and
   `proxy_cache` names it. Rejected: the front proxy's shared 20 GB zone,
   because horizon's tiles could rotate out every other application's
   entries; a subdirectory of the shared cache path, because the shared
   cache manager scans that directory.
5. **Checkout under review**: `actions/checkout` joins the Dependabot
   `key-handler` groups beside `actions/create-github-app-token` and the
   quality workflow, because it runs in jobs that go on to hold the merge
   App key or a `checks: write` token, so a new release of it is looked
   at by itself. Every checkout already pins a full commit SHA and sets
   `persist-credentials: false`; that stays. Rejected: moving the checkout
   after the key step, because the key step reads the repository's scripts
   in the same job and nothing runs before the checkout.
6. **Exact Node**: `.nvmrc` names one exact release, `24.24.0` (the
   newest 24.x of the Krypton line on 2026-12-20, from
   `nodejs.org/dist/index.json`), and every Node setup in
   `.github/workflows` reads it through `node-version-file`. Rejected: the
   literal in each workflow, because two copies of one version drift
   apart; the floating major, because it changes the runtime unreviewed.
7. **Artifact size cap**: `tools/test-list/post.mjs` refuses a list file
   above `MAX_ARTIFACT_BYTES` = 1048576 bytes (1 MiB) with an error naming
   the file and both sizes, before it reads or parses the file. The real
   list is about 100 bytes per test, so 1 MiB holds about 10000 tests, far
   above this repository's list and above what the 65535 character check
   run text can show, while the cap bounds the memory an artifact from a
   pull request can claim. Rejected: no cap, because the clip works on the
   text after it is in memory; clipping the file, because a list that big is
   not from this reporter.
8. **Withdrawal on every unlabel and base change**: the runs of every
   removal of `operator-approved` and of every base change of a pull request
   from this repository call `revoke.sh`, whatever the base is. Since
   2026-12-23 so do the run that a push to a labelled pull request starts,
   where it reaches the old head too, and the run that closing one without a
   merge starts. A repeated run of the `label` job approves nothing. After
   any of these, a code owner takes the label off and sets it again. The
   label counts only on a head commit whose signature GitHub verified and
   whose committer is the code owner who set it, so a label merges only what
   that owner signed. On a pull request of Dependabot, or after GitHub's
   "Update branch" button, the code owner first signs a commit on top. A push
   by Dependabot to a labelled pull request ends in a red `label` job,
   because its runs cannot read the App key. Only the grant (the `labeled`
   event) still requires the default branch as base. Rejected: running it
   for fork heads too, because a fork pull request is never approved and its
   commits do not exist in this repository for a check run.
9. **Not in this requirement**: the two leads that need hosted facts (the
   merge App binding of the required check, the writers of the repository)
   remain the owner's read-only check; the size of the global budget against
   the OpenStreetMap policy; starting agent sessions from `main`.
10. **Tiles per day** (*proposal*, 2026-12-23, changed 2026-12-31): for an
    IPv4 address or an IPv6 /56 network the proxy fetches at most
    `HORIZON_DAY_LIMIT` tiles, 640, from the map services within 24 hours of
    the first one. Until 2026-12-31 a cached tile counted too. A browser
    keeps a tile per app because of `Vary: Origin`, so an office behind one
    address used up its day after 40 to 71 changes between apps. A household
    holds a /56, so the day has a key of its own beside the /64 of the rate.
    One place needs at most 32, so twenty new places fit; the proxy serves
    the visitors of a page, not a bulk download. The internal server counts,
    because only requests the cache cannot answer reach it: it refuses a
    household above its day before the global limit counts the request, and
    counts a tile only once the global limit lets it through. The public
    server asks the same count without counting, so that a household above its
    day gets 429 for every tile and its answers stay without cache state
    (decision 11). Rejected on
    2026-12-31: one answer for all origins with `Access-Control-Allow-Origin:
    *` and without `Vary`, because a browser would then hand a kept tile to a
    foreign frame in a page of the deployment; a higher limit, because it
    protects the map services less and only moves the day on which the office
    runs out. The count is one number per client in shared memory, which
    holds no tile. Rejected: a second `limit_req` zone, because its slowest
    rate, one request a minute, allows 1440 a day; counting different tiles
    only, because the memory would then hold which client looked at which
    place; an exception for the onion service, whose visitors all have the
    server's own address, because its pages get no tile by default (their
    `Origin` is a foreign one).
11. **Answers without cache state** (*proposal*, 2026-12-23): the visitor gets no
    `X-Cache-Status`, and a tile nobody asks for leaves the cache after 7
    days instead of 30, the time a browser keeps it. The tests count the
    requests the upstream sees instead of reading the header.
12. **Limits of a tile and a place** (*proposal*, 2026-12-24): the proxy takes
    a tile only with a `Content-Length` of at most `HORIZON_TILE_MAX_BYTES`,
    2 MiB; both map services name the length, and their tiles have about
    50 to 140 KB. The library takes from a tile service only PNG files of at
    most 1024 pixels a side; it reads both sides from the head of the file,
    because a small file can unpack to gigabytes. It refuses a place beyond
    90 degrees of latitude or 360 degrees of longitude, so a page that counts
    longitudes from 0 to 360 still works, and `ground` one given as text,
    because adding to a text would ask for thousands of tiles.

## Approach

```mermaid
flowchart TD
    subgraph P["🧭 0 · Preparation"]
        P1["📋 Write requirement"] --> P2{"✅ Operator approves?"}
        P2 -- "✏️ corrections" --> P1
    end
    P2 -- "🤖 yes" --> A1
    subgraph A["🛡️ A · Tile proxy"]
        A1["🚫 No visitor headers, reads only"] --> A2["🌐 Rate key per /64"]
        A2 --> A3["🗄️ Own cache zone"]
    end
    A3 --> B1
    subgraph B["⚙️ B · Workflows"]
        B1["🔐 Checkout in key-handler group"] --> B2["📌 Exact Node 24.x"]
        B2 --> B3["↩️ Revoke on every unlabel and base change"]
    end
    B3 --> C1
    subgraph C["📦 C · Test list post script"]
        C1["📏 Size cap before parse"] --> C2{"🧪 Unit tests green?"}
        C2 -- "🔴 no: fix" --> C1
    end
    C2 -- "🟢 yes" --> D1["🏁 Review, commit with operator OK"]
    D1 --> E1
    subgraph E["🔎 E · Proof on a deployment"]
        E1["🚀 Deploy the role"] --> E2{"🌐 Checks of the proxy pass?"}
        E2 -- "🔴 no: fix" --> A1
    end
    E2 -- "🟢 yes" --> F1["🤝 Hand-over"]
```

## Acceptance Criteria

### Tile proxy

- [x] A request with Cookie, Authorization, Accept-Language, Origin and
  Sec-Fetch-Site headers for an uncached tile reaches the upstream (or a
  recording stand-in) with none of them; it carries only the fixed
  User-Agent, the proxy's `Referer` and `Host`.
- [x] A conditional request for an expired cached tile still reaches the
  upstream with `If-None-Match` or `If-Modified-Since`.
- [x] `POST`, `PUT`, `DELETE` and `PATCH` to a tile path answer 403 and
  never reach the upstream; `GET` and `HEAD` answer as before.
- [x] Two IPv6 addresses of one /64 count against one rate bucket and two
  addresses of different /64 networks against two; two IPv4 addresses
  count against two buckets.
- [x] IPv4 clients that reach the listener as IPv4-mapped IPv6 addresses
  count per IPv4 address.
- [ ] After `HORIZON_DAY_LIMIT` tiles fetched for a client it gets 429 for
  every tile, new, cached or expired, while another client gets a whole view
  of new tiles.
- [ ] More than `HORIZON_DAY_LIMIT` requests for cached tiles from a second
  app of the deployment leave the day of the client whole; a foreign origin
  gets 403 meanwhile.
- [ ] Two IPv6 addresses of one /56 share the tiles of a day, two addresses
  of different /56 networks do not.
- [x] No answer to a visitor holds the header `X-Cache-Status`.
- [x] A tile without a `Content-Length` or above `HORIZON_TILE_MAX_BYTES`
  answers 502 and is not stored; an expired tile stays in use meanwhile.
- [x] `nginx -t` accepts the rendered `zones.conf.j2` and
  `proxy.conf.j2`.
- [x] The tile location names the cache zone `horizon_cache`, whose path is
  not the shared cache's, and a tile fetched through the proxy appears
  only under that path.

### Workflows

- [ ] `.github/dependabot.yml` lists `actions/checkout` in both
  `key-handler` groups and excludes it from both `github-actions` groups;
  the next checkout bump arrives as a `key-handler` pull request that
  `automerge.yml` does not merge.
- [x] Every `uses:` in `.github/workflows` still carries a 40-digit commit
  SHA and every `actions/checkout` still sets `persist-credentials: false`.
- [x] `.nvmrc` holds `24.24.0` and every `actions/setup-node` step in
  `.github/workflows` sets `node-version-file: .nvmrc` and no
  `node-version`.
- [ ] Removing `operator-approved` from a pull request of this repository
  that targets a branch other than the default runs the `label` job's
  `revoke.sh` step (fixture repository: label, retarget, unlabel).
- [ ] A base change of a pull request of this repository, away from or back
  to the default branch, runs `revoke.sh`.
- [ ] Adding `operator-approved` to a pull request that targets another
  branch than the default runs no step of the `label` job.
- [x] `revoke.sh` posts a failing `merge-approved` on the head before a push,
  also when that commit is no longer part of the pull request (unit test).
- [x] A repeated run of the `label` job approves nothing, whatever the label
  says, and withdraws what stands (unit tests).
- [x] The label counts only on a head commit whose signature GitHub verified
  and whose committer is the code owner who set it, not on one signed by an
  agent, by GitHub or by another code owner (unit tests).
- [ ] After a push to a labelled pull request its old head shows a failing
  `merge-approved` titled "New push by ...", and after closing one without a
  merge its head shows one titled "Closed by ..." (seen on GitHub).
- [x] `actionlint` reports nothing for `.github/workflows`.

### Test list post script

- [x] A list file of `MAX_ARTIFACT_BYTES` + 1 bytes makes `post` reject
  with an error naming the cap and sends no request (unit test).
- [x] A list file of exactly `MAX_ARTIFACT_BYTES` bytes is still posted
  (unit test).

### Tests

- Unit: [x] `an artifact above the size cap is refused before any request`
  and [x] `an artifact exactly at the size cap is still posted` in
  `tests/test-list.test.mjs`; the existing tests of that file keep passing.
  [x] `.github/automerge/automerge.test.mjs` runs the four scripts behind
  `operator-approved` against a stand-in for `gh`: who may approve, what is
  approved, and what a removal withdraws.
  [x] `.github/automerge/events.test.mjs` reads the conditions and titles
  of `automerge.yml` and evaluates them for every event the criteria name.
  It does not run GitHub, so those criteria stay open until seen there.
  In `tests/edges.test.mjs`: [x] `a place outside the globe is refused
  before any tile is asked for`, [x] `a tile of more than 1024 pixels is
  refused before the browser unpacks it` and [x] `a basin west of Greenwich
  counts as one for a longitude counted from 0 to 360`.
- Integration: [x] the job `proxy` of `ci.yml` renders the templates with
  the core repository's own includes, starts its openresty image with them
  and runs `tests/proxy/` against a recording upstream, for the header,
  method, `nginx -t` (as `openresty -T`), conditional request, network,
  IPv4-mapped address, day limit and cache path criteria and for the
  missing `X-Cache-Status` and the size of a tile.
- E2E: [ ] the Playwright spec of the role still loads tiles through the
  proxy after the deploy; the workflow criteria are proved in a fixture
  repository, since `pull_request_target` runs only from the default branch.
