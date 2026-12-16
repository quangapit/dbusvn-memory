# Install per agent

Only OpenCode loads DBUSVN as a plugin: tools, the five slash commands and
automatic compaction. Every other agent uses the same memory protocol as a rules
file plus the CLI, because their plugin formats are not OpenCode plugins.

## Pick your agent

| Agent / CLI | Quick install |
|---|---|
| [Claude Code](claude-code.md) | `npx -y github:quangapit/dbusvn-memory#main claude-code` |
| [Codex](codex.md) (CLI, IDE extension, desktop) | `npx -y github:quangapit/dbusvn-memory#main codex` |
| [GitHub Copilot CLI](copilot-cli.md) | `npx -y github:quangapit/dbusvn-memory#main copilot-cli` |
| [Gemini CLI](gemini-cli.md) | `npx -y github:quangapit/dbusvn-memory#main gemini-cli` |
| [Pi agent](pi.md) | `npx -y github:quangapit/dbusvn-memory#main pi` |
| [Devin CLI](devin-cli.md) | `npx -y github:quangapit/dbusvn-memory#main devin-cli` |
| [Grok Build](grok-build.md) | `npx -y github:quangapit/dbusvn-memory#main grok-build` |
| [Hermes Agent](hermes.md) | `npx -y github:quangapit/dbusvn-memory#main hermes` |
| [Qoder](qoder.md) | `npx -y github:quangapit/dbusvn-memory#main qoder` |
| [Antigravity CLI](antigravity.md) | `npx -y github:quangapit/dbusvn-memory#main antigravity` |
| [OpenClaw](openclaw.md) | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| [deepseek harness](deepseek-harness.md) | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |
| [OpenCode](opencode.md) | `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g` |

The one-command installer copies the protocol and CLI into `./DBUSVN`, appends
the protocol to the host's rules file, and never overwrites records. It is
[`scripts/install-agent.js`](../scripts/install-agent.js): plain Node.js, no
dependencies. `#main` follows the branch, so a later run also picks up newer
commits. OpenCode is the only host with a real plugin command and gets tools
plus slash commands; the others read the protocol and use the CLI.

Each host also has its own bin, with no argument:
`npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex` (name is `dbusvn-`
plus the id above). Inside a checkout, `node bin/<id>.js` does the same.

Not listed? Run the `codex` command and point the host at `AGENTS.md`.

## Common setup (manual)

If you prefer to copy files yourself:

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
