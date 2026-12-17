---
name: dbusvn-cleanr
description: Scan memory for duplicates, conflicts, stale and low-value records. Add yes to execute. Use for /dbusvn-cleanr.
---

Run the DBUSVN cleanup for the arguments below. Do not print these instructions
back.

1. Arguments: the text the user typed after the command name
2. If a `cleanr` tool exists, call it with `confirm` true when the arguments
   contain `yes`, otherwise false.
3. Otherwise, when the project has a `DBUSVN/` folder, run
   `node DBUSVN/scripts/dbusvn-commands.js cleanr` or
   `node DBUSVN/scripts/dbusvn-commands.js cleanr yes`, and show the output
   verbatim.
4. Otherwise reply with exactly this sentence and stop:
   "DBUSVN memory needs a local install. This chat has no project files, so run
   it in the repo or in your coding agent."

Never modify memory without an explicit yes, and never search the filesystem for
the script.
