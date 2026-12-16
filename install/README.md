# Install per agent

Only OpenCode loads DBUSVN as a plugin: tools, the five slash commands and
automatic compaction. Every other agent uses the same memory protocol as a rules
file plus the CLI, because their plugin formats are not OpenCode plugins.

## Pick your agent

| Agent | Rules file | Native plugin |
|---|---|---|
| [Claude Code](claude-code.md) | `CLAUDE.md` | none |
| [Codex](codex.md) (CLI, IDE extension, desktop) | `AGENTS.md` | none |
| [GitHub Copilot CLI](copilot-cli.md) | `AGENTS.md` / `.github/copilot-instructions.md` | none |
| [Gemini CLI](gemini-cli.md) | `GEMINI.md` | none |
| [Pi agent](pi.md) | `AGENTS.md` | none |
| [Devin CLI](devin-cli.md) | `AGENTS.md` | none |
| [OpenCode](opencode.md) | `AGENT.md` (automatic) | yes |
| [Grok Build](grok-build.md) | `AGENTS.md` | none |
| [Hermes Agent](hermes.md) | `AGENTS.md` or its prompt setting | none |
| [Qoder](qoder.md) | `.qoder/rules/dbusvn.md` | none |
| [OpenClaw](openclaw.md) | `~/.openclaw/skills/dbusvn/SKILL.md` | skill |
| [deepseek harness](deepseek-harness.md) | `AGENTS.md` | none |

Not listed? Copy `AGENT.md` to `AGENTS.md` in the project root; most harnesses
read that file.

## Common setup

1. Put the repository in the project as `DBUSVN/`:

   ```bash
   git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN
   ```

2. Copy `DBUSVN/AGENT.md` into the rules file your agent reads. Append it when
   the file already has content; do not replace your own rules.
3. Start a session and say: "Follow the DBUSVN memory protocol. Check memory
   before starting work and record decisions and fixed bugs afterwards."
4. Print the memory report at any time:

   ```bash
   node DBUSVN/scripts/dbusvn-commands.js memory
   node DBUSVN/scripts/dbusvn-commands.js cleanr
   node DBUSVN/scripts/dbusvn-commands.js cleanr yes
   node DBUSVN/scripts/dbusvn-commands.js clearmemory
   node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
   ```

## What only OpenCode gives you

- `/memory`, `/train`, `/cleanr`, `/clearmemory`, `/compact` in the palette
- the four plugin tools the agent can call on its own
- automatic compaction and protocol injection without editing a rules file

Outside OpenCode the agent edits `DBUSVN/memory/*.md` directly and runs the CLI
through its shell tool.

## Uninstall

| Agent | Remove |
|---|---|
| Claude Code | the copied section of `CLAUDE.md` |
| Codex, Copilot CLI, Gemini CLI, Pi, Devin, Grok, Hermes, deepseek harness, others | the copied rules file or section |
| OpenCode | `node DBUSVN/scripts/uninstall.js --yes` |
| Qoder | `.qoder/rules/dbusvn.md` |
| OpenClaw | `~/.openclaw/skills/dbusvn/` |

Then delete the `DBUSVN` folder. Records live in `DBUSVN/memory`; copy it first
to keep them.
