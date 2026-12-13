---
description: Start learning mode, stop and report, or stop and save what was learned
---

The user invoked /train with arguments: $ARGUMENTS

- If the arguments contain `yes`: call the `train` tool with `action: "start"`, then follow learning mode for the rest of the session.
- If the arguments contain `save`: save first (see "Saving at stop"), then call the `train` tool with `action: "stop"` and show its report verbatim.
- If the arguments contain `confirm`: call the `train` tool with `action: "stop"` and show its report verbatim.
- Otherwise: call the `train` tool with `action: "status"` and show its output.

## Saving at stop

`/train save` keeps the session's knowledge before it ends. `/train confirm` does not save anything extra.

1. List what this session learned: the `learned` titles plus anything you noted but did not store.
2. Skip what is already stored: `node DBUSVN/scripts/memory-management/memory.js search "<keyword>"`.
3. Store the rest: `node DBUSVN/scripts/memory-management/memory.js add <file> "<title>" "<body>"`. Knowledge goes to `knowledge/`, rules and decisions to `memory/`. One short, factual entry per item.
4. Then stop and show the report.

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
