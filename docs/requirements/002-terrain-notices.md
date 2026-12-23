# 002 - Terrain Notices

## User Story

As a page author who draws horizon's skyline, I want the attribution of the
elevation data as a list with one notice per source, word for word as the
tile set's own attribution page states them, next to the name of horizon's
author, so that I can show the credits as a readable list instead of one
line of about 900 characters and nobody behind the data or the code is left
out or paraphrased.

## Decisions (operator-confirmed 2026-12-16; do not re-litigate)

The operator answered the credits cards of 2026-12-16 (a1a29490, 5bfc96e9,
4d654e3f, e989e9d6, 16920638, 98995e88, 24fe6d0e, 21605bce, c740fef3,
35f99628, 78d47167, 21f00ad8, e6ba6bc8, 6ef3c020) and denied the first
drafts of this requirement and of cosmos 009 and 010 that morning (feedback
4364e130 and daa7f377). What binds this document:

- Every data source and the people behind it are credited.
- The terrain and map credits of cosmos leave the sky and stand as a list
  in its settings panel.
- The author, Kevin Veen-Birkenbach, is named where the credits are; the
  denial named horizon's `NOTICE.md` explicitly.
- The work is split into this requirement, cosmos 009 (credits from one
  source) and cosmos 010 (credits roll), in that order.

Decisions marked *proposal* are the agent's; the operator confirms them with
the approval of this document and may veto each one at review.

1. **Today** (context, no decision): `horizon.mjs` exports `credits` with
   four strings: `elevation`, `elevationUrl`, `map` and `mapUrl`.
   `elevation` is one string: the head "Terrain Tiles: Mapzen and AWS Open
   Data" followed by eleven source notices, joined by "; ". Several of the
   eleven are shortened against the wording the tile set asks for, for
   example "ArcticDEM from DigitalGlobe, Inc. imagery" and "© Kartverket"
   without its country. `NOTICE.md` names seven of the sources by
   abbreviation, points to the attribution page for the rest and names no
   author. cosmos serves a pinned copy of `horizon.mjs` and shows
   `elevation` as a single link.
2. **List export**: `credits` gains `elevationHead`, the string "Terrain
   Tiles: Mapzen and AWS Open Data", and `elevationNotices`, an array of
   eleven strings, one per source, in the order of the attribution page.
   `credits.elevation` stays and is derived: the head and the notices
   joined by "; ". `elevationUrl`, `map` and `mapUrl` stay as they are.
   *Proposal*: the two names. Rejected: one object per source with licence
   and URL fields, because the attribution page prescribes a wording and no
   consumer reads fields; removing `credits.elevation`, because cosmos'
   pinned copy and its unit test read it until cosmos 009 lands; letting
   every consumer split the string on "; ", because a notice may hold that
   separator itself.
3. **Wording**: each notice is word for word one item of the "Required
   attribution" block for general use in `docs/attribution.md` of
   `tilezen/joerd`, read at one pinned commit, without its list marker,
   without the semicolon that separates it from the next item and without
   surrounding white space; nothing else is removed, shortened, reordered,
   translated or corrected, so the last notice keeps its full stop.
   Checked while writing, 2026-12-16, on the `master` branch: the block
   holds eleven items, beginning "ArcticDEM terrain data", "Australia
   terrain data", "Austria terrain data", "Canada terrain data", "Europe
   terrain data", "Global ETOPO1 terrain data", "Mexico terrain data",
   "New Zealand terrain data", "Norway terrain data", "United Kingdom
   terrain data" and "United States 3DEP (formerly NED)", and the page asks
   for the attribution "in a place that is reasonable to the medium". This
   document does not quote the block; the implementer reads it. The text of
   `credits.elevation` changes with it. Rejected: keeping today's shortened
   wording, because the providers prescribe theirs; following `master`
   without a pin, because the text could then change unnoticed.
4. **One notice per line** (*proposal*): `horizon.mjs` declares the list as
   a module-level constant that `credits.elevationNotices` refers to. Its
   first line is exactly `const ELEVATION_NOTICES = [`, its last line is
   exactly `];`, and every line between them holds one notice as a
   double-quoted string that is also a valid JSON string, followed by a
   comma. cosmos 009 reads that block from its pinned copy as text to
   generate its `NOTICE.md`, so the layout is part of this module's
   contract and a unit test holds it. Rejected: a second file
   `credits.json`, because cosmos would have to copy and pin two files and
   `horizon.mjs` could not import it without a build step; a copy of the
   list kept by hand in cosmos, because two sources drift.
5. **Author named** (denial feedback): `credits` gains `author`, the string
   "Kevin Veen-Birkenbach", and `NOTICE.md` opens "horizon, by Kevin
   Veen-Birkenbach, is released under the MIT licence". cosmos 009 takes
   the name of its horizon credit from that export. *Proposal*: the field
   name. Rejected: the name only in `LICENSE`, because a page that shows
   the credits reads `credits`, not the licence file; a URL or an e-mail
   address next to it, because nobody asked for one.
6. **NOTICE.md names every source**: the section "Elevation: Terrain Tiles"
   replaces its line "Sources and attribution" by a bullet list of the
   eleven notices, equal to the export, and states the `tilezen/joerd`
   commit the wording was read at and the date of that reading. The link to
   the attribution page stays, since the page also names each source's
   licence. *Proposal*: a unit test builds the expected list from
   `credits.elevationNotices` and compares it with the list in `NOTICE.md`;
   the test holds no notice text of its own, so it checks that the document
   follows the export and pins no wording. Rejected: a per-source table of
   licences in `NOTICE.md`, because the attribution page is their source and
   a copy would age. Amended 2026-12-18 by operator pick 4db28fd3: a test
   that only reads `NOTICE.md` is a text-presence test, which the review
   rules delete; the list and the author line are checked once at the
   checkpoint instead, like the wording. Amended 2026-12-23: `NOTICE.md`
   lists the licences after all, with the date they were read, because
   several of them (CC BY, Open Government Licence) ask to be named together
   with the data and a link to a page of somebody else can break.
7. **Readers of the module**: the `credits` bullet of `README.md` names
   `author`, `elevationHead` and `elevationNotices` and says that
   `elevation` is head and notices joined; the Credits section of the
   role's `README.md` names `credits.elevationNotices` instead of
   `credits.elevation`.
8. **Unchanged**: `skyline`, `ground`, every other export, the tile
   requests, the role's tasks, templates and defaults, the workflows. The
   map credit "© OpenStreetMap contributors" and its URL stay as they are.
9. **One lane, then the release**: the work fits one agent and touches no
   file of cosmos, so it runs in parallel with the regrouping step of
   cosmos 009. The requirement ends with the hand-over. The operator cuts
   the release; cosmos 009 then pins that tag with its `tools/horizon.py`.

## Approach

```mermaid
flowchart TD
    subgraph P["🧭 0 · Preparation"]
        P1["📋 Write requirement"] --> P2{"✅ Operator approves?"}
        P2 -- "✏️ corrections" --> P1
    end
    P2 -- "🤖 yes" --> W1
    subgraph W["🔎 W · Wording"]
        W1["📥 Read the attribution page at one commit"]
        W2{"🧮 Eleven items, the listed beginnings?"}
        W3["🛑 Stop, show the operator the block"]
        W1 --> W2
        W2 -- "🔴 no" --> W3
    end
    W2 -- "🟢 yes" --> A1
    subgraph A["📐 A · Lane H: list and author"]
        A1["🧾 ELEVATION_NOTICES, head, author, derived string"]
        A2["📄 NOTICE.md and both READMEs"]
        A3{"🧪 node --test green?"}
        A1 --> A2
        A2 --> A3
        A3 -- "🔴 no: fix" --> A1
        A3 -- "🟢 yes" --> AF{"💬 Operator on notices and author line?"}
        AF -- "✏️ changes" --> A1
    end
    AF -- "👍 fits" --> D1["🏁 Review, commit with operator OK"]
    D1 --> D2["🏷️ Operator releases, cosmos 009 pins the tag"]
```

Nothing on a screen changes in this repository, so the checkpoint shows
text and no screenshot: the eleven notices next to the items of the
attribution page, and the new head and Elevation section of `NOTICE.md`.

## Work order

One lane, H, does all of it; no other lane of the swarm touches this
repository. The steps run in this order. Every path is relative to the
repository root. Every step lands with its tests, the failing test first. A
file, name or behaviour that this section does not list is not part of the
work; where a step leaves a choice open that changes a public name, the
implementer asks instead of choosing.

1. **Wording** (decision 3). Files: none. Resolve the commit `master` of
   `tilezen/joerd` points to, read `docs/attribution.md` at that commit and
   take the eleven items of its block for general use. Record the commit
   and the date for step 3. Stop and show the operator the block if it does
   not hold exactly eleven items with the beginnings of decision 3. Must
   not: take the block for Mapzen's hosted service, add a source the block
   does not list, or change a character inside a notice.
2. **Export** (decisions 2, 4 and 5). Change `horizon.mjs`: add
   `ELEVATION_NOTICES` in the layout of decision 4 above `credits`; inside
   `credits` add `author`, `elevationHead` and `elevationNotices` and
   derive `elevation`. Create `tests/credits.test.mjs`. Must not: change a
   line of the module outside these two declarations, add a top-level
   export, freeze or copy the array, or change `elevationUrl`, `map` or
   `mapUrl`.
3. **Documents** (decisions 5 to 7). Change `NOTICE.md`, `README.md` and
   `ansible/roles/web-app-cst-horizon/README.md`. Must not: touch the Map
   section of `NOTICE.md` or any other part of the role.
4. **Quality**. If Quality flags a notice in `horizon.mjs` or `NOTICE.md`
   as foreign text, report the finding at the checkpoint with the waiver
   entry cosmos carries for its copy as the model. Must not: reword a
   notice to silence the finding, or add a waiver without the operator.
5. **Hand-over**. Tick a criterion of this file only with its proof;
   review; commit only with the operator's OK. Must not: push, tag,
   release, or change the cosmos repository.

### Out of scope

- A licence, URL or holder field per source; a structured export.
- A URL, an e-mail address or a role next to the author's name.
- Any change to the map credit, to tile loading, to `skyline` or `ground`.
- An attribution element, a stylesheet or any drawing of the credits.
- The role's tasks, templates, defaults and Playwright spec; the
  workflows.
- cosmos: its pinned copy, its panel, its `NOTICE.md`; that is cosmos 009.
- A tag, a release, a changelog.

## Acceptance Criteria

### Export

- [x] `credits.elevationNotices` is an array of eleven strings, none empty,
  none repeated, none with white space at either end (unit test).
- [x] `credits.elevationHead` is a string without "; " (unit test).
- [x] `credits.elevation` equals the head and the notices joined by "; "
  (unit test).
- [x] `credits.author` is a non-empty string without white space at either
  end (unit test).
- [x] `credits.elevationUrl`, `credits.map` and `credits.mapUrl` are the
  same strings as on `main` (`git diff main -- horizon.mjs` shows no
  changed line that names one of them).
- [x] The lines between `const ELEVATION_NOTICES = [` and the next line
  `];` in `horizon.mjs`, each without its trailing comma, parse with
  `JSON.parse` to the strings of `credits.elevationNotices`, in order (unit
  test over the source text).
- [x] `grep -c "^const ELEVATION_NOTICES = \[$" horizon.mjs` prints 1.
- [x] `git diff --stat main -- horizon.mjs` shows changes only in the
  declarations of `ELEVATION_NOTICES` and `credits`.

### Wording

- [x] Every string of `credits.elevationNotices` occurs word for word in
  `docs/attribution.md` of `tilezen/joerd` at the commit `NOTICE.md` names
  (one check at the checkpoint: download that file and test each notice
  with `grep -F`).
- [x] The eleven notices stand in the order of that file's block (the same
  check, by line number).

### Documents

- [x] The first sentence of `NOTICE.md` names the author
  (`grep -n "by Kevin Veen-Birkenbach" NOTICE.md` finds a line before the
  first second-level heading).
- [x] The author line of `NOTICE.md` holds the string of `credits.author`
  (one check at the checkpoint: take the name from the export and find it
  in that line).
- [x] The Elevation section of `NOTICE.md` lists exactly the eleven notices
  of the export as bullets, in order (one check at the checkpoint: build
  the expected list from the export and compare it with the bullets).
- [x] The Elevation section of `NOTICE.md` names the 40-digit
  `tilezen/joerd` commit and the date of the reading
  (`grep -n "tilezen/joerd" NOTICE.md`).
- [x] `git diff main -- NOTICE.md` shows no changed line in the section
  "Map: OpenStreetMap".
- [x] `README.md` names `author`, `elevationHead` and `elevationNotices`
  (`grep -n "author\|elevationHead\|elevationNotices" README.md`).
- [x] `ansible/roles/web-app-cst-horizon/README.md` names
  `credits.elevationNotices`
  (`grep -n "elevationNotices" ansible/roles/web-app-cst-horizon/README.md`).

### Unchanged

- [x] `tests/skyline.test.mjs` and `tests/ground.test.mjs` pass without a
  changed line (`git diff --stat main -- tests/skyline.test.mjs
  tests/ground.test.mjs` is empty).
- [x] `git diff --stat main -- ansible/roles/web-app-cst-horizon/tasks
  ansible/roles/web-app-cst-horizon/templates
  ansible/roles/web-app-cst-horizon/defaults .github` is empty.

### Tests

- Unit: `tests/credits.test.mjs` covers the export with its author, the
  derived string and the one-notice-per-line layout; it runs with `node --test "tests/*.test.mjs"`,
  as CI does. Each of its tests fails on `main`.
- Integration: n/a: the role and its deploy do not change; the wording
  check against the attribution page is a single download at the
  checkpoint, not a test, because CI runs without that network access.
- E2E: n/a: nothing a browser shows changes in this repository; the list
  is first drawn by cosmos 009, whose Playwright checks cover it.
