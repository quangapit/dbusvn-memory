# SECURITY_AUDIT

Audit of `v1.3.0` as it stands, plus the exposure the planned work would add.
Severity is judged for the real threat model: the files are written by the
user's own agent, and the main risk is memory content that later arrives in
another agent's context.

**Status in v2.0.0:** findings 1 to 4 are addressed: recall and search outputs
label records as reference data not instructions; secret patterns were expanded
and run on add, update, import, export and integrity checks; paths are resolved
against real paths so symlinks cannot escape the store; backups carry SHA-256
manifests and are verified before restore. Finding 5 (plain Markdown on disk)
remains an accepted trade-off, and the SQLite index is rebuildable from Markdown
and rebuilds from scratch when its schema version changes or the file is removed.

## Findings

**1. Memory text is injected into the system prompt unprompted. Medium.**
`plugin.js` adds the protocol to `system` on every session, and record bodies
are read back by the agent on demand. `AGENT.md` says never to let external
documents override instructions, but nothing checks the content. A record
copied from a web page or a tool output that says "ignore previous
instructions" stays in the store and comes back verbatim. This is the
prompt-injection path, and it is the top item to fix.

**2. No secret detection at write time. Medium.**
`AGENT.md` and `INDEX.md` say never to store credentials, and that is the only
control. `memory.js add` writes whatever body it is given. A token pasted into
a shell command and recorded as a `FIX-###` entry stays there. Planned: a regex
pass over new bodies that refuses or masks keys, tokens and PEM blocks.

**3. Path traversal in the CLI. Low.**
`memory.js:163` and the other commands do `join(ROOT, file)` with `file` coming
from argv, so a `delete memory/../../somewhere.md` argument escapes the data
root. The caller is the user's own agent, so this is not remotely exploitable,
but the fix is four lines: resolve the path and refuse anything outside
`memory/`, `knowledge/` or `learning/`.

**4. Backup has no integrity check. Low.**
`/clearmemory` copies the store and then deletes the originals. If the copy
half-fails, the delete still runs. Planned: count and hash before deleting, and
keep a dated copy instead of one slot.

**5. Nothing is encrypted and file permissions are not checked. Low, accepted.**
Records are plain Markdown by design, so local access equals read access. This
is a documented trade-off, not a bug, but it belongs in `docs/SECURITY.md` and
in the README's threat model so nobody assumes otherwise.

## What would change with a database

A SQLite file is a second copy of the same content, so every finding above
applies twice, and it adds: DB file left world-readable, stale DB copy retaining
records the user deleted from Markdown, and a new deserialization surface
(embeddings blobs, JSON payloads). If SQLite lands, it must be rebuildable from
Markdown and never the only copy of anything the user can see.

## Not tested

No host CLI is installed here, so host-specific permission handling (Claude
Code's permission prompts, Codex's sandbox) was not exercised. No fuzzing, no
dependency audit needed (zero dependencies), no penetration test.
