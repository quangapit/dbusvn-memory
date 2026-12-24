# Changelog

## 2.3.0

- **Direct slash commands for the v2 tools**: eight new commands in `commands/`
  ship to every plugin host as `/dbusvn:<name>` or `/dbusvn-<name>` and are
  registered by the OpenCode plugin on both V1 and V2:
  - `/review` - duplicates, active conflicts, review flags, low confidence
  - `/scan [--json] [--strict]` - sensitive tokens, keys and local paths
  - `/redact <file> <title>` - mask one record in place with a backup
  - `/pack [file.json] [--project <name>] [--redact]` - pack to Downloads
  - `/sync [file.json] [--prefer local|incoming]` - apply the newest shared pack
  - `/distill [yes]` - preview or merge near-duplicate records
  - `/backup [label|list|verify <id>|restore <id> yes]` - dated backups
  - `/integrity` - metadata, secrets, symlinks, duplicates and index drift
- Manifests, generated command skills, README/INSTALL tables and self-check
  expectations updated for the 16-command set.

## 2.2.0

- **Pack goes to Downloads**: `memory.js pack` without a path writes
  `dbusvn-pack-<project>-<YYYYMMDD-HHMMSS>.json` into the user's Downloads folder
  (`DBUSVN_DOWNLOAD_DIR` overrides it). An explicit path also gets a dated copy
  in Downloads unless `--no-downloads` is passed. Output prints the sharing hint
  and the command for the other machine.
- **One-command update**: `memory.js sync [file.json] [--prefer local|incoming]
  [--project <name>] [--redact] [--dry-run]` picks the newest
  `dbusvn-pack-*.json` in Downloads (or the given file) and merges it into the
  store in one step: no `--yes` needed, new records added, conflicts reported
  and kept local by default, backup saved first, idempotent on repeat.
- **Flag parsing fix**: positional file arguments are no longer confused with
  values of `--project`, `--prefer`, `--min-confidence` and similar flags in
  `pack`, `unpack`, `sync`, `export`, `import`; `pack --project x` now means the
  default Downloads output instead of treating `x` as a path.

## 2.1.0

- **Sensitive data guard**: `add`/`update` scan for tokens, keys, bearer tokens
  and local absolute paths (Windows user paths, `/home`, `/Users`, `/root`, UNC)
  before writing. Plain writes are refused; `--redact` masks matches as
  `[REDACTED: <kind>]`; `--force` still stores placeholders. `memory.js scan
  [--json] [--strict]` lists every flagged record with ready-to-copy `redact`
  and `delete` commands; `memory.js redact <file> <title>` masks one entry in
  place with a backup.
- **Portable full-store pack**: `memory.js pack <file.json> [--project <name>]
  [--redact]` exports every record (active and archived) with saved date,
  confidence, relative file path, hash, project name, export timestamp and an
  anonymous machine id; warns about sensitive records.
- **Unpack with conflict warnings**: `memory.js unpack <file.json> [--yes]
  [--prefer local|incoming] [--project <name>] [--redact]` restores on a new
  machine or merges into an existing store. Preview by default; records changed
  on both machines for the same project are listed as conflicts with local vs
  incoming date/confidence/hash and stay local unless `--prefer incoming`.
  Invalid and traversal paths are skipped; a backup is saved before merging.

## 2.0.0

Long-term memory upgrade. Markdown stays the source of truth; SQLite is a
rebuildable index on top of it.

- **Memory core**: shared `memory-core.js` (parsing, atomic writes, lock,
  secret guard, versioned backups, adaptive scoring). Writers take a directory
  lock and resolve real paths so symlinks cannot escape the store.
- **Hybrid search**: lexical field matches, BM25 over the SQLite index (FTS5
  when the built-in SQLite provides it, token-table BM25 otherwise), optional
  embeddings (local hashing or remote OpenAI-compatible endpoint) and score
  reranking. Falls back to in-memory BM25 without `node:sqlite`.
- **Intelligent recall**: auto-recall now uses the hybrid ranker, skips archived
  records and still keeps the 3-record / 1200-char budget.
- **Self-learning**: `memory.js feedback <file> <title> --helped yes|no` records
  whether a record helped; `add` accepts `--outcome`, `--tags` and
  `--depends-on`. Feedback feeds adaptive importance and ranking.
- **Knowledge distillation**: `memory.js distill [--yes]` finds near-duplicate
  clusters, merges unique lines, preserves code indentation, supersedes the
  copies and backs up first.
- **Knowledge graph**: relations table for explicit links, merges, dependencies,
  shared tags and title mentions; `memory.js graph <title>`.
- **Adaptive memory**: importance and staleness scoring; `memory.js adaptive`.
- **Cross-agent sharing**: `memory.js export` and `import` with confidence and
  agent filters, secret scanning, deduplication and provenance (`source: shared:*`).
- **Security**: symlink-safe paths, extra secret patterns (AWS keys, fine-grained
  GitHub tokens, bearer tokens), lock recovery, injection notice on search
  output, secret scanning in export/import and `integrity`.
- **Backup and recovery**: dated snapshots under `backups/` with SHA-256
  manifests, `backup`, `backups`, `verify-backup`, `restore-backup`, a
  pre-restore snapshot, and automatic backups before delete, archive, distill,
  import and `/clearmemory`.
- **Analytics**: search hit rate, recall injections, feedback and top-used
  records via `memory.js analytics`; stored in the rebuildable index.
- **Benchmark**: `scripts/benchmark.js` on a synthetic fixture; new
  `scripts/growth-check.js` integration suite.
- **Review command fixed**: `memory.js review` now scans `memory/`, `knowledge/`
  and `learning/`, ignores templates and archived copies, and reports duplicate
  active titles, active supersedes/merges conflicts, `status: review` entries
  and low-confidence entries. `verify` clears the review flag in any folder.

- **All hosts**: every host id works in the installer, including Kimi, Aider,
  Zed, CodeWhale, Cursor, Windsurf, Cline, Kiro, Goose, OpenClaw and OpenCode,
  each with its own `dbusvn-<id>` bin; `--data-only` works for any unknown id;
  formatted rules files are copied from the shipped files. Docs list the full set.

## 1.7.0

- Auto-recall: the OpenCode plugin injects a short `DBUSVN recall` block with
  the closest records for the current prompt, cached per prompt and turn.
  Enabled by default; `DBUSVN_RECALL=0` turns it off, with `DBUSVN_RECALL_LIMIT`,
  `DBUSVN_RECALL_CHARS` and `DBUSVN_RECALL_MIN_SCORE` overrides.

## 1.6.0

- Smart Recall: one ranked matcher for `memory.js search`, the `search` tool and
  `/search`, with tag matching and a `maxChars` cap.
- Self-Improving: `- verified-on:`, `memory.js verify`, and `/cleanr` lists
  fixes not verified in 90 days.
- Reliable Memory: `- depends-on:` metadata and `memory.js stale <dep>` marks
  affected records `status: review`.
- Automatic Learning: `/learn` reviews the session and stores what has lasting
  value.
- Unified Memory: records carry `- agent:` stamped from `AGENT_ID`.

## 1.5.1

- Fixed metadata flags taking the file path as the value; added
  `memory.js repair-metadata [--yes]`.

## 1.5.0

- `/cleanr` runs without confirmation and archives every record with content
  into `ARCHIVE.md`; only empty template stubs are dropped.

## 1.4.0

- Atomic writes (temp file + rename) across commands and `memory.js`.
- Verified backup count in `/clearmemory` and `/restore`.
- Write guards: refuse secret-shaped bodies and paths outside the store.
- Ranked search.

## 1.3.0

- Supersedes links, review state and cleanup conflict reporting.
