# Fix Playbook

Fast lookup for problems already solved in this project. Search this file by
the error text before debugging anything from scratch:

```powershell
Select-String -Path DBUSVN/memory/FIX_PLAYBOOK.md -Pattern "<error text or keyword>" -Context 0,8
```

Two prefixes:

- `FIX-###` — a bug or error, with the shortest known fix.
- `HOW-###` — a repeated operation that is not a bug (where to edit, which command).

Rules for writing entries:

- `symptom`: the literal error text or the user-visible problem, so grep matches.
- `cause`: one line, root cause only.
- `fix`: ordered, copy-pasteable steps. Shortest path that worked.
- `verify`: the command that proves the fix.
- Keep an entry under 15 lines. An entry seen twice becomes a rule in
  `LEARNED_RULES.md`; one that stops being true becomes `status: archived`.

## Entry template

### FIX-###: <symptom in one line>
- date: YYYY-MM-DD
- category: technical
- symptom: <error text / what the user saw>
- cause: <one line>
- fix: <ordered steps>
- files: <paths touched>
- verify: <command or log line that proves it>
- confidence: high
- verified-on: YYYY-MM-DD

## Entries

None recorded yet.
