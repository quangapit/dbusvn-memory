# OpenCode

Quick install: `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-opencode` only prints that command.

OpenCode is the one host with a real DBUSVN plugin. The four tools, the five slash
commands, the protocol injection and the automatic compaction all come from it.

## Install

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode, then start a new session. The plugin creates
`~/.config/opencode/DBUSVN`, copies the commands into
`~/.config/opencode/commands`, and loads `AGENT.md` into every request. With
`#main` it re-checks the branch at startup and once a day.

A clone also works: keep it at `~/.config/opencode/DBUSVN`, then set

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./DBUSVN"],
  "instructions": ["~/.config/opencode/DBUSVN/AGENT.md"]
}
```

and `git pull` in the folder when you want a newer version.

## Use

| Command | What it does |
|---|---|
| `/memory` | Report card: records, usage, last update |
| `/train yes` / `/train confirm` / `/train save` | Learning mode and its report |
| `/cleanr` / `/cleanr yes` | Scan, then clean duplicates |
| `/clearmemory` / `/clearmemory yes` | Show, then permanently delete records |
| `/compact` | Write `SESSION_CHECKPOINT.md` |

## Uninstall

```powershell
node "$env:USERPROFILE\.config\opencode\DBUSVN\scripts\uninstall.js" --yes
```

Full details: [INSTALL.md](../INSTALL.md).
