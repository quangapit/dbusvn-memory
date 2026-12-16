# Install per agent

OpenCode is the one host that runs DBUSVN as a real plugin, so it gets the tools
and the slash commands. Everywhere else the protocol travels as a rules file, and
the CLI is how you ask for a report.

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

The installer copies the protocol and the scripts into `./DBUSVN`, then appends
the protocol to whichever rules file the host reads. Records already on disk are
not touched, so running it again is an update. `#main` follows the branch, which
means a later run also picks up newer commits.

Each host has its own bin too, for when the id is annoying to type:
`npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex`. Inside a checkout,
`node bin/<id>.js` does the same thing.

Not listed? Run the `codex` command and point the host at `AGENTS.md`.

## By hand

1. Put the repository in the project as `DBUSVN/`:

   ```bash
   git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN
   ```

2. Append `DBUSVN/AGENT.md` to the rules file your agent reads. If that file
   already has content, the protocol becomes one more section of it.
3. Start a session and say: "Follow the DBUSVN memory protocol. Check memory
   before starting work and record decisions and fixed bugs afterwards."
4. Print the report whenever you want:

   ```bash
   node DBUSVN/scripts/dbusvn-commands.js memory
   node DBUSVN/scripts/dbusvn-commands.js cleanr
   node DBUSVN/scripts/dbusvn-commands.js cleanr yes
   node DBUSVN/scripts/dbusvn-commands.js clearmemory
   node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
   ```

## What OpenCode adds

The plugin is where the palette commands, the four tools and the automatic
compaction come from. Outside OpenCode the agent edits `DBUSVN/memory/*.md`
directly by following the protocol, and runs the CLI when a report is needed.

## Uninstall

| Agent | Remove |
|---|---|
| Claude Code | the copied section of `CLAUDE.md` |
| Codex, Copilot CLI, Gemini CLI, Pi, Devin, Grok, Hermes, deepseek harness, others | the copied rules file or section |
| OpenCode | `node DBUSVN/scripts/uninstall.js --yes` |
| Qoder | `.qoder/rules/dbusvn.md` |
| OpenClaw | `~/.openclaw/skills/dbusvn/` |

Then delete the `DBUSVN` folder. Records live in `DBUSVN/memory`, so copy it
first if you want to keep them.
