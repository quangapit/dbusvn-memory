# Best Practices

Proven practices for this project and the memory & self-learning system.

## Header

- date: 2026-12-12
- source: system-initialization
- confidence: high
- category: practice
- status: active

## Practices

1. **Read before acting.** Always read `AGENT.md`, `AGENTS.md`, and
   `memory/PROJECT_CONTEXT.md` before starting a task.
2. **Save only valuable knowledge.** Explicit user corrections, repeated
   preferences, architectural decisions, reusable solutions, repeated mistakes,
   and long-term requirements qualify. Not every conversation becomes memory.
3. **Never overwrite history.** Mark decisions/rules `retired` or `superseded`
   instead of deleting or silently replacing them.
4. **No secrets.** Never record credentials, passwords, API keys, or private
   secrets. Treat any credentials file as a trust boundary.
5. **Distinguish fact from assumption.** Mark unverified claims as
   `confidence: low` and `verified: no`; do not present assumptions as facts.
6. **Keep memory concise.** Archive obsolete knowledge instead of leaving it
   active; review regularly for duplicates and conflicts.
7. **Ask before recording sensitive personal information.** Never infer
   preferences from a single conversation.
