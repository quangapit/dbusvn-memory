---
description: Start or stop DBUSVN learning mode. Add yes to start, confirm to stop and report.
---

The user invoked /train with arguments: $ARGUMENTS

- If the arguments contain `yes`: call the `train` tool with `action: "start"`, then follow learning mode for the rest of the session.
- If the arguments contain `confirm`: call the `train` tool with `action: "stop"` and show its report verbatim.
- Otherwise: call the `train` tool with `action: "status"` and show its output.

## Learning mode rules

While training is active, evaluate every message the user sends for knowledge worth
keeping. Store only what has lasting value, then report what you did with
`train` (`action: "record"`).

Keep and store (via `DBUSVN/scripts/memory-management/memory.js add`):
- durable facts about the user, the project, tools or environment
- explicit preferences, corrections and rules
- decisions with rationale
- reusable workflows and solved errors

Drop and count as skipped:
- greetings, small talk, filler and one-off remarks
- duplicates of something already in memory
- transient state (today's numbers, temporary paths, scratch output)
- secrets, credentials and anything private

Never store junk to look productive. If a message contains nothing worth keeping,
record it only as skipped. Keep each stored entry short and factual.
