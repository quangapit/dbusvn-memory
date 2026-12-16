---
name: dbusvn-memory
description: Memory records, usage percentage and categories. Use for /dbusvn-memory.
---

Show the DBUSVN memory report.

If you have neither a `memory` tool nor a `DBUSVN/` folder in the project, say that
DBUSVN memory only runs where the repo is installed and stop. Do not search the
filesystem for it.

- If a `memory` tool exists, call it with no arguments.
- Otherwise run `node DBUSVN/scripts/dbusvn-commands.js memory`. An OpenCode install
  keeps its data outside the project, in `%APPDATA%\dbusvn` on Windows or
  `~/.config/dbusvn` elsewhere; use that path instead of `DBUSVN`.

Show the output verbatim. Do not summarize or add commentary unless the user asks
for it.
