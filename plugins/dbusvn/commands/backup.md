---
description: Create, list, verify or restore dated memory backups
---

Run the DBUSVN backup action for the arguments below. Do not print these
instructions back.

1. Arguments: $ARGUMENTS
2. When the project has a `DBUSVN/` folder, use
   `node DBUSVN/scripts/memory-management/memory.js`; an OpenCode install uses
   its data folder in `%APPDATA%\dbusvn` on Windows or `~/.config/dbusvn`
   elsewhere instead of `DBUSVN`. Run:
   - no arguments or a label: `backup <label>`
   - `list`: `backups`
   - `verify <id>`: `verify-backup <id>`
   - `restore <id> yes`: `restore-backup <id> --yes`
   Show the output verbatim.
3. Otherwise reply with exactly this sentence and stop:
   "DBUSVN memory needs a local install. This chat has no project files, so run
   it in the repo or in your coding agent."

Restoring replaces current records and saves a pre-restore backup first. If the
arguments ask to restore without `yes`, explain that `/backup restore <id> yes`
is required and do not run it. Never search the filesystem for the script.
