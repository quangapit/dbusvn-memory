# Learning Protocol

Structured self-learning workflow. Run this evaluation whenever a task is
completed, before deciding what (if anything) to save to memory.

## Header

- date: 2026-12-12
- source: system-initialization
- confidence: high
- category: protocol
- status: active

## Evaluation questions (answer in order)

1. What was the objective?
2. What approach was used?
3. What worked well?
4. What failed?
5. What did the user correct?
6. What reusable lesson was discovered?
7. Should this lesson become a permanent rule?

## Save criteria (save only if at least one applies)

- Explicit user correction.
- Repeated user preference.
- Important architectural or implementation decision.
- Reusable technical solution.
- Repeated mistake and its prevention.
- Long-term project requirement.

## Do NOT save

- Temporary or irrelevant information.
- Every conversation or turn.
- Unverified assumptions as facts.
- Credentials, passwords, API keys, private secrets.

## Output of the protocol

Record the result in `learning/FEEDBACK_LOG.md` and, when a lesson qualifies,
promote it to `memory/LEARNED_RULES.md` or `memory/DECISION_LOG.md` and update
`memory/TASK_HISTORY.md`.

## Confidence levels

- `high`: directly observed or explicitly confirmed by the user.
- `medium`: inferred from repeated behavior or strong evidence.
- `low`: a guess or single-observation inference; treat as an assumption.
