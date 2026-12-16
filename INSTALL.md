# Install DBUSVN Memory

DBUSVN is an [OpenCode](https://opencode.ai) plugin. OpenCode installs it in one
command; other agents can still use the memory protocol by copying its files.

> Send each command on its own line. Do not paste two commands at once.

## 1. OpenCode (one command)

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode and start a new session. The first start creates
`~/.config/opencode/DBUSVN`, installs the five slash commands and loads
`AGENT.md` into every session. `#main` keeps it current: OpenCode checks the
branch at startup and every 24 hours, installs a newer commit and reloads the
plugin.

### OpenCode from a clone

```powershell
git clone https://github.com/quangapit/dbusvn-memory.git "$env:USERPROFILE\.config\opencode\DBUSVN"
```

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./DBUSVN"],
  "instructions": ["~/.config/opencode/DBUSVN/AGENT.md"]
}
```

The plugin copies its commands into `~/.config/opencode/commands` on start. A
clone does not update itself; run `git pull` inside the folder.

## 2. Agents without plugin support

These agents cannot load an OpenCode plugin. The memory protocol still works as a
rules file plus the CLI. One command installs both:

| Agent | Quick install |
|---|---|
| Claude Code | `npx -y github:quangapit/dbusvn-memory#main claude-code` |
| Codex (CLI, IDE, desktop) | `npx -y github:quangapit/dbusvn-memory#main codex` |
| GitHub Copilot CLI | `npx -y github:quangapit/dbusvn-memory#main copilot-cli` |
| Gemini CLI | `npx -y github:quangapit/dbusvn-memory#main gemini-cli` |
| Pi agent | `npx -y github:quangapit/dbusvn-memory#main pi` |
| Devin CLI | `npx -y github:quangapit/dbusvn-memory#main devin-cli` |
| Grok Build | `npx -y github:quangapit/dbusvn-memory#main grok-build` |
| Hermes Agent | `npx -y github:quangapit/dbusvn-memory#main hermes` |
| Qoder | `npx -y github:quangapit/dbusvn-memory#main qoder` |
| Antigravity CLI | `npx -y github:quangapit/dbusvn-memory#main antigravity` |
| OpenClaw | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| deepseek harness | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |

The installer copies the protocol and CLI into `./DBUSVN`, writes the protocol
into the host's rules file (`CLAUDE.md`, `AGENTS.md`,
`.github/copilot-instructions.md`, `GEMINI.md`, `.qoder/rules/dbusvn.md`, or the
OpenClaw skill) and never overwrites records. Run it again to refresh the rules
file and `scripts/`.

Each host also has its own bin, with no argument:
`npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex`. The name is
`dbusvn-` plus the agent id in the table (`dbusvn-claude-code`,
`dbusvn-copilot-cli`, `dbusvn-deepseek-harness`, `dbusvn-opencode`, ...). Inside
a checkout, `node bin/<id>.js` does the same.

By hand:

1. Clone the repository as `DBUSVN/` in your project root.
2. Append `DBUSVN/AGENT.md` to the rules file for your agent.
3. The agent edits the Markdown records directly, or runs the CLI:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
```

There are no `/memory`, `/train` or `/compact` helpers outside OpenCode; the
same files are still written by following `AGENT.md`.

## Important

- Install only from **`quangapit/dbusvn-memory` on GitHub**. There is no npm
  package version to trust.
- No `.exe`, `.dll` or installer ships with this project. Every file is Markdown,
  JavaScript or JSON you can read.
- The plugin never sends memory anywhere. Everything stays in plain files on
  your disk.

## Uninstall

### OpenCode (one command)

```powershell
node "$env:USERPROFILE\.config\opencode\DBUSVN\scripts\uninstall.js" --yes
```

Without `--yes` it only prints what it would remove. With it, the script deletes
the `plugin` / `plugins` / `instructions` entries, the five copied commands, the
data folder and the cached package. The same command works for a clone install.

### Other agents

| Agent | Remove |
|---|---|
| **Claude Code / Codex / Copilot / Pi / Goose** | Delete the copied `DBUSVN` folder, its rules entry, and the copied `AGENTS.md` lines |
| **Cursor / Windsurf / Cline / Kiro** | Delete the copied rules block and the `DBUSVN` folder |

Memory records are inside `DBUSVN/memory` and disappear with the folder. To keep
them, copy that folder somewhere else first.

## Data location

Package installs keep records in `~/.config/opencode/DBUSVN`. The package cache
under `~/.cache/opencode/packages` is code only and is replaced on every update.
