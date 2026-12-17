# IMPLEMENTATION_ROADMAP

Draft, waiting on the storage decision. Phases are ordered by dependency, not by
how impressive they look. A phase ships only when its tests run and the previous
phase did not regress.

| Phase | Scope | Depends on | Status |
|---|---|---|---|
| 0 | Repository audit (`ARCHITECTURE_AUDIT`, `TECHNICAL_DEBT`, `SECURITY_AUDIT`) | nothing | Done |
| 1 | Storage decision, then the chosen store: schema or format spec, migration with backup, consistency check | Phase 0 | Blocked on decision |
| 2 | Durability: atomic writes, lock file, verified backup, integrity check, crash recovery test | Phase 1 | Atomic writes and verified backup done in v1.4.0; lock file open |
| 3 | Privacy guard: secret detection on write, path-traversal guard, injection warning on read | Phase 2 | Secret and path guards done in v1.4.0; injection warning on read open |
| 4 | Retrieval: ranking, scope filter, and a fixed dataset with measured precision/recall/latency | Phase 1 | Ranking done in v1.4.0; dataset and scope filter open |
| 5 | Trust: verification status, dependency-aware staleness, conflict comparison, version diffs and rollback | Phase 1 | Planned |
| 6 | Observations and sessions: adapter per host capability, normalized events, retention | Phase 1 | Planned |
| 7 | Relationships: link memories to files, libraries, errors and fixes; related lookup | Phase 5 | Planned |
| 8 | MCP server over the same core, with strict schemas and permission checks | Phase 1 | Planned |
| 9 | Interface: only what the storage decision allows, read-only if the plain-Markdown rule survives | Phase 1 | Planned |
| 10 | Security pass, load test at 10k and 100k records, docs, migration guide, release | all | Planned |

## Rules for every phase

1. `node scripts/check-manifests.js` and `node scripts/self-check.js` pass.
2. A regression test exists for anything that could lose data.
3. Nothing the user can see is deleted without a verified backup.
4. No new required dependency without stating the host cost.
5. Docs describe the code that exists, not the code that is planned.

## Deliberately deferred

- Vector search and embeddings: no dataset to prove they help, and a paid API
  cannot be required. Revisit after Phase 4 gives numbers for plain ranking.
- A dashboard that is not read-only: it contradicts the plain-Markdown design
  unless the storage decision changes that.
- A benchmark against Claude-Mem: it needs both systems on the same dataset and
  hardware. Until then the honest statement is "not compared".
