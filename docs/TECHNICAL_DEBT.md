# TECHNICAL_DEBT

Debt visible in `v1.3.0`, ordered by how likely it is to hurt during the upgrade.

1. **Whole-file rewrites with no atomic swap.** `/cleanr` and `/clearmemory`
   rebuild each Markdown file with `writeFileSync` (`dbusvn-commands.js:515` and
   `:731`). A crash mid-write leaves a truncated file. Fix: write to
   `<file>.tmp` and `renameSync`, and keep the previous copy until the rename
   succeeds. Anything the SQLite work adds must not make this worse.
2. **No locking.** Two agents (or an agent plus a manual edit) writing the same
   file at once lose the other's work, silently. The store has no lock file.
3. **Single-slot backup with no verification.** `/clearmemory` copies the three
   folders and trusts `cpSync`. Nothing compares counts or hashes, and the next
   clear overwrites the only backup.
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
9. **Search has no ranking and no scope filter** (`memory.js:124-142`). Fine for
   146 records, useless at 10,000.
10. **Retrieval is unmeasured.** No dataset, no metrics, no baseline, so any
    claim about quality (including against Claude-Mem) is unfalsifiable today.
