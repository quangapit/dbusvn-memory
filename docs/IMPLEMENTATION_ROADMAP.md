# IMPLEMENTATION_ROADMAP

Storage decision (2026-12-19): Markdown stays the source of truth; SQLite is a
rebuildable index for metadata, BM25 search, relations, usage and analytics.
Everything in the index can be rebuilt from Markdown.

| Phase | Scope | Depends on | Status |
|---|---|---|---|
| 0 | Repository audit (`ARCHITECTURE_AUDIT`, `TECHNICAL_DEBT`, `SECURITY_AUDIT`) | nothing | Done |
| 1 | Storage decision, then the chosen store: schema or format spec, migration with backup, consistency check | Phase 0 | Done in v2.0.0 (Markdown + rebuildable SQLite index) |
| 2 | Durability: atomic writes, lock file, verified backup, integrity check, crash recovery test | Phase 1 | Done in v2.0.0 (directory lock, dated backups, `integrity`) |
| 3 | Privacy guard: secret detection on write, path-traversal guard, injection warning on read | Phase 2 | Done in v2.0.0 (symlink guard, expanded patterns, search/recall notice) |
| 4 | Retrieval: ranking, scope filter, and a fixed dataset with measured precision/recall/latency | Phase 1 | Done in v2.0.0 (hybrid BM25 + lexical + optional embeddings, benchmark) |
| 5 | Trust: verification status, dependency-aware staleness, conflict comparison, version diffs and rollback | Phase 1 | Partly done: verified-on and stale; dated backups restore rollback; conflict diffs open |
| 6 | Observations and sessions: adapter per host capability, normalized events, retention | Phase 1 | Not started |
| 7 | Relationships: link memories to files, libraries, errors and fixes; related lookup | Phase 5 | Done for records: relations table and `graph`; file-level links open |
| 8 | MCP server over the same core, with strict schemas and permission checks | Phase 1 | Not started |
| 9 | Interface: only what the storage decision allows, read-only if the plain-Markdown rule survives | Phase 1 | Not started |
| 10 | Security pass, load test at 10k and 100k records, docs, migration guide, release | all | Open: benchmark covers 195 records; load test and release notes remain |

## Rules for every phase

1. `node scripts/check-manifests.js`, `node scripts/self-check.js` and
   `node scripts/growth-check.js` pass.
2. A regression test exists for anything that could lose data.
3. Nothing the user can see is deleted without a verified backup.
4. No new required dependency without stating the host cost.
5. Docs describe the code that exists, not the code that is planned.

## Deliberately deferred

- File-level links between records and source files, and host observation
  adapters: they need host capabilities that are not verified here.
- A dashboard and an MCP server: not built in this pass.
- A published savings percentage: the honest number needs a token measurement,
  not an estimate.
