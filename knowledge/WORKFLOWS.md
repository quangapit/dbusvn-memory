# Workflows

Step-by-step procedures for working with the memory and self-learning system.

## Header

- date: 2026-12-12
- source: system-initialization
- confidence: high
- category: workflow
- status: active

## Before a task

1. Read `AGENT.md` and `AGENTS.md`.
2. Read `DBUSVN/memory/PROJECT_CONTEXT.md` for current project facts.
3. Search memory (`DBUSVN/scripts/memory-management/memory.js search <query>` or grep)
   for relevant prior knowledge in `LEARNED_RULES.md`, `DECISION_LOG.md`,
   `USER_PREFERENCES.md`.
4. Load only the context necessary for the task.

## During a task

1. Follow recorded preferences and rules.
2. Record significant new decisions in `DBUSVN/memory/DECISION_LOG.md`.
3. Do not store credentials, passwords, API keys, or private secrets.
4. Avoid storing temporary or irrelevant information.

## After a task

1. Evaluate whether new knowledge has future value (corrections, repeated
   preferences, architectural decisions, reusable solutions, repeated mistakes,
   long-term requirements).
2. If yes: update `TASK_HISTORY.md`, `LEARNED_RULES.md`, `DECISION_LOG.md`,
   and `DBUSVN/memory/INDEX.md` as appropriate.
3. Run duplicate/conflict detection (`DBUSVN/scripts/memory-management/memory.js review`).
4. Report what was changed.

## Adding a memory

`node scripts/memory-management/memory.js add <file> <title> "<body>"`

## Searching memory

`node scripts/memory-management/memory.js search <query>`

## Reviewing memory

`node scripts/memory-management/memory.js review`
