# Install DBUSVN Memory

DBUSVN gives a coding agent a memory of Markdown files that survives between
sessions. The repo ships a native plugin for twelve hosts and a small installer
for the rest; every host id works with the installer, and every host has its own
host bin.

> One command per line. Pasting two at once tends to go wrong.

## 1. OpenCode

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode, then start a new session. The plugin registers the slash
commands and the `dbusvn` skill itself and adds `AGENT.md` to every session, so
nothing lands in `~/.config/opencode/commands`. Its data lives in its own folder:
`%APPDATA%\dbusvn` on Windows, `~/.config/dbusvn` elsewhere (or
`$XDG_CONFIG_HOME/dbusvn`). With `#main` at the end, OpenCode re-checks the branch
at startup and once a day, and picks up newer commits by itself.

### From a clone

Point `plugins` at the checkout. No `instructions` entry is needed because the
plugin injects the protocol. A clone does not update itself, so `git pull` in the
folder when you want a newer version.

## 2. Native plugin hosts

Eleven more hosts install DBUSVN with their own plugin system. The plugin
carries the protocol as `skills/dbusvn/SKILL.md`, so the host applies it without a
rules file.

| Agent | Install |
|---|---|
| Claude Code | `/plugin marketplace add quangapit/dbusvn-memory`, then `/plugin install dbusvn@dbusvn` |
| Codex (CLI, IDE, desktop) | `codex plugin marketplace add quangapit/dbusvn-memory`, then `codex plugin add dbusvn@dbusvn` |
| GitHub Copilot CLI | `copilot plugin marketplace add quangapit/dbusvn-memory`, then `copilot plugin install dbusvn@dbusvn` |
| Gemini CLI | `gemini extensions install https://github.com/quangapit/dbusvn-memory` |
| Pi agent | `pi install git:github.com/quangapit/dbusvn-memory` |
| Devin CLI | `devin plugins install quangapit/dbusvn-memory` |
| Hermes Agent | `hermes plugins install quangapit/dbusvn-memory --enable` |
| Antigravity CLI | `agy plugin install https://github.com/quangapit/dbusvn-memory` |
| Qoder | `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN`, then `qodercli plugins install ./DBUSVN` |
| Grok Build | `grok plugin install quangapit/dbusvn-memory --trust`, then enable `dbusvn` in `/plugins` |
| Kimi Code | `/plugins install https://github.com/quangapit/dbusvn-memory`, then `/reload` |

Records belong to the project. If the project has no `DBUSVN/` folder yet, create
it once with the plugin's data-only command:

```bash
npx -y github:quangapit/dbusvn-memory#main <host-id> --data-only
```

The ids are `claude-code`, `codex`, `copilot-cli`, `gemini-cli`, `pi`,
`devin-cli`, `hermes`, `qoder`, `antigravity` and `grok-build`. The command
copies the scripts and blank records into `./DBUSVN` and leaves every rules file
alone. Running it again refreshes the scripts and keeps the records.

## 3. Rules-file hosts

Some agents have no plugin system DBUSVN can use. The repo ships a rules file for
each, generated from `AGENT.md`:

| Agent | Copy |
|---|---|
| Cursor | `.cursor/rules/dbusvn.mdc` |
| Windsurf | `.windsurf/rules/dbusvn.md` |
| Cline | `.clinerules/dbusvn.md` |
| Kiro | `.kiro/steering/dbusvn.md` (project or `~/.kiro/steering/`) |
| Goose | `.agents/rules/dbusvn.md` (to `~/.agents/rules/`) |
| Qoder | `.qoder/rules/dbusvn.md` |
| Aider, Zed, CodeWhale | `AGENTS.md` |
| Copilot Chat (editors) | the installer writes `.github/copilot-instructions.md` |

Cursor and Kiro files carry the frontmatter their host needs to apply them
automatically. See [install/rules-only.md](install/rules-only.md) for the exact
paths and removal steps.

## 4. Installer-only hosts

OpenClaw and the deepseek harness have no native plugin command yet. The
installer does the whole job for them: it copies the data folder and writes the
protocol where the host reads it.

| Agent | Install |
|---|---|
| OpenClaw | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| deepseek harness | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |

The installer appends the protocol to the host's rules file, or writes the skill
file OpenClaw reads. Records already on disk are left as they are, which makes a
second run an update rather than a reset.

Every host also has a bin, so the id can be left out:
`npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex`. The name is
`dbusvn-` plus the id, and a checkout can use `node scripts/bin/<id>.js` instead.

## By hand

1. Clone the repository as `DBUSVN/` in your project root.
2. Append `DBUSVN/AGENT.md` to the rules file your agent reads.
3. Let the agent edit the Markdown records, or run the CLI:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js search "database connection"
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr scan
```

The sixteen commands live in `commands/` at the repo root, so Claude Code, Codex,
Copilot CLI, Gemini CLI and Antigravity read them straight from the plugin. The
same commands also ship one skill each as `dbusvn-<command>` (`dbusvn-memory`,
`dbusvn-search`, `dbusvn-scan`, `dbusvn-pack`, `dbusvn-sync`, `dbusvn-redact`,
`dbusvn-review`, `dbusvn-distill`, `dbusvn-backup`, `dbusvn-integrity`,
`dbusvn-learn`, `dbusvn-train`, `dbusvn-cleanr`, `dbusvn-clearmemory`,
`dbusvn-restore`, `dbusvn-compact`), which every plugin host lists as a command.
On the other hosts the agent follows `AGENT.md` and writes the same files, and the
CLI gives you the report when you want one.

## Important

- Install from **`quangapit/dbusvn-memory` on GitHub**. There is no npm package
  under a similar name that you should trust.
- The project is Markdown, JavaScript and JSON you can read. No `.exe`, no
  `.dll`, and no separate installer service; records stay on your disk and are
  never sent anywhere.

PATH must have Node. Node 22.5+ adds the optional SQLite index and analytics
through the built-in `node:sqlite` module; older Node versions keep working on
plain Markdown with in-memory search. `DBUSVN_NO_SQLITE=1` forces that fallback.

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

### Other hosts

Remove the plugin with the host's own command, or delete the section you appended
from its rules file, then delete the `DBUSVN/` folder.

Memory records are inside `DBUSVN/memory` and go with the folder. Copy that folder
somewhere else first if you want to keep them.

## Data location

OpenCode keeps records and scripts outside its config folder, in
`%APPDATA%\dbusvn` on Windows and `~/.config/dbusvn` elsewhere (or
`$XDG_CONFIG_HOME/dbusvn`). If the current project has a `DBUSVN/` folder, the
plugin uses that one instead. The package cache holds code only and gets replaced
on every update.

All other hosts keep records in the project's `DBUSVN/` folder.