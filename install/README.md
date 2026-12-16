# Install per agent

Only OpenCode loads DBUSVN as a plugin: tools, the five slash commands and
automatic compaction. Every other agent uses the same memory protocol as a rules
file plus the CLI, because their plugin formats are not OpenCode plugins.

## Pick your agent

Setup once: `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN`

| Agent / CLI | Install command |
|---|---|
| [Claude Code](claude-code.md) | `cat DBUSVN/AGENT.md >> CLAUDE.md` |
| [Codex](codex.md) (CLI, IDE extension, desktop) | `cat DBUSVN/AGENT.md >> AGENTS.md` |
| [GitHub Copilot CLI](copilot-cli.md) | `cat DBUSVN/AGENT.md >> .github/copilot-instructions.md` |
| [Gemini CLI](gemini-cli.md) | `cat DBUSVN/AGENT.md >> GEMINI.md` |
| [Pi agent](pi.md) | `cat DBUSVN/AGENT.md >> AGENTS.md` |
| [Devin CLI](devin-cli.md) | `cat DBUSVN/AGENT.md >> AGENTS.md` |
| [Grok Build](grok-build.md) | `cat DBUSVN/AGENT.md >> AGENTS.md` |
| [Hermes Agent](hermes.md) | paste `DBUSVN/AGENT.md` into its prompt/rules setting |
| [Qoder](qoder.md) | `mkdir -p .qoder/rules && cp DBUSVN/AGENT.md .qoder/rules/dbusvn.md` |
| [Antigravity CLI](antigravity.md) | `cat DBUSVN/AGENT.md >> AGENTS.md` |
| [OpenClaw](openclaw.md) | build `~/.openclaw/skills/dbusvn/SKILL.md`, see the page |
| [deepseek harness](deepseek-harness.md) | `cat DBUSVN/AGENT.md >> AGENTS.md` |
| [OpenCode](opencode.md) | `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g` |

The table is honest about the mechanism: OpenCode has a real plugin command and
gets tools plus slash commands; the other hosts read the protocol as a rules
file, then the agent edits the Markdown records or runs the CLI. Their own plugin
marketplaces install their own plugin format, which DBUSVN does not ship.

On Windows, replace `cat A >> B` with
`Get-Content A | Add-Content B`.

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
