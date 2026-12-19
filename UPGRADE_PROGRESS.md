# UPGRADE_PROGRESS

Branch: `main`; `upgrade/v2-hybrid` (cut from `v1.3.0`, commit `ba658e0`) is kept in
sync with it.

## Done

**Phase 0, audit** (commit `ba3a56f`): `docs/ARCHITECTURE_AUDIT.md`,
`docs/TECHNICAL_DEBT.md`, `docs/SECURITY_AUDIT.md`,
`docs/IMPLEMENTATION_ROADMAP.md`. Three findings decided the rest: zero
dependencies today, `node:sqlite` is experimental and needs Node >= 22.5, and
the live store holds 146+ records.

**Phase 2, durability** (`v1.4.0`):

- Temp file plus `renameSync` for every Markdown write in `dbusvn-commands.js`
  and `memory.js`, and for `MEMORY_STATE.json`.
- `/clearmemory` counts the records in the backup and aborts without deleting
  anything when the copy is short.
- `/restore` reports when fewer records landed than the backup holds.

**Phase 3, privacy guard** (`v1.4.0`, partial):

- `memory.js add` and `update` refuse a body that matches a private key, an API
  token or a `key = value` secret, with `--force` for placeholders.
- Every `memory.js` file argument must resolve inside `memory/`, `knowledge/`
  or `learning/`.

**Phase 4, retrieval** (`v1.4.0`, first slice): `memory.js search` ranks exact
title above title match above body match, with a small recency nudge, and prints
the score. No dataset and no measured precision yet.

Tests: `self-check.js` covers the refusals, the absent temp file and the ranked
output. `check-manifests.js` and `self-check.js` both pass.

**`/cleanr` runs itself** (`v1.5.0`): no `yes` needed. The user asked for it on
2026-12-17, on the condition that nothing valuable is dropped, so the execution
path now archives every record that has a body into `memory/ARCHIVE.md` and only
drops an empty template stub. `/cleanr scan` keeps the report-only path, and
`self-check.js` asserts a low-value record ends up in `ARCHIVE.md` rather than
being deleted.

**Five memory features** (`v1.6.0`), shipped on `main`:

- Smart Recall: one ranked matcher (`cmdSearch`) behind `memory.js search`, an
  OpenCode `search` tool and `/search` on every host. Multi-word queries, tags
  and a `maxChars` cap, all tested.
- Self-Improving: `- verified-on:` on a record, `memory.js verify` to stamp it,
  and `/cleanr` lists fixes not verified in 90 days. Verified entries are kept.
- Reliable Memory: `- depends-on: react@18`, `memory.js stale react@18` marks the
  affected records `status: review` and names them. Nothing is concluded for the
  user.
- Automatic Learning: `/learn` reviews the current session and stores what has
  lasting value, on any host. No end-of-session hook, because this OpenCode
  version exposes none that can be trusted.
- Unified Memory: every record carries `- agent:`, stamped from `AGENT_ID` at
  startup, so one store can be written by several hosts.

**v2.0.0, long-term memory layer** (commit on `main`):

- Shared `scripts/memory-core.js`: parsing, atomic writes, directory lock,
  symlink-safe paths, expanded secret guard, dated backups with SHA-256
  manifests, adaptive importance and staleness.
- `scripts/memory-index.js`: rebuildable SQLite index (entries, token table,
  FTS5 when available, relations, usage, embeddings, events); analytics.
- `scripts/memory-embed.js` + `scripts/memory-search.js`: optional local/remote
  embeddings and hybrid ranking (lexical + BM25 + vector + importance).
- `scripts/memory-ops.js`: distillation, graph, adaptive report, cross-agent
  export/import, integrity and analytics reports.
- `memory.js` new commands: `feedback`, `distill`, `graph`, `adaptive`, `backup`,
  `backups`, `verify-backup`, `restore-backup`, `integrity`, `export`, `import`,
  `analytics`, `index`, `embed`; lock + backup on delete/archive.
- `scripts/growth-check.js` integration suite and `scripts/benchmark.js`
  synthetic fixture benchmark.
- Docs: `CHANGELOG.md`, README maintenance section, AGENT.md feedback/outcome
  notes, roadmap statuses.

## Blocked

Storage decision answered on 2026-12-19: Markdown stays source of truth, SQLite is
a rebuildable index. Remaining open scope is in `docs/IMPLEMENTATION_ROADMAP.md`
(phases 5, 6, 8, 9, 10): conflict diffs, observation adapters, MCP server,
interface, load test and release publishing.

## Next step

1. Load-test the index and search at 10k records and record numbers.
2. Publish the v2.0.0 release after review.
3. Pick the next phase from the roadmap (conflict diffs, observation adapters or
   MCP server).

## How to resume

```
cd C:\Users\Asus\dbusvn-memory
git branch --show-current        # main
node scripts/check-manifests.js
node scripts/self-check.js
```
