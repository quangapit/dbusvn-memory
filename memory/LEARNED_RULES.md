# Learned Rules

Permanent rules learned from explicit user corrections, repeated preferences,
important architectural decisions, and repeated mistakes. These rules guide
future work across sessions.

## Header

- date: 2026-12-13
- source: system-initialization
- confidence: high
- category: rule
- status: active

## Rules

None recorded yet.

## Rule format

Each rule entry:

```
### <Rule title> (R-###)
- date: YYYY-MM-DD
- source: <task or correction>
- confidence: high|medium|low
- status: active|retired
- <one-sentence rule>
- Why it exists: <rationale>
- Example: <when it applies>
```

## Notes

- Never silently retire or overwrite a historical rule. Mark it `retired` and
  keep the original text with a note explaining why.
- Add a rule only when it has future value (corrections, repeated mistakes,
  architectural decisions). Not every conversation produces a rule.
