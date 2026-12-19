# TECHNICAL_DEBT

Debt visible in `v1.3.0`, ordered by how likely it is to hurt during the upgrade.
Status after v2.0.0 is noted under each item.

**Resolved in v2.0.0:** locking (`memory-core.js` directory lock), dated backups
with manifests plus pre-delete/archive snapshots, shared metadata parsing in
`memory-core.js`, SQLite index with BM25 and optional embeddings, measured
benchmark (`scripts/benchmark.js`), growth integration suite
(`scripts/growth-check.js`). Still open: no CI workflow, and
`MEMORY_STATE.json` can still drift between reports (the index state is
recomputed from Markdown on sync).

1. **Whole-file rewrites with no atomic swap. FIXED in v1.4.0.**
   `/cleanr`, `/clearmemory`, the archive append, `MEMORY_STATE.json` and every
   `memory.js` write now go through a temp file plus `renameSync`
   (`dbusvn-commands.js:writeTextAtomic`, `memory.js:writeText`). A crash leaves
   the old file intact and at most a `.md.tmp` that no reader picks up.
2. **No locking.** Two agents (or an agent plus a manual edit) writing the same
   file at once lose the other's work, silently. The store has no lock file.
3. **Single-slot backup, now verified before the delete. v1.4.0.**
   `/clearmemory` counts the records in the copy and aborts without deleting
   anything when the copy is short, and `/restore` reports when fewer records
   landed than the backup holds. Still one slot: a second clear replaces the
   only backup, which stays the accepted trade-off until dated backups land.
4. **Metadata parsing is duplicated.** `parseMeta` and `META_LINE` in
   `dbusvn-commands.js:204-232` and the regexes in `memory.js` list the same
   field names independently. Every new field (like the `supersedes` pair added
   in `v1.3.0`) has to be added in both, and a miss is silent.
5. **`MEMORY_STATE.json` can drift.** Counters are recomputed whenever a report
   runs, so the file only lies between a manual edit and the next `/memory`.
   Fine today; it becomes a real source-of-truth problem if a database is added
   next to it.
6. **`CUTOFF = "2026-09-14"` is hardcoded** (`dbusvn-commands.js:22`) and now
   three months stale. Old-entry detection is frozen in time.
7. **No test framework, no CI.** `self-check.js` and `check-manifests.js` are
   good but only run when a human remembers. Nothing runs on push.
8. **Fourteen near-identical launchers** in `scripts/bin/`. Each is small, so
   the duplication is cheap, but a change to install behaviour has to reach all
   of them.
9. **Search has no ranking and no scope filter. Ranking FIXED in v1.4.0.**
   `memory.js` now scores title match above body match with a recency nudge
   (`scoreEntry`). Still a substring match with no index, and there is no scope
   filter, so it stays fine for a few hundred records and useless at 10,000.
10. **Retrieval is unmeasured.** No dataset, no metrics, no baseline, so there is
    no way to tell whether a change to search helped or hurt.
