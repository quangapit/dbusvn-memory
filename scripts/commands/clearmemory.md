---
description: Permanently delete all memory (no backup). Add yes to confirm
---

The user invoked /clearmemory with arguments: $ARGUMENTS

- If the arguments contain `yes`: call the `clearmemory` tool with `confirm: true`, then report the result.
- Otherwise: call the `clearmemory` tool with `confirm: false` to show the warning, and tell the user to run `/clearmemory yes` to confirm. Never clear without an explicit yes.

`/clearmemory yes` deletes every record: nothing is archived, copied or backed up.
