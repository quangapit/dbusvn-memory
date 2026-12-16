# DBUSVN Memory

DBUSVN gives a coding agent a memory that survives between sessions. Rules,
decisions, preferences, bugs that got fixed: the agent reads them before it
starts work and adds to them when it's done, so the same problem doesn't get
debugged twice.

Records are Markdown files on disk. Nothing runs on a port, nothing is uploaded,
and the agent can read the whole history with `cat` if it wants to.

It works with OpenCode, Claude Code, Codex, GitHub Copilot CLI, Gemini CLI, Pi,
Devin, Grok Build, Hermes, Qoder, Antigravity, OpenClaw and the deepseek harness.
Most of them install DBUSVN as a native plugin. The rest use the small installer
in this repo. OpenCode is the only host that also gets the slash commands and
the built-in tools.

## Install

| Agent / CLI | Install |
|---|---|
| OpenCode | `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g` |
| Claude Code | `/plugin marketplace add quangapit/dbusvn-memory` then `/plugin install dbusvn@dbusvn` |
| Codex (CLI, IDE extension, desktop) | `codex plugin marketplace add quangapit/dbusvn-memory` then `codex plugin add dbusvn@dbusvn` |
| GitHub Copilot CLI | `copilot plugin marketplace add quangapit/dbusvn-memory` then `copilot plugin install dbusvn@dbusvn` |
| Gemini CLI | `gemini extensions install github.com/quangapit/dbusvn-memory` |
| Pi agent | `pi install git:github.com/quangapit/dbusvn-memory` |
| Devin CLI | `devin plugins install quangapit/dbusvn-memory` |
| Hermes Agent | `hermes plugins install quangapit/dbusvn-memory --enable` |
| Antigravity CLI | `agy plugin install https://github.com/quangapit/dbusvn-memory` |
| Qoder | `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN` then `qodercli plugins install ./DBUSVN` |
| Grok Build | `npx -y github:quangapit/dbusvn-memory#main grok-build` |
| OpenClaw | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| deepseek harness | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |
| Anything else | `npx -y github:quangapit/dbusvn-memory#main codex` (then edit `AGENTS.md`) |

OpenCode sets itself up and is covered below. The other nine hosts install a
native plugin. It carries the protocol as a skill, so the host knows how memory
works without an extra rules file. Records belong to the project, and the agent
creates them on first use:

```bash
npx -y github:quangapit/dbusvn-memory#main <host-id> --data-only
```

The host id is the same one the installer takes: `claude-code`, `codex`,
`copilot-cli`, `gemini-cli`, `pi`, `devin-cli`, `hermes`, `qoder`,
`antigravity`. The command copies scripts and blank records into `./DBUSVN` and
leaves every rules file alone.

Grok Build, OpenClaw and the deepseek harness have no native install command
yet. For those, the installer does the whole job: it copies the data folder and
writes the protocol where the host reads it, a rules file or the OpenClaw skill.
Records already on disk stay as they are, so running it again is an update.

### OpenCode

OpenCode is the one host that sets itself up. Restart it after installing the
plugin and open a new session. The plugin registers the five slash commands and
the `dbusvn` skill itself, so nothing is copied into `~/.config/opencode/commands`.
It adds `AGENT.md` to every request and keeps its data in a separate folder, the
same idea as `~/.config/ponytail`:

- Windows: `%APPDATA%\dbusvn`
- macOS and Linux: `~/.config/dbusvn` (or `$XDG_CONFIG_HOME/dbusvn`)

The folder is created on first start with empty templates. If a project has its
own `DBUSVN/` folder, that one is used instead.

The `#main` at the end is what keeps it fresh. OpenCode checks that branch at
startup and then once a day, and reloads after a newer commit lands. Pin a tag
instead if you want it to change only when you say so.

Older builds record the entry under `plugin` rather than `plugins`. If `/memory`
doesn't appear after a restart, move the string across.

A clone works too: point `plugins` at the checkout, skip any `instructions`
entry because the plugin injects the protocol, and run `git pull` there when you
want a newer version.

### Native plugin hosts

The plugin skill tells the agent to run the data-only command when a project has
no `DBUSVN/` folder yet. You can also run it yourself before the first session.
It is safe to repeat: existing records are left alone.

### Bins and manual install

If typing the host id gets old, each host has its own bin:

```bash
npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex
```

Take `dbusvn-` and add the id. From a checkout, `node bin/<id>.js` does the same.

The installer is one file, [`scripts/install-agent.js`](scripts/install-agent.js),
with no dependencies. When npm isn't an option, do it by hand:

```bash
git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN
cat DBUSVN/AGENT.md >> CLAUDE.md
```

On Windows that second line is `Get-Content DBUSVN/AGENT.md | Add-Content
CLAUDE.md`. Append rather than replace; a rules file that already has content can
carry the protocol as one more section.

Outside OpenCode you lose the slash commands, the tools and the auto-compaction.
The agent still follows the protocol, edits `DBUSVN/memory/*.md` directly, and
can run the CLI if it has shell access.

Each host has a page with its exact paths and removal steps under
[install/](install/README.md).

## Commands in OpenCode

These exist only in OpenCode. Other hosts ask for the same work in plain words,
or use the standalone CLI.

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

Four of these also exist as tools, which lets the agent check its own memory
without being asked.

### Learning mode

`/train yes` puts every message through a filter before the model replies. Things
that will still matter next week get written down: preferences, corrections,
decisions, workflows, errors that were solved. Greetings, small talk, duplicates,
one-off values and anything secret get dropped, and counted so the report has
something to say at the end.

`/train confirm` stops the mode and prints the same card style as `/memory`.
`/train save` stores whatever is still missing first, then stops. Counters live
in `MEMORY_STATE.json`, which is why the mode carries across messages.

### Fix playbook

`memory/FIX_PLAYBOOK.md` holds the bugs that were already solved. Symptom is the
error text exactly as it appeared, then one line of cause, the fix in order, and a
command that proves it. Repeated operations get a `HOW-###` entry instead. The
agent searches the file before debugging and appends an entry after a fix. That
habit is the part that pays off over months.

### Automatic compaction

OpenCode compacts on its own when the context gets close to the limit. The plugin
steps in earlier. Once a step's prompt crosses `DBUSVN_AUTO_COMPACT` percent of
the window, 80 by default, it compacts once and then waits ten minutes before
looking again.

```powershell
setx DBUSVN_AUTO_COMPACT 70
```

Set it to `0` if you'd rather OpenCode handled all of it.

## Verify

For a native plugin or the installer, `DBUSVN/memory/INDEX.md` should exist in
the project after the data-only command runs. Ask the agent to check DBUSVN
memory before starting work and it should read that folder.

In OpenCode, also look for `memory/INDEX.md` in `%APPDATA%\dbusvn` on Windows or
`~/.config/dbusvn` elsewhere. Type `/memory`: a card with counts means everything
loaded.

A fresh install starts with empty templates, so the first `/memory` report shows
zero records. The agent fills them as it works. `/clearmemory yes` empties the
store permanently, with no backup.

## Where things live

Native plugins and the installer keep records in the project:

```
DBUSVN/
├── AGENT.md                      memory protocol
├── scripts/
│   ├── dbusvn-commands.js        /memory, /train, /cleanr, /clearmemory
│   ├── uninstall.js              one-command removal for OpenCode
│   └── memory-management/memory.js   add/update/search/delete/merge/archive/review
├── memory/                       rules, decisions, tasks, profile, fix playbook
├── knowledge/                    reusable technical knowledge and workflows
└── learning/                     learning protocol, feedback and improvement logs
```

An OpenCode package install runs from a cache folder that updates replace, so its
records live outside OpenCode in `%APPDATA%\dbusvn` on Windows and
`~/.config/dbusvn` elsewhere. If the project has a `DBUSVN/` folder, the plugin
uses that one instead.

Templates are copied once. After that an update refreshes `AGENT.md` and
`scripts/`, and leaves the records alone.

The repo itself also carries the native plugin manifests (`.claude-plugin/`,
`.codex-plugin/`, `.github/plugin/`, `.qoder-plugin/`, `gemini-extension.json`,
`plugin.yaml` and the rest) and `skills/dbusvn/SKILL.md`, which is generated from
`AGENT.md` by `scripts/build-skill.js`.

### Standalone CLI

The same logic runs without OpenCode:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr yes
node DBUSVN/scripts/dbusvn-commands.js clearmemory
node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
```

For an OpenCode package install, `DBUSVN` above is
`%APPDATA%\dbusvn` on Windows or `~/.config/dbusvn` elsewhere.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `opencode plugin` prints `Expected one of: exports["./tui"], exports["./server"], package.json main` | package has no server entry | use the current repo; `package.json` ships `main` and `exports` |
| Entry written but `/memory` never appears | OpenCode recorded the legacy `plugin` key | move the string into `plugins` and restart |
| Slash commands missing from the palette | plugin has not loaded | restart OpenCode; commands are registered during setup |
| `ENOENT` writing `MEMORY_STATE.json` | data folder is read-only | make `%APPDATA%\dbusvn` or `~/.config/dbusvn` writable |
| `NpmInstallFailedError ... GET https://registry.npmjs.org/DBUSVN` | legacy bare-name entry | use the `dbusvn@git+...#main` entry |
| Native plugin installed but the agent never mentions memory | skill not loaded, or the project has no `DBUSVN/` folder | restart the host, run the data-only command, then ask it to check DBUSVN memory |
| Installer wrote `AGENTS.md` in the wrong folder | it appends to the current directory | run it from the project root; use `--data-only` when the host already has the plugin |

## Uninstall

### OpenCode

```powershell
node "$env:APPDATA\dbusvn\scripts\uninstall.js" --yes
```

On macOS or Linux use `node "${XDG_CONFIG_HOME:-$HOME/.config}/dbusvn/scripts/uninstall.js" --yes`.
Without `--yes` it prints what it would remove and stops there. With it, the
script takes the `plugin` / `plugins` / `instructions` entries, the data folder,
the cached package and any old files left in the OpenCode config folder.

### Other hosts

Remove the plugin with the host's own command, or delete the section you appended
from the rules file, then the `DBUSVN/` folder. That covers `CLAUDE.md`,
`AGENTS.md`, `GEMINI.md`, `.qoder/rules/dbusvn.md` and the OpenClaw skill folder
among others.

Records live in `DBUSVN/memory` and go with the folder. Copy it somewhere else
first if you want to keep them.

## Requirements

OpenCode 1.19.x for the plugin. The installer and the CLI need Node.js 18 or
newer and nothing else. There are no runtime dependencies.

Tested on OpenCode 1.19.6 under Windows. Reports are terminal text, and tool
results come back without ANSI codes.
