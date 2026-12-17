# UPGRADE_PROGRESS

Branch: `upgrade/v2-hybrid` (cut from `v1.3.0`, commit `ba658e0`). `main` is
untouched.

## Done

- Phase 0 audit: `docs/ARCHITECTURE_AUDIT.md`, `docs/TECHNICAL_DEBT.md`,
  `docs/SECURITY_AUDIT.md`, `docs/IMPLEMENTATION_ROADMAP.md`.
- Three findings that decide the shape of the rest:
  1. zero dependencies today, and several hosts never run `npm install`;
  2. `node:sqlite` exists on Node 22.14 but is experimental and needs >= 22.5;
  3. the live store holds 146+ records, so any migration is the riskiest step.

## Blocked

Phase 1 needs one answer: is Markdown still the source of truth (SQLite as a
rebuildable index), or does SQLite become the source of truth (Markdown as an
export)? Everything from Phase 2 on takes its shape from that answer. Also
unresolved: whether the management UI is back, since that was rejected on
2026-12-17 as a break from the plain-Markdown design.

## Next step once unblocked

1. Write the design doc for the chosen store under
   `docs/superpowers/specs/`, get it approved.
2. Phase 2 first, not Phase 3: make the existing writes atomic and the existing
   backup verified, because that protects the 146 live records and needs no new
   storage at all.
3. Then Phase 1 storage work behind a `--dry-run` migration that reports what it
   would change.

## How to resume

```
cd C:\Users\Asus\dbusvn-memory
git branch --show-current        # upgrade/v2-hybrid
node scripts/check-manifests.js  # manifests ok (13 files, version 1.3.0)
node scripts/self-check.js       # self-check ok
```

Nothing on this branch has been merged or pushed yet.
