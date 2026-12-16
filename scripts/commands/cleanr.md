---
description: Scan and clean memory. Add yes to execute
---

The user invoked /cleanr with arguments: $ARGUMENTS

- If the arguments contain `yes`: call the `cleanr` tool with `confirm: true`, then report the result.
- Otherwise: call the `cleanr` tool with `confirm: false` to show the scan report, and tell the user to run `/cleanr yes` to execute. Never modify memory without an explicit yes.
