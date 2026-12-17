# Memory Index

This directory is the persistent AI memory store for this project (DBUSVN).
Every important memory entry carries: date created, source/context, description,
confidence level, and relevant project/category.

## Memory files

| File | Purpose | Status |
|------|---------|--------|
| `USER_PROFILE.md` | User identity, working style, and known preferences | active |
| `USER_PREFERENCES.md` | Stated preferences (tooling, style, communication) | active |
| `LEARNED_RULES.md` | Permanent rules learned from corrections and decisions | active |
| `PROJECT_CONTEXT.md` | Current project facts, structure, conventions | active |
| `DECISION_LOG.md` | Architectural and implementation decisions with rationale | active |
| `TASK_HISTORY.md` | Completed tasks and their outcomes | active |
| `FIX_PLAYBOOK.md` | Symptoms → shortest known fix (`FIX-###`) and repeated operations (`HOW-###`) | active |
| `ARCHIVE.md` | Superseded or obsolete knowledge (read-only) | archived |

## How to use

- **Before a task:** read `DBUSVN/AGENT.md`, then `DBUSVN/memory/PROJECT_CONTEXT.md` and
  search `DBUSVN/memory/LEARNED_RULES.md` / `DBUSVN/memory/DECISION_LOG.md` for
  relevant prior knowledge.
- **During a task:** follow recorded preferences and rules; record significant
  new decisions in `DBUSVN/memory/DECISION_LOG.md`.
- **After a task:** run the memory review and update `TASK_HISTORY.md`,
  `LEARNED_RULES.md`, and this index only when a lesson has future value. Do not
  convert every conversation into memory.

## Metadata convention

Each memory entry uses a header block:

```
---
date: YYYY-MM-DD
source: <task-or-context>
confidence: high|medium|low
category: <rule|decision|preference|fact|workflow>
status: active|review|archived|superseded
supersedes: <exact title of the entry this replaces>      (optional)
superseded-by: <exact title of the entry that replaces this>   (optional)
---
```

Never store credentials, passwords, API keys, or private secrets here.
