---
name: dbusvn-cleanr
description: Scan memory for duplicates, stale and low-value records. Add yes to execute. Use for /dbusvn-cleanr.
---

The user invoked /cleanr with arguments: the text the user typed after the command name

If you have neither a `cleanr` tool nor a `DBUSVN/` folder in the project, say that
DBUSVN memory only runs where the repo is installed and stop. Do not search the
filesystem for it.

- If the arguments contain `yes`: run the cleanup and report the result.
- Otherwise: scan and show the report only, then tell the user to run `/cleanr yes`
  to execute. Never modify memory without an explicit yes.

Use the `cleanr` tool when it exists (OpenCode). Otherwise run one of these and
show the output verbatim:

```bash
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
```
