# 006 - Ridge Layers

**State**: built, 2026-12-29. The decisions of the agent below are not
confirmed yet.

## User Story

A page that draws the skyline of horizon gets one line, the highest one.
Real mountains stand behind one another: the hills close by are dark, the
far ones pale. After this change a page can ask for each of these lines.

As the author of a page, I want the ridges in rising distances one by one,
so that I can draw near hills darker and far mountains paler.

## Decisions (from the task, 2026-12-27)

1. **Look**: "The operator picked this look ("gentle mountains",
   2026-12-26)." Near hills are darker, far mountains paler. Confirmed on
   2026-12-29 with pictures of these ridges, drawn by a test build of cosmos.
2. **Numbers only**: "Horizon only delivers numbers; it draws nothing and
   knows no colours."
3. **Interface**: a new export
   `ridges({latitude, longitude, tiles, signal, bands})`. `bands` is "a list
   of rising distances in metres", "the last one is at most REACH", which is
   25 km. It resolves to one entry per band, `{from, to, angles}`, with "the
   highest elevation angle of the terrain inside that band only" for each of
   the 360 directions.
4. **Skyline**: "skyline() keeps its signature, its values and its cache."
   "The maximum over all bands equals skyline() for the same place, value by
   value."
5. **One walk**: "Both share one walk along the ray; no second copy of that
   code", and "One walk per direction, not one per band".
6. **Wrong bands**: a list that is empty, not rising, not of numbers or
   beyond 25 km "is refused with a RangeError that names the rule".
7. **Credits**: "it uses the same elevation tiles as skyline, so the same
   attribution applies."
8. **Not part of it**: the proxy, the map, drawing, colours, new data
   sources and a release.

## Decisions of the agent (not confirmed)

1. **Borders**: a band starts beyond `from` and ends with `to`. A point on a
   border belongs to the nearer band, so no point is lost or counted twice.
   The first band starts at the place. Rejected: a border that belongs to
   both bands, because one ridge would then show up twice.
2. **Width**: the rays read the ground every 100 m, so each band must hold
   a multiple of 100. `[2000, 2050]` is refused, because nothing is read
   between the two. Rejected: -90 degrees for such a band, because that is a
   made-up value for ground that exists. Such a band can be allowed later
   without breaking a page.
3. **Shorter reach**: the last distance may be less than 25 km. The highest
   value over all bands is then the skyline up to that distance.
4. **Hidden ridges**: a far band says how high its own terrain stands, also
   where a nearer band hides it. A page that draws the farthest band first
   covers it by itself. Rejected: leaving hidden ridges out, because the
   band would then have gaps and its line would jump.
5. **Memory**: answers are kept like those of `skyline`, per tile source,
   rounded place and list of bands. Rejected: keeping the tiles as well,
   because they take some megabytes per place. A page gets a copy of the
   angles from both calls, so it cannot change what is kept.
6. **Name in the module**: `rayAngles` walks a ray and returns one angle per
   band. The exported `rayAngle`, which the README never named, stays and
   asks it for one band. Rejected: taking the old name away, because a page
   that imports it would no longer load.

## Approach

```mermaid
flowchart TD
    subgraph A["⛰️ A · Library"]
        A1["🧩 One walk returns one angle per band"] --> A2["🏔️ skyline asks for one band, ridges for many"]
        A2 --> A3{"🧪 Unit tests green, old ones unchanged?"}
        A3 -- "🔴 no: fix" --> A1
    end
    A3 -- "🟢 yes" --> B1
    subgraph B["📖 B · Documentation"]
        B1["📝 README, notice and this document"] --> B2{"🔎 Static checks green?"}
        B2 -- "🔴 no: fix" --> B1
    end
    B2 -- "🟢 yes" --> C1["🏁 Review of the pull request"]
```

## Acceptance Criteria

Evidence of 2026-12-27, Node 24.24.0: `node --test tests/skyline.test.mjs`,
21 of 21 green. The line below a box names its test.

### Values

- [x] The highest value over all bands is the value of `skyline` in each of
  the 360 directions, on made-up hills at five places from the equator to
  70 degrees, on a plain, at sea, behind a hill, in a dry basin and at the
  pole.
  Evidence: the two tests "the highest value over all bands is the skyline".
- [x] Each band agrees within 0.05 degrees with a second computation that
  sees only the terrain between `from` and `to`.
  Evidence: "each band holds the highest angle of its own terrain".
- [x] A hill 4 km away and a mountain 15 km away behind it each stand in
  their own band, also where the hill hides the mountain.
  Evidence: "a mountain behind a hill and a hill in front of a mountain".
- [x] Bands that end before 25 km leave out what lies beyond them.
  Evidence: "bands that end early leave out what lies beyond them".

### Cost

- [x] Three bands read the ground exactly as often as `skyline`.
  Evidence: "three bands read the ground exactly as often as the skyline".
- [x] A second call for the same rounded place, tile source and bands asks
  for no tile, and other bands get their own answer.
  Evidence: "a second call for the same place and bands loads no tile".
- [x] A page that changes the angles it got changes no later answer.
  Evidence: "a page that changes the ridges or the skyline it got".

### Refusals

- [x] A wrong list of bands is refused with a `RangeError` that names the
  rule, before any tile is asked for.
  Evidence: "a wrong list of bands is refused by its rule".
- [x] A band that holds one point of the ground is accepted.
  Evidence: "a band may be so narrow that it holds one point".
- [x] An aborted `signal` rejects the call with an `AbortError`.
  Evidence: "an aborted signal rejects the ridges with an AbortError".

### Skyline

- [x] `ridges` came without a change to the old tests:
  `git diff --exit-code 64e330fe4bf1d1437cec25606f1241389e25799f
  0da509eca00a7ff48e85eb87c657ccf2d6299f96 --
  tests/edges.test.mjs tests/truth.test.mjs` reports nothing.
- [x] The same command for `tests/skyline.test.mjs` takes away one line, the
  import of the module; the old tests stay as they were.
- [x] The test files of that commit are green against the new module.
  Evidence: `node --test` over its skyline, edges, truth, ground and credits
  tests, 47 of 47 green.

### Tests

- Unit: `tests/skyline.test.mjs` on made-up fixture tiles.
- Integration: n/a: `ridges` asks for the same tiles as `skyline`, so the
  tile proxy sees no new kind of request.
- E2E: n/a: no page draws the ridges yet.
