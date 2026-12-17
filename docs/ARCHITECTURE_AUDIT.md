# ARCHITECTURE_AUDIT

Audit of DBUSVN Memory at `v1.3.0` (commit `ba658e0`), done before any upgrade
work. Every claim below comes from reading the source, not from the README.

## What was read

`plugin.js`, `index.js`, `scripts/dbusvn-commands.js` (953 lines),
`scripts/memory-management/memory.js` (421), `scripts/install-agent.js`,
`scripts/build-skill.js`, `scripts/check-manifests.js`, `scripts/self-check.js`,
`scripts/uninstall.js`, `scripts/bin/*.js` (14 host launchers), `commands/*.md` (6),
`skills/*/SKILL.md`, the memory templates in `memory/` and `knowledge/`, all 13
plugin manifests, `AGENT.md`, `README.md`, `INSTALL.md`, `install/*.md`.

## How it works today

- Records are Markdown files with `### Title` sections under `memory/`,
  `knowledge/` and `learning/`. That is the only store. There is no index, no
  database, no cache.
- `scripts/memory-management/memory.js` writes them (add, update, search,
  delete, merge, archive, review). Search is a case-insensitive substring match
  over title plus body (`memory.js:124-142`). No ranking, no fuzzy match.
- `scripts/dbusvn-commands.js` renders the five reports (/memory, /train,
  /cleanr, /clearmemory, /restore) and holds the state in `MEMORY_STATE.json`.
- `plugin.js` exposes those five as OpenCode tools, registers six commands and
  the `dbusvn` skill through both the V2 `setup(ctx)` and the V1 `server()`
  config hook, injects the protocol into the system prompt, and requests
  compaction past `DBUSVN_AUTO_COMPACT` percent (default 80).
- Every other host gets `commands/*.md`, one skill per command, a rules file
  (`.cursor/`, `.windsurf/`, `.clinerules/`, `.kiro/`, `.agents/`,
  `.qoder/rules/`) or a native manifest, plus a launcher in `scripts/bin/`.
- Zero runtime dependencies. `npm install` brings nothing but the package.
- Tests are two Node scripts: `self-check.js` (plugin wiring, tools, backup and
  restore, install paths, V1 and V2 hooks) and `check-manifests.js` (13
  manifests, generated payloads, version sync). There is no test framework and
  no CI: `.github/` holds plugin manifests only, no `workflows/`.
- Data lives in `./DBUSVN` when the project has it, otherwise next to the
  package (`%APPDATA%\dbusvn` on Windows, `~/.config/dbusvn` elsewhere).

## Feature status

| Feature | Existing | Quality | Required action |
|---|---|---|---|
| Memory CRUD | Yes, Markdown via `memory.js` | Works, covered by self-check | Keep |
| Training `/train` | Yes, counters in `MEMORY_STATE.json` | Works | Keep |
| Fix Playbook | Convention (`FIX-###` / `HOW-###`) plus a grep recipe in `AGENT.md` | Works, no tooling | Keep, add lookup helper later |
| Auto compact | Yes, `plugin.js:100-141` | Works, OpenCode only | Keep |
| Memory search | Substring match, `memory.js:124`, ranked since v1.4.0 | No index, no scope filter | Upgrade |
| SQLite | Absent | n/a | Planned |
| Dashboard | Absent | Deliberately rejected on 2026-12-17 in favour of plain Markdown | Planned / needs a decision |
| MCP server | Absent | n/a | Planned |
| Version history | Partial: `ARCHIVE.md` plus the `supersedes` / `superseded-by` chain added in `v1.3.0` | Manual, no diff, no rollback | Partial |
| Conflict resolution | Partial: exact-title `supersedes` pairs listed by `/cleanr` | Report only, manual fix | Partial |
| Observation / event capture | Absent | n/a | Planned |
| Embeddings / vector search | Absent | n/a | Planned |
| Knowledge graph | Absent; only the two link fields | n/a | Planned |
| Secret filtering | Convention in `AGENT.md` plus a refusal on write in `memory.js` (v1.4.0) | Catches keys, tokens, PEM blocks; no ML detection | Partial, extend |
| Review queue | `status: review` counted by `/memory` and listed by `/cleanr` | Works | Keep, extend |
| Path safety | Every `memory.js` file argument must resolve inside the store (v1.4.0) | Works, tested | Keep |
| Multi-host integration | 13 hosts, 14 launchers, generated skills and rules | Manifests validated structurally only, no real host CLI here | Keep |
| Tests | `self-check.js`, `check-manifests.js` | Good coverage of wiring, none of retrieval | Extend |
| CI | Absent | n/a | Planned |
| Docs | `README.md`, `INSTALL.md`, `AGENT.md`, `install/*.md` | Accurate for v1.3.0 | Extend |

## Findings that change the upgrade plan

1. **Zero dependencies is a load-bearing property.** The package installs from
   git on 13 hosts, several of which never run `npm install` (they read the
   files directly). A native module (`better-sqlite3`) means a compile step and
   a prebuilt-binary download on every install. `node:sqlite` is already present
   on this machine's Node 22.14, but it is experimental and needs Node >= 22.5,
   which not every host user has. Any database choice has to survive a host that
   only has Node 18.
2. **The store has two homes.** `./DBUSVN` for project installs, and a global
   folder outside the repo for OpenCode. A database file therefore cannot live
   in the repo, and "copy the folder" and "keep the records" must keep working
   for both.
3. **Live data exists.** The installed store has 146+ records. A migration that
   rewrites them in place is the highest-risk change in this whole program.
4. **`package.json` is `private: true`.** npm is not a distribution channel
   here, which frees the version policy but means nothing can assume a registry
   install.
5. **One earlier decision is directly contradicted by the request.** On
   2026-12-17 the management UI was rejected because it breaks the "plain
   Markdown, no server" positioning. The request now asks for a 14-section
   dashboard. Both cannot hold; the storage decision below settles it.

## Unknowns

- Real behaviour on any host CLI: none of the 13 is installed here.
- Retrieval quality: there is no dataset and no measurement, so "better than
  Claude-Mem" is currently an untestable claim.
- Crash behaviour: `/cleanr`, `/clearmemory`, `/restore` and every `memory.js`
  write now go through a temp file plus `renameSync`, so an interrupted run
  leaves the previous file intact. Verified by `self-check.js` (no `.tmp`
  left behind) but not by killing the process mid-write.
