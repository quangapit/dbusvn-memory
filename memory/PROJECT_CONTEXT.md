# Project Context

Current facts about this project: structure, conventions, configuration, and
active instruction files. Keep this updated when significant changes occur.

## Header

- date: YYYY-MM-DD
- source: system-initialization
- confidence: high
- category: fact
- status: active

## Project

- Name: DBUSVN memory plugin for OpenCode
- Root: the plugin directory (this folder)
- Memory root: this folder
- Platform: any (Node.js, no native dependencies)

## Key files

| File | Purpose |
|------|---------|
| `plugin.js` | OpenCode V2 plugin entry; registers `memory`, `clearmemory`, `cleanr` |
| `package.json` | Maps the `"."` export to `plugin.js`; `type: module` |
| `scripts/dbusvn-commands.js` | All command logic and report rendering |
| `scripts/memory-management/memory.js` | ADD/UPDATE/SEARCH/DELETE/MERGE/ARCHIVE/REVIEW tool |
| `memory/` | Persistent AI memory (records, rules, decisions, fix playbook) |
| `knowledge/` | Reusable technical knowledge and workflows |
| `learning/` | Learning protocol, feedback and improvement logs |
| `AGENT.md` | Memory & self-learning instructions loaded into every session |
| `commands/` | Slash command prompts to copy into OpenCode's `commands/` folder |
| `MEMORY_STATE.json` | Usage state, created at runtime (do not commit) |

## Instruction convention

`AGENT.md` must be listed in the `instructions` array of `opencode.jsonc` so the
model reads the memory protocol at session start.

## Conventions

- Reports render as plain terminal text with ANSI colors; tool results strip the
  escape codes before reaching the model.
- `memory`, `clearmemory` and `cleanr` are tools; `/memory`, `/clearmemory` and
  `/cleanr` are slash commands that call them.
- Destructive commands require the literal word `yes`.

## Secrets

Never store credentials, passwords, API keys or tokens in this folder.
