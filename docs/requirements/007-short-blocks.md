# 007 - Short Blocks

**State**: built, 2026-12-31. The decisions of the agent below are not
confirmed yet.

## User Story

A page that asks for the skyline works out 360 directions with 250 steps
each. Until now that happened in one piece, and a slow device stood still for
523 to 861 ms on every page view: no scrolling, no click.

As a visitor with a slow device, I want the page to answer while the hills are
worked out, so that I notice nothing of it.

## Decisions (from the task, 2026-12-30)

1. **Length**: no block is longer than 50 ms at a quarter of the speed.
2. **Same skyline**: the values stay the same to the last one.
3. **One place**: the function lives in horizon and in cosmos; one of them
   owns it.

## Decisions of the agent (not confirmed)

1. **Horizon owns it**: cosmos holds a copy of `horizon.mjs` that is equal
   byte for byte and pinned by its SHA-256, so a repair there would end with
   the next copy. Rejected: a second version in cosmos.
2. **Give way, stay here**: the rays give way to the page after every 8 ms, by
   a message to themselves. Rejected: a worker, because it needs a file and a
   content security policy of its own on every page; `setTimeout`, because a
   browser stretches each of its turns to 4 ms and more; one block per fixed
   number of rays, because such a block grows with a slower device.
3. **8 ms**: half a picture at 60 pictures a second, so scrolling keeps its
   pace. One ray more can follow before the clock is read, 2.4 ms at most on
   the slowest device that was measured.

## Acceptance Criteria

- [x] On a device that needs 861 ms for all rays the page waits at most 50 ms
  at a time, for `skyline` and for `ridges`.
- [x] Both give the same values as on a fast device.
- [x] A signal that aborts between two blocks ends the call with an
  `AbortError`, and a later call works the skyline out anew.

### Tests

- Unit: `tests/blocks.test.mjs`, with a clock that moves by what each read of
  the terrain costs.
