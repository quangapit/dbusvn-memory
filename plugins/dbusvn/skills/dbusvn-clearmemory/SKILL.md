---
name: dbusvn-clearmemory
description: Permanently delete all memory (no backup). Add yes to confirm. Use for /dbusvn-clearmemory.
---

The user invoked /clearmemory with arguments: the text the user typed after the command name

If you have neither a `clearmemory` tool nor a `DBUSVN/` folder in the project, say
that DBUSVN memory only runs where the repo is installed and stop. Do not search
the filesystem for it.

- If the arguments contain `yes`: delete and report the result.
- Otherwise: show the warning only, then tell the user to run `/clearmemory yes` to
  confirm. Never clear without an explicit yes.

Use the `clearmemory` tool when it exists (OpenCode). Otherwise run one of these
and show the output verbatim:

```bash
node DBUSVN/scripts/dbusvn-commands.js clearmemory
node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
```

`/clearmemory yes` deletes every record: nothing is archived, copied or backed up.
