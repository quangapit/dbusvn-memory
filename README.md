# DBUSVN Memory

Persistent memory and self-learning for [OpenCode](https://opencode.ai): the
agent remembers rules, decisions, preferences and solved bugs across sessions,
and stops debugging the same error twice.

Everything is plain Markdown on your disk. No database, no network calls, no
credentials.

**Quick install:** [one command for OpenCode, plus other agents](INSTALL.md).

## What you get

| Command | What it does |
|---|---|
| `/memory` | Show record count, usage percentage and per-category stats |
| `/train yes` | Start learning mode: store only durable knowledge, count the rest as skipped |
| `/train confirm` | Stop learning mode and print an English report: what was learned, what was rejected as junk |
| `/train save` | Store every learned item that is not in memory yet, then stop and print the same report |
| `/train` | Show whether training is running and the current counters |
| `/cleanr` | Scan memory for duplicates, outdated or low-value records (report only) |
| `/cleanr yes` | Merge, remove and archive what the scan found |
| `/clearmemory` | Show what would be cleared (report only) |
| `/clearmemory yes` | Permanently delete every record (no backup, no archive) and reset usage to 0% |
| `/compact` | Compress the session into `SESSION_CHECKPOINT.md` for a cheap fresh start |

The agent also gets four tools (`memory`, `train`, `clearmemory`, `cleanr`) so it
can check its own memory before starting work.

### Automatic compaction

OpenCode already compacts a session near the model's context limit. The plugin
asks for that same compaction earlier: when a step's prompt passes
`DBUSVN_AUTO_COMPACT` percent of the model's context window (default `80`), the
session is compacted once, then not again for ten minutes. Set the variable to
`0` and restart OpenCode to leave compaction entirely to OpenCode.

```powershell
setx DBUSVN_AUTO_COMPACT 70
```

### Learning mode

`/train yes` switches the agent into learning mode. From then on every message is
classified before the reply: durable facts, preferences, corrections, decisions,
workflows and solved errors are stored; greetings, small talk, duplicates,
transient values, scratch output and secrets are dropped and only counted.

`/train confirm` ends the session and prints the report. `/train save` does the
same but first stores every learned item that is not in memory yet (duplicates are
skipped), so nothing from the session is lost. `/train confirm` saves nothing extra.
The report looks like this:

```text
╭────────────────────────────────────────────────────────────────╮
│  DBUSVN – TRAINING REPORT                               DONE   │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  ┌───────────────────────────┐  ┌───────────────────────────┐  │
│  │ 4                         │  │ 25.00%                    │  │
│  │ Total Evaluated           │  │ Learning Efficiency       │  │
│  └───────────────────────────┘  └───────────────────────────┘  │
│                                                                │
├────────────────────────────────────────────────────────────────┤
│  Category                               Records  Status        │
├────────────────────────────────────────────────────────────────┤
│  Successfully Learned                         1   Kept         │
│  Rejected as Junk                             3   Junk         │
├────────────────────────────────────────────────────────────────┤
│  Net: 1 kept / 4 evaluated                                     │
╰────────────────────────────────────────────────────────────────╯
```

The counters live in `MEMORY_STATE.json`, so the mode survives across messages.

### The fix playbook

`memory/FIX_PLAYBOOK.md` records every bug already fixed as a `FIX-###` entry:
the literal error text, the root cause in one line, the ordered fix, and the
command that proves it. Repeated operations get `HOW-###` entries. `AGENT.md`
makes the agent search this file before debugging and append an entry after
every fix, so a known error is re-fixed in seconds instead of being re-investigated.

## Requirements

- OpenCode **1.19.x** (plugin API: `export default { id, setup(ctx) }` plus
  `ctx.tool.transform`)
- Node.js 18 or newer (the one bundled with OpenCode is fine)
- No npm install: the plugin has no runtime dependencies

## Install

One command, then OpenCode keeps it up to date.

### 1. Install the plugin

```bash
opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g
```

Or add the entry to `~/.config/opencode/opencode.jsonc` yourself:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main"]
}
```

`#main` is what makes updates automatic: OpenCode checks the branch at startup
and every 24 hours, installs a newer commit and reloads the plugin. A bare
package name or a tag stays pinned until you update it yourself.

The CLI records the entry under the legacy `plugin` key. If `/memory` does not
appear after a restart, move that string into `plugins`.

On first start the plugin creates `~/.config/opencode/DBUSVN` from the bundled
templates, copies the slash commands into `~/.config/opencode/commands`, and
adds `AGENT.md` to each request when your config does not already load it. A
git clone into `~/.config/opencode/DBUSVN` with `"plugins": ["./DBUSVN"]` still
works and uses the same data folder.

### 2. Restart OpenCode

Close and reopen the app, then start a new session.

## Verify the install

1. `~/.config/opencode/DBUSVN/memory/INDEX.md` exists after the first start.
2. `~/.config/opencode/commands/` holds `memory.md`, `train.md`, `cleanr.md`,
   `clearmemory.md` and `compact.md`.
3. `/memory` prints a report. A fresh install starts with the seeded
   `FIX-###` / `HOW-###` entries from `memory/FIX_PLAYBOOK.md`. Run
   `/clearmemory yes` if you want to start empty (they are deleted for good).

## Usage

- Run `/memory` at the start of a session to see what is already stored.
- Let the agent work normally; it appends to `memory/` when a task produces a
  lasting lesson.
- Run `/cleanr` once in a while. It only reports until you confirm with
  `/cleanr yes`.
- `/clearmemory yes` deletes everything for good: no backup, no archive, no copy.

## Where the memory lives

```
DBUSVN/
├── plugin.js                     OpenCode plugin entry: tools, auto-compact, setup
├── package.json                  "." export -> plugin.js
├── AGENT.md                      memory protocol, loaded into every session
├── commands/                     slash command prompts (installed on first start)
├── scripts/
│   ├── dbusvn-commands.js        /memory, /cleanr, /clearmemory logic
│   ├── self-check.js             package-install smoke test
│   └── memory-management/memory.js   add/update/search/delete/merge/archive/review
├── memory/
│   ├── FIX_PLAYBOOK.md           symptom -> shortest fix, plus repeated operations
│   ├── LEARNED_RULES.md          permanent rules
│   ├── DECISION_LOG.md           decisions with rationale
│   ├── TASK_HISTORY.md           completed tasks
│   ├── PROJECT_CONTEXT.md        current project facts
│   ├── USER_PROFILE.md           who the user is, how they work
│   ├── USER_PREFERENCES.md       stated preferences
│   ├── ARCHIVE.md                records archived by /cleanr
│   └── INDEX.md                  file map
├── knowledge/                    reusable technical knowledge, workflows
└── learning/                     learning protocol, feedback and improvement logs
```

`MEMORY_STATE.json` is created at runtime and is git-ignored.

A package install runs from a cache folder that updates replace. On first start
the plugin copies `memory/`, `knowledge/` and `learning/` into
`~/.config/opencode/DBUSVN` once, and refreshes `AGENT.md`, `scripts/` and the
slash commands whenever the package version changes, so your records survive
every update.

### Standalone CLI

The same logic runs without OpenCode, from the config folder or from inside
`DBUSVN/`:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
```

For a package install, `DBUSVN` here means `~/.config/opencode/DBUSVN`.

## Troubleshooting

| Symptom in `~/.local/share/opencode/log/opencode.log` | Cause | Fix |
|---|---|---|
| `NpmInstallFailedError ... GET https://registry.npmjs.org/DBUSVN` | legacy bare-name plugin entry | use `"./DBUSVN"` (local clone) or the `dbusvn@git+...#main` package entry |
| `Plugin must export a default definition with an id and an effect or setup function` | plugin file not resolved, or wrong OpenCode version | check `package.json` `exports` points at `plugin.js`; use OpenCode 1.19.x |
| Slash commands missing from the palette | plugin has not run yet | restart OpenCode; the plugin copies them into `~/.config/opencode/commands` on setup |
| `ENOENT` when writing `MEMORY_STATE.json` | data folder is read-only | make `~/.config/opencode/DBUSVN` writable |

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

## Status

Tested against OpenCode 1.19.6 on Windows. Reports render as plain terminal
text; tool results are returned without ANSI escape codes.
