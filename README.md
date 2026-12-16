# DBUSVN Memory

Persistent memory for [OpenCode](https://opencode.ai). The agent keeps rules,
decisions, preferences and solved bugs in plain Markdown, reads them before a
task and writes down what it learned afterwards, so the same mistake is not
debugged twice.

No database, no network calls, no credentials: everything is files on your disk.

## Install

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode and start a new session. The first start creates
`~/.config/opencode/DBUSVN`, installs the slash commands and loads `AGENT.md`
into every request.

`#main` keeps it current: OpenCode checks the branch at startup and every 24
hours, installs a newer commit and reloads the plugin. A tag or bare package
name stays pinned.

Other agents (Claude Code, Codex, Copilot CLI, Pi, Goose, Cursor, ...) cannot
load an OpenCode plugin but can still use the protocol: see
[INSTALL.md](INSTALL.md).

## Commands

| Command | What it does |
|---|---|
| `/memory` | Record count, usage percentage, per-category stats, last update |
| `/train yes` | Start learning mode: keep durable knowledge, count the rest as skipped |
| `/train confirm` | Stop learning mode and print the report |
| `/train save` | Store everything not in memory yet, then stop and print the report |
| `/train` | Show whether learning mode is on and the current counters |
| `/cleanr` | Scan for duplicates, outdated or low-value records (report only) |
| `/cleanr yes` | Merge, remove and archive what the scan found |
| `/clearmemory` | Show what would be deleted (report only) |
| `/clearmemory yes` | Delete every record for good and reset usage to 0% |
| `/compact` | Compress the session into `SESSION_CHECKPOINT.md` |

The agent also gets four tools (`memory`, `train`, `cleanr`, `clearmemory`) and
is told by `AGENT.md` to check them before starting work and to record decisions,
corrections and fixed bugs afterwards.

## Learning mode

`/train yes` classifies every message before the reply. Durable facts,
preferences, corrections, decisions, workflows and solved errors are stored;
greetings, small talk, duplicates, transient values, scratch output and secrets
are dropped and only counted.

`/train confirm` stops the mode and prints a report card: records kept, records
rejected, learning efficiency, and the net line. `/train save` stores the rest
first, so nothing from the session is lost. Counters live in
`MEMORY_STATE.json`, so the mode survives across messages.

## Fix playbook

`memory/FIX_PLAYBOOK.md` keeps one entry per bug that was already fixed: the
literal error text as the symptom, the root cause in one line, the ordered fix
and a command that proves it. Repeated operations get `HOW-###` entries. The
agent searches this file before debugging and appends an entry after every fix.

## Automatic compaction

OpenCode compacts a session near the model's context limit. The plugin asks for
the same compaction earlier: when a step's prompt passes `DBUSVN_AUTO_COMPACT`
percent of the model's context window (default `80`), the session is compacted
once, then not again for ten minutes. Set it to `0` and restart to leave
compaction entirely to OpenCode.

```powershell
setx DBUSVN_AUTO_COMPACT 70
```

## Verify

1. `~/.config/opencode/DBUSVN/memory/INDEX.md` exists.
2. `~/.config/opencode/commands/` holds `memory.md`, `train.md`, `cleanr.md`,
   `clearmemory.md` and `compact.md`.
3. `/memory` prints the report card.

A fresh install starts with the seeded `FIX-###` / `HOW-###` entries. Run
`/clearmemory yes` to start empty; they are deleted for good.

## Where the memory lives

A package install runs from a cache folder that updates replace, so records are
kept in `~/.config/opencode/DBUSVN`:

```
DBUSVN/
├── plugin.js                     tools, auto-compaction, setup
├── AGENT.md                      memory protocol, injected into every request
├── commands/                     slash command prompts
├── scripts/
│   ├── dbusvn-commands.js        /memory, /train, /cleanr, /clearmemory
│   └── memory-management/memory.js   add/update/search/delete/merge/archive/review
├── memory/                       rules, decisions, tasks, profile, fix playbook
├── knowledge/                    reusable technical knowledge and workflows
└── learning/                     learning protocol, feedback and improvement logs
```

On first start the plugin copies the templates once, then refreshes `AGENT.md`,
`scripts/` and the commands when the package version changes. Records are never
touched by an update. A git clone into `~/.config/opencode/DBUSVN` with
`"plugins": ["./DBUSVN"]` works too and shares the same data folder.

### Standalone CLI

The same logic runs without OpenCode:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
```

For a package install, `DBUSVN` means `~/.config/opencode/DBUSVN`.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `opencode plugin` prints `Expected one of: exports["./tui"], exports["./server"], package.json main` | package has no server entry | use the current repo; `package.json` ships `main` and `exports` |
| Entry written but `/memory` never appears | OpenCode recorded the legacy `plugin` key | move the string into `plugins` and restart |
| Slash commands missing from the palette | plugin has not run yet | restart OpenCode; commands are copied on setup |
| `ENOENT` writing `MEMORY_STATE.json` | data folder is read-only | make `~/.config/opencode/DBUSVN` writable |
| `NpmInstallFailedError ... GET https://registry.npmjs.org/DBUSVN` | legacy bare-name entry | use `"./DBUSVN"` or the `dbusvn@git+...#main` entry |

## Uninstall

```powershell
# 1. remove the "dbusvn@git+...#main" entry (or "./DBUSVN") from plugins
# 2. delete the data and the copied commands
Remove-Item "$env:USERPROFILE\.config\opencode\DBUSVN" -Recurse -Force
Remove-Item "$env:USERPROFILE\.config\opencode\commands\memory.md",
            "$env:USERPROFILE\.config\opencode\commands\train.md",
            "$env:USERPROFILE\.config\opencode\commands\cleanr.md",
            "$env:USERPROFILE\.config\opencode\commands\clearmemory.md",
            "$env:USERPROFILE\.config\opencode\commands\compact.md" -Force
```

Records live inside `DBUSVN/memory`; copy that folder first if you want to keep
them. The [uninstall table](INSTALL.md#uninstall) covers the other agents.

## Requirements

- OpenCode **1.19.x**
- Node.js 18 or newer (the one bundled with OpenCode is fine)
- No runtime dependencies

Tested against OpenCode 1.19.6 on Windows. Reports render as terminal text; tool
results are returned without ANSI escape codes.
