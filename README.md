# DBUSVN Memory

Persistent memory and self-learning for coding agents. The agent keeps rules,
decisions, preferences and solved bugs in plain Markdown, reads them before a
task and writes down what it learned afterwards, so the same mistake is not
debugged twice.

Everything is files on your disk: no database, no network calls, no credentials.

- **OpenCode** gets the full plugin: four tools, five slash commands, protocol
  injection and automatic compaction.
- **Every other agent** reads the same protocol as a rules file and drives the
  records with a small CLI.

---

## Install

### OpenCode (plugin)

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Restart OpenCode and start a new session. The first start creates
`~/.config/opencode/DBUSVN`, copies the slash commands into
`~/.config/opencode/commands` and loads `AGENT.md` into every request.

`#main` keeps it current: OpenCode checks the branch at startup and every 24
hours, installs a newer commit and reloads the plugin. A tag or a bare package
name stays pinned until you update it yourself.

The CLI records the entry under the legacy `plugin` key. If `/memory` does not
appear after a restart, move that string into `plugins`.

A clone works too: put the repository at `~/.config/opencode/DBUSVN`, then

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./DBUSVN"],
  "instructions": ["~/.config/opencode/DBUSVN/AGENT.md"]
}
```

A clone does not update itself; run `git pull` inside the folder.

### Other agents (one command)

Other hosts cannot load an OpenCode plugin, so they get the protocol as a rules
file and the CLI. One command per agent does the copy:

| Agent / CLI | Quick install |
|---|---|
| Claude Code | `npx -y github:quangapit/dbusvn-memory#main claude-code` |
| Codex (CLI, IDE extension, desktop) | `npx -y github:quangapit/dbusvn-memory#main codex` |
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
| Anything else | `npx -y github:quangapit/dbusvn-memory#main codex` (then edit `AGENTS.md`) |

It copies the protocol and CLI into `./DBUSVN`, writes the protocol into the
host's rules file (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`,
`GEMINI.md`, `.qoder/rules/dbusvn.md`, or the OpenClaw skill), and never
overwrites records. Run it again to refresh `AGENTS.md` and `scripts/`;
`#main` follows the branch, so a later run also picks up newer commits.

Every host also has its own bin, which needs no argument:

```bash
npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex
```

The bin name is `dbusvn-` plus the id in the table above
(`dbusvn-claude-code`, `dbusvn-copilot-cli`, `dbusvn-deepseek-harness`, ...,
`dbusvn-opencode`). Inside a checkout, `node bin/<id>.js` does the same.

The installer is [`scripts/install-agent.js`](scripts/install-agent.js) in this
repository: plain Node.js, no dependencies, no compiled binary. Offline or
without npm? Do the same steps by hand:

```bash
git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN
cat DBUSVN/AGENT.md >> CLAUDE.md                          # your rules file
```

On Windows, replace `cat A >> B` with `Get-Content A | Add-Content B`. Append,
never replace; if the rules file already exists, the protocol becomes one more
section of it.

What you lose outside OpenCode: the slash commands, the four tools and automatic
compaction. The agent still follows the protocol, edits `DBUSVN/memory/*.md`
directly and can run the CLI through its shell tool.

Per-host pages with the exact paths and uninstall steps: [install/](install/README.md).

---

## Commands (OpenCode)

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
| `/compact` | Write `SESSION_CHECKPOINT.md` for a cheap fresh start |

The plugin also exposes four tools (`memory`, `train`, `cleanr`, `clearmemory`)
so the agent can check its own memory without being asked.

### Learning mode

`/train yes` classifies every message before the reply. Durable facts,
preferences, corrections, decisions, workflows and solved errors are stored;
greetings, small talk, duplicates, transient values, scratch output and secrets
are dropped and only counted.

`/train confirm` stops the mode and prints a report card: records kept, records
rejected, learning efficiency and the net line. `/train save` stores the rest
first, so nothing from the session is lost. Counters live in
`MEMORY_STATE.json`, so the mode survives across messages.

### Fix playbook

`memory/FIX_PLAYBOOK.md` keeps one entry per bug that was already fixed: the
literal error text as the symptom, the root cause in one line, the ordered fix
and a command that proves it. Repeated operations get `HOW-###` entries. The
agent searches this file before debugging and appends an entry after every fix.

### Automatic compaction

OpenCode compacts a session near the model's context limit. The plugin asks for
the same compaction earlier: when a step's prompt passes `DBUSVN_AUTO_COMPACT`
percent of the model's context window (default `80`), the session is compacted
once, then not again for ten minutes. Set it to `0` and restart to leave
compaction entirely to OpenCode.

```powershell
setx DBUSVN_AUTO_COMPACT 70
```

---

## Verify

1. `~/.config/opencode/DBUSVN/memory/INDEX.md` exists.
2. `~/.config/opencode/commands/` holds `memory.md`, `train.md`, `cleanr.md`,
   `clearmemory.md` and `compact.md`.
3. `/memory` prints the report card.

A fresh install starts with the seeded `FIX-###` / `HOW-###` entries. Run
`/clearmemory yes` to start empty; they are deleted for good.

---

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
│   ├── uninstall.js              one-command removal
│   └── memory-management/memory.js   add/update/search/delete/merge/archive/review
├── memory/                       rules, decisions, tasks, profile, fix playbook
├── knowledge/                    reusable technical knowledge and workflows
└── learning/                     learning protocol, feedback and improvement logs
```

On first start the plugin copies the templates once, then refreshes `AGENT.md`,
`scripts/` and the commands when the package version changes. Records are never
touched by an update.

### Standalone CLI

The same logic runs without OpenCode:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
node DBUSVN/scripts/dbusvn-commands.js clearmemory
node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
```

For a package install, `DBUSVN` means `~/.config/opencode/DBUSVN`.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `opencode plugin` prints `Expected one of: exports["./tui"], exports["./server"], package.json main` | package has no server entry | use the current repo; `package.json` ships `main` and `exports` |
| Entry written but `/memory` never appears | OpenCode recorded the legacy `plugin` key | move the string into `plugins` and restart |
| Slash commands missing from the palette | plugin has not run yet | restart OpenCode; commands are copied on setup |
| `ENOENT` writing `MEMORY_STATE.json` | data folder is read-only | make `~/.config/opencode/DBUSVN` writable |
| `NpmInstallFailedError ... GET https://registry.npmjs.org/DBUSVN` | legacy bare-name entry | use `"./DBUSVN"` or the `dbusvn@git+...#main` entry |

## Uninstall

### OpenCode

```powershell
node "$env:USERPROFILE\.config\opencode\DBUSVN\scripts\uninstall.js" --yes
```

Without `--yes` it prints what it would remove. With it, the script deletes the
`plugin` / `plugins` / `instructions` entries, the five command files, the data
folder and the cached package. The same command works for a clone install.

### Other agents

Delete the copied section from the rules file you edited (`CLAUDE.md`,
`AGENTS.md`, `GEMINI.md`, `.qoder/rules/dbusvn.md`, the OpenClaw skill folder)
and then the `DBUSVN/` folder.

Records are inside `DBUSVN/memory` and disappear with the folder. Copy that
folder somewhere else first if you want to keep them.

---

## Requirements

- OpenCode **1.19.x** for the plugin; other hosts need only Node.js 18+
- Node.js 18 or newer (the one bundled with OpenCode is fine)
- No runtime dependencies

Tested against OpenCode 1.19.6 on Windows. Reports render as terminal text; tool
results are returned without ANSI escape codes.
