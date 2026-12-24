# Install per agent

OpenCode runs DBUSVN as a real plugin, so it gets the tools and the slash
commands. Most other hosts have their own plugin system and a manifest in this
repo. The rest read a rules file, which this repo also ships.

| Agent / CLI | Install |
|---|---|
| [Claude Code](claude-code.md) | `/plugin marketplace add quangapit/dbusvn-memory`, then `/plugin install dbusvn@dbusvn` |
| [Codex](codex.md) (CLI, IDE extension, desktop) | `codex plugin marketplace add quangapit/dbusvn-memory`, then `codex plugin add dbusvn@dbusvn` |
| [GitHub Copilot CLI](copilot-cli.md) | `copilot plugin marketplace add quangapit/dbusvn-memory`, then `copilot plugin install dbusvn@dbusvn` |
| [Gemini CLI](gemini-cli.md) | `gemini extensions install https://github.com/quangapit/dbusvn-memory` |
| [Pi agent](pi.md) | `pi install git:github.com/quangapit/dbusvn-memory` |
| [Devin CLI](devin-cli.md) | `devin plugins install quangapit/dbusvn-memory` |
| [Hermes Agent](hermes.md) | `hermes plugins install quangapit/dbusvn-memory --enable` |
| [Qoder](qoder.md) | `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN`, then `qodercli plugins install ./DBUSVN` |
| [Antigravity CLI](antigravity.md) | `agy plugin install https://github.com/quangapit/dbusvn-memory` |
| [Grok Build](grok-build.md) | `grok plugin install quangapit/dbusvn-memory --trust`, then enable `dbusvn` in `/plugins` |
| [Kimi Code](kimi.md) | `/plugins install https://github.com/quangapit/dbusvn-memory`, then `/reload` |
| [OpenClaw](openclaw.md) | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| [deepseek harness](deepseek-harness.md) | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |
| [OpenCode](opencode.md) | `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g` |
| [Cursor, Windsurf, Cline, Kiro, Goose, Aider, Zed, CodeWhale](rules-only.md) | copy the matching rules file from this repo |

A native plugin carries the protocol as a skill. Records belong to the project,
so the agent creates them once with:

```bash
npx -y github:quangapit/dbusvn-memory#main <host-id> --data-only
```

The id is the one in the URL of each page, for example `codex` or `qoder`. That
copies scripts and blank records into `./DBUSVN` and touches no rules file.

For OpenClaw and the deepseek harness, the installer does everything: it copies
the protocol and the scripts into `./DBUSVN` and writes the protocol wherever the
host reads it. Records already on disk are not touched, so running it again is an
update. `#main` follows the branch, which means a later run also picks up newer
commits.

Each host has its own bin too, for when the id is annoying to type:
`npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex`. Inside a checkout,
`node scripts/bin/<id>.js` does the same thing.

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

The sixteen commands ship as `commands/*.md`, and again as one skill per command
named `dbusvn-<command>` (`dbusvn-memory`, `dbusvn-search`, `dbusvn-scan`,
`dbusvn-redact`, `dbusvn-pack`, `dbusvn-sync`, `dbusvn-review`, `dbusvn-distill`,
`dbusvn-backup`, `dbusvn-integrity`, and the rest), so every plugin host lists
them: as `/dbusvn:memory` where commands are read, or `/dbusvn-memory` where
skills become commands. OpenCode adds the six tools (`search`, `memory`, `cleanr`,
`train`, `clearmemory`, `restorememory`), auto-recall, the protocol injection on
every request and the automatic compaction. Elsewhere the agent follows the
protocol or skill, edits `DBUSVN/memory/*.md` and runs the CLI; both CLI and
slash-command operations (`scan`, `redact`, `pack`, `sync`, `review`, `distill`,
`backup`, `integrity`) work the same on every host because they live in
`DBUSVN/scripts/`.

Every listed host can be installed by id: plugin hosts use their own plugin
system, and the installer copies rules and data for Cursor, Windsurf, Cline, Kiro,
Goose, Aider, Zed, CodeWhale, OpenClaw, Kimi and the deepseek harness.

## Uninstall

| Agent | Remove |
|---|---|
| OpenCode | `node "$env:APPDATA\dbusvn\scripts\uninstall.js" --yes` (use `~/.config/dbusvn` on macOS or Linux) |
| Claude Code, Codex, Copilot CLI, Gemini CLI, Pi, Devin, Hermes, Antigravity, Qoder, Grok Build, Kimi Code | remove the plugin with the host's own command |
| Cursor, Windsurf, Cline, Kiro, Goose, Aider, Zed, CodeWhale | the rules file you copied |
| deepseek harness | the DBUSVN section of `AGENTS.md` |
| OpenClaw | `~/.openclaw/skills/dbusvn/` and the DBUSVN section of `AGENTS.md` |

Then delete the `DBUSVN` folder. Records live in `DBUSVN/memory`, so copy it
first if you want to keep them.
