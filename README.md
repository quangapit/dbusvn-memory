# DBUSVN Memory

Persistent memory and self-learning for [OpenCode](https://opencode.ai): the
agent remembers rules, decisions, preferences and solved bugs across sessions,
and stops debugging the same error twice.

Everything is plain Markdown on your disk. No database, no network calls, no
credentials.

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

### 1. Clone into your OpenCode config directory

Windows (PowerShell):

```powershell
git clone https://github.com/quangapit/dbusvn-memory-.git "$env:USERPROFILE\.config\opencode\DBUSVN"
```

macOS / Linux:

```bash
git clone https://github.com/quangapit/dbusvn-memory-.git ~/.config/opencode/DBUSVN
```

The folder must be named `DBUSVN` unless you also change the config path in
step 2.

### 2. Register the plugin and its instructions

Edit `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./DBUSVN"],
  "instructions": ["~/.config/opencode/DBUSVN/AGENT.md"]
}
```

- `plugins` entries that are local paths **must start with `./`, `../` or be
  absolute**. A bare name such as `"DBUSVN"` is treated as an npm package and
  fails with a 404.
- If you already have `plugins` or `instructions` arrays, add the entries
  instead of replacing them.

### 3. Install the slash commands

The `/memory`, `/cleanr` and `/clearmemory` entries in the command palette come
from OpenCode's `commands/` folder, not from the plugin.

Windows:

```powershell
New-Item -ItemType Directory "$env:USERPROFILE\.config\opencode\commands" -Force
Copy-Item "$env:USERPROFILE\.config\opencode\DBUSVN\commands\*.md" "$env:USERPROFILE\.config\opencode\commands\"
```

macOS / Linux:

```bash
mkdir -p ~/.config/opencode/commands
cp ~/.config/opencode/DBUSVN/commands/*.md ~/.config/opencode/commands/
```

### 4. Restart OpenCode

```bash
opencode service restart
```

Or type `/reload` inside a running session.

## Verify the install

1. `opencode debug config` lists `memory`, `cleanr` and `clearmemory` under
   `"command"`.
2. The log contains a `loading plugin` line for `DBUSVN` and no
   `failed to load plugin` after it:

   ```powershell
   Get-Content "$env:USERPROFILE\.local\share\opencode\log\opencode.log" |
     Select-String "DBUSVN" | Select-Object -Last 5
   ```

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
├── plugin.js                     OpenCode plugin entry (tools)
├── package.json                  "." export -> plugin.js
├── AGENT.md                      memory protocol, loaded into every session
├── commands/                     slash command prompts (copy to ~/.config/opencode/commands)
├── scripts/
│   ├── dbusvn-commands.js        /memory, /cleanr, /clearmemory logic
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

### Standalone CLI

The same logic runs without OpenCode, from the config folder or from inside
`DBUSVN/`:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
```

## Troubleshooting

| Symptom in `~/.local/share/opencode/log/opencode.log` | Cause | Fix |
|---|---|---|
| `NpmInstallFailedError ... GET https://registry.npmjs.org/DBUSVN` | plugin entry has no path prefix | use `"./DBUSVN"` in `plugins` |
| `Plugin must export a default definition with an id and an effect or setup function` | plugin file not resolved, or wrong OpenCode version | check `package.json` `exports` points at `plugin.js`; use OpenCode 1.19.x |
| Slash commands missing from the palette | `commands/*.md` not copied | repeat install step 3 |
| `ENOENT` when writing `MEMORY_STATE.json` | plugin folder is read-only | move the clone somewhere writable |

## Uninstall

```powershell
# 1. remove "./DBUSVN" from plugins and the AGENT.md path from instructions
# 2. delete the files
Remove-Item "$env:USERPROFILE\.config\opencode\DBUSVN" -Recurse -Force
Remove-Item "$env:USERPROFILE\.config\opencode\commands\memory.md",
            "$env:USERPROFILE\.config\opencode\commands\cleanr.md",
            "$env:USERPROFILE\.config\opencode\commands\clearmemory.md" -Force
```

## Status

Tested against OpenCode 1.19.6 on Windows. Reports render as plain terminal
text; tool results are returned without ANSI escape codes.
