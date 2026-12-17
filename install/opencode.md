# OpenCode

Quick install: `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-opencode` only prints that command.

OpenCode is the one host where DBUSVN runs as an in-process plugin. The tools, the slash commands, the protocol injection and the automatic
compaction all come from it.

## Install

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode, then start a new session. The plugin registers the slash
commands and the `dbusvn` skill itself, loads `AGENT.md` into every request, and
stores its data in `%APPDATA%\dbusvn` on Windows or `~/.config/dbusvn` elsewhere
(or `$XDG_CONFIG_HOME/dbusvn`). Nothing is copied into
`~/.config/opencode/commands`. With `#main` it re-checks the branch at startup
and once a day.

A clone also works: point `plugins` at the checkout and skip any `instructions`
entry. Run `git pull` there when you want a newer version.

## Use

| Command | What it does |
|---|---|
| `/memory` | Report card: records, usage, last update |
| `/search <query>` | Best matching records first |
| `/learn` | Review the session and store what matters |
| `/train yes` / `/train confirm` / `/train save` | Learning mode and its report |
| `/cleanr` | Archive duplicates, outdated and low-value records |
| `/cleanr scan` | Analysis only, changes nothing |
| `/clearmemory` / `/clearmemory yes` | Show, then permanently delete records |
| `/compact` | Write `SESSION_CHECKPOINT.md` |

## Uninstall

```powershell
node "$env:APPDATA\dbusvn\scripts\uninstall.js" --yes
```

On macOS or Linux:
`node "${XDG_CONFIG_HOME:-$HOME/.config}/dbusvn/scripts/uninstall.js" --yes`

Full details: [INSTALL.md](../INSTALL.md).
