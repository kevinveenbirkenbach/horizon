# 005 - The Tile Role in Its Own Repository

## User Story

This repository holds two things: the library `horizon.mjs`, which any page
can use, and the role that runs the tile service of an Infinito.Nexus
server. Infinito.Nexus wants every role in a repository of its own, under a
normal name, tested by the checks of core. Until then the role cannot become
an official one, and nobody can simply switch it on.

As the owner of a server, I want to switch on the tile service like any
other official role, so that my visitors see their real mountains and no
map service learns where they are.

As a developer, I want the library without the server part, so that I find
what I need at once.

## Decisions (2026-12-25; the owner confirms the proposals)

1. **After cosmos, in the same way** (*accepted by the owner, card
   `320111b5c486359b`*): the role moves once the role of cosmos has moved,
   as requirement 020 of
   [cosmos](https://github.com/kevinveenbirkenbach/cosmos) describes. The
   way is proven once and then repeated. Rejected: leaving the role here,
   because core gives up the names that begin with `web-app-cst-`.
2. **Names** (*proposal*): the repository is
   `infinito-nexus/i8-role-horizon`, the role `web-app-horizon`, as core
   requirement
   [142](https://github.com/infinito-nexus/core/blob/main/docs/requirements/142-official-roles.md)
   asks in D1 and D2. The address `horizon.<DOMAIN_PRIMARY>` stays.
3. **What moves** (*proposal*): the role, and `tests/proxy/` with the job
   `proxy`. The library, its tests, the credits and the requirements 001 to
   004 stay here; the open box of 004 on the Playwright spec is proven in
   the new repository.
4. **Licence** (*proposal*): MIT, as today.
5. **No library in the role** (*proposal*): the role serves tiles and holds
   no code of the library, so it needs no pin on a horizon release.
6. **Official, but not everywhere** (*proposal*): core lists the role with
   `bundled: false`, so a server gets it only when its inventory names it.
   Rejected: `bundled: true`, because a server without the skyline needs no
   tile service.
7. **One step, no double life** (*proposal*): the role leaves this
   repository in the pull request that follows the first green release of
   the new one. Rejected: both for a while, because every repair would then
   have to be made twice.
8. **The old file goes first** (*proposal*): the role writes its zones into
   a file that carries the role's name, but the zones have fixed names. With
   the old file still there, the web server finds every zone twice and does
   not start. So the new role removes the file of the old one before it
   writes its own. The folder of the cache does not carry the role's name,
   so the tiles survive the move.

## Approach

```mermaid
flowchart TD
    subgraph P["🧭 0 · Preparation"]
        P1["📋 Write requirement"] --> P2{"✅ Owner confirms?"}
        P2 -- "✏️ corrections" --> P1
        P2 -- "🤖 yes" --> P3["🌌 Role of cosmos has moved"]
        P3 --> P4["👤 Owner creates the empty repository"]
    end
    P4 --> A1
    subgraph A["📦 A · New repository"]
        A1["🧱 Core's tool renders the frame"] --> A2["🚚 Role and proxy tests move"]
        A2 --> A3{"🧪 Verify of core green?"}
        A3 -- "🔴 no: fix" --> A2
    end
    A3 -- "🟢 yes" --> B1
    subgraph B["🔗 B · Core"]
        B1["🏷️ First release"] --> B2["📇 Entry in the list of official roles"]
        B2 --> B3{"💬 Owner feedback?"}
        B3 -- "✏️ changes" --> A2
    end
    B3 -- "👍 fits" --> C1["🧹 Role leaves this repository"]
```

## Acceptance Criteria

### New repository

- [ ] `python -m cli.contributing.role.audit <path>` of core reports nothing
  for the checkout of `i8-role-horizon`.
- [ ] Its workflow `verify.yml` is green on `main` and calls
  `call-role-verify.yml` at the commit that `infinito.yml` names.
- [ ] The job `proxy` runs there with every test of `tests/proxy/` that ran
  here before the move, and none is skipped.

### Server

- [ ] The Playwright spec of the role passes in a deploy: a tile of both
  layers is served, and a foreign origin gets 403.
- [ ] A deploy of `web-app-horizon` over a server that ran
  `web-app-cst-horizon` ends with a running web server and one file with the
  zones; without the step of decision 8 the same test is red.
- [ ] After that deploy a tile that lay in the cache is served without a
  request to the map service.

### Core

- [ ] `meta/official_roles.yml` lists `web-app-horizon` with tag, commit and
  `bundled: false`.
- [ ] A deploy whose inventory does not name the role pulls nothing of it.

### This repository

- [ ] `ansible/` and `tests/proxy/` are gone, and the README links to the
  new repository.
- [ ] The README of the new repository tells how to run the tests of
  `tests/proxy/`, and the README here names them no longer.
- [ ] The required check `test` is green without the job `proxy`.
- [ ] `horizon.mjs` is the same file before and after the move:
  `git diff --exit-code <commit before the move> <commit of the move> --
  horizon.mjs` reports nothing.

### Tests

- Unit: [ ] the tests of the library stay here and keep passing.
- Integration: [ ] the job `proxy` in the new repository, with one more test
  for the file of the old role.
- E2E: [ ] the Playwright spec of the role in the verify run of core.

## Only the owner can do this

- Create the empty repository `infinito-nexus/i8-role-horizon`.
- Rename the group in the inventory of a server that already runs the role.
