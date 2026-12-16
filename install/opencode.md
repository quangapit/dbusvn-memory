# OpenCode

OpenCode is the only host with a real DBUSVN plugin: four tools, five slash
commands, protocol injection and automatic compaction.

## Install

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode and start a new session. The plugin creates
`~/.config/opencode/DBUSVN`, copies the commands into
`~/.config/opencode/commands` and loads `AGENT.md` into every request. `#main`
keeps it current: OpenCode re-checks the branch at startup and every 24 hours.

A clone with `"plugins": ["./DBUSVN"]` and `"instructions":
["~/.config/opencode/DBUSVN/AGENT.md"]` also works and shares the same data
folder.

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
