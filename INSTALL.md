# Install DBUSVN Memory

DBUSVN is an OpenCode plugin, and OpenCode installs it with one command. Agents
without plugin support can still use the memory protocol; they copy a rules file
and call the CLI for reports.

> One command per line. Pasting two at once tends to go wrong.

## 1. OpenCode

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode, then start a new session. The plugin registers the five slash
commands and the `dbusvn` skill itself and adds `AGENT.md` to every session, so
nothing lands in `~/.config/opencode/commands`. Its data lives in its own folder:
`%APPDATA%\dbusvn` on Windows, `~/.config/dbusvn` elsewhere (or
`$XDG_CONFIG_HOME/dbusvn`). With `#main` at the end, OpenCode re-checks the branch
at startup and once a day, and picks up newer commits by itself.

### From a clone

Point `plugins` at the checkout. No `instructions` entry is needed because the
plugin injects the protocol. A clone doesn't update itself, so `git pull` in the
folder when you want a newer version.

## 2. Agents without plugin support

Most of them have their own plugin systems, and DBUSVN ships a manifest for each
one. Nine install straight from this repo:

| Agent | Install |
|---|---|
| Claude Code | `/plugin marketplace add quangapit/dbusvn-memory`, then `/plugin install dbusvn@dbusvn` |
| Codex (CLI, IDE, desktop) | `codex plugin marketplace add quangapit/dbusvn-memory`, then `codex plugin add dbusvn@dbusvn` |
| GitHub Copilot CLI | `copilot plugin marketplace add quangapit/dbusvn-memory`, then `copilot plugin install dbusvn@dbusvn` |
| Gemini CLI | `gemini extensions install github.com/quangapit/dbusvn-memory` |
| Pi agent | `pi install git:github.com/quangapit/dbusvn-memory` |
| Devin CLI | `devin plugins install quangapit/dbusvn-memory` |
| Hermes Agent | `hermes plugins install quangapit/dbusvn-memory --enable` |
| Antigravity CLI | `agy plugin install https://github.com/quangapit/dbusvn-memory` |
| Qoder | `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN`, then `qodercli plugins install ./DBUSVN` |

The plugin carries the protocol as a skill. Records still belong to the project,
so the agent creates them on first use:

```bash
npx -y github:quangapit/dbusvn-memory#main <host-id> --data-only
```

Host ids: `claude-code`, `codex`, `copilot-cli`, `gemini-cli`, `pi`,
`devin-cli`, `hermes`, `qoder`, `antigravity`, `grok-build`, `openclaw`,
`deepseek-harness`. It copies scripts and blank records into `./DBUSVN` and leaves
every rules file alone.

Grok Build has no listing yet, and OpenClaw needs a ClawHub publish. Those two, and
any host that reads `AGENTS.md`, use the installer instead:

| Agent | Install |
|---|---|
| Grok Build | `npx -y github:quangapit/dbusvn-memory#main grok-build` |
| OpenClaw | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| deepseek harness | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |

The installer copies the protocol and scripts into `./DBUSVN` and appends the
protocol to the file that host reads, `CLAUDE.md` or `.qoder/rules/dbusvn.md`
among others. Records already on disk are left as they are, which makes a second
run an update rather than a reset.

Every host also has a bin, so the id can be left out:
`npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex` is the codex row
above. The name is `dbusvn-` plus the id, and a checkout can use
`node bin/<id>.js` instead.

Prefer to copy files yourself:

1. Clone the repository as `DBUSVN/` in your project root.
2. Append `DBUSVN/AGENT.md` to the rules file your agent reads.
3. Let the agent edit the Markdown records, or run the CLI:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
```

Outside OpenCode there is no `/memory`, `/train` or `/compact`. The agent follows
`AGENT.md` and writes the same files, and the CLI gives you the report when you
want one.

## Important

- Install from **`quangapit/dbusvn-memory` on GitHub**. There is no npm package
  under a similar name that you should trust.
- The project is Markdown, JavaScript and JSON you can read. No `.exe`, no
  `.dll`, and no installer; records stay on your disk and are never sent
  anywhere.

## Uninstall

### OpenCode

```powershell
node "$env:APPDATA\dbusvn\scripts\uninstall.js" --yes
```

On macOS or Linux use
`node "${XDG_CONFIG_HOME:-$HOME/.config}/dbusvn/scripts/uninstall.js" --yes`.
Without `--yes` it only prints what it would remove. With it, the script takes the
`plugin` / `plugins` / `instructions` entries, the data folder, the cached package
and any old files left in the OpenCode config folder.

### Other agents

| Agent | Remove |
|---|---|
| **Claude Code / Codex / Copilot / Pi / Goose** | Delete the copied `DBUSVN` folder, its rules entry, and the copied `AGENTS.md` lines |
| **Cursor / Windsurf / Cline / Kiro** | Delete the copied rules block and the `DBUSVN` folder |

Memory records are inside `DBUSVN/memory` and go with the folder. Copy that folder
somewhere else first if you want to keep them.

## Data location

OpenCode keeps records and scripts outside its config folder, in
`%APPDATA%\dbusvn` on Windows and `~/.config/dbusvn` elsewhere (or
`$XDG_CONFIG_HOME/dbusvn`). If the current project has a `DBUSVN/` folder, the
plugin uses that one instead. The package cache holds code only and gets replaced
on every update.
