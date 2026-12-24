# DBUSVN Memory

[![Release](https://img.shields.io/github/v/release/quangapit/dbusvn-memory?style=flat-square&color=brightgreen)](https://github.com/quangapit/dbusvn-memory/releases)
[![License](https://img.shields.io/github/license/quangapit/dbusvn-memory?style=flat-square)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.5%20index-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Markdown](https://img.shields.io/badge/storage-Markdown-000000?style=flat-square&logo=markdown&logoColor=white)](#where-things-live)
[![SQLite](https://img.shields.io/badge/index-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)](#hybrid-memory-and-maintenance)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square)](package.json)
[![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey?style=flat-square)](#install)
[![Agents](https://img.shields.io/badge/agents-22%2B-blueviolet?style=flat-square)](#install)
[![Tests](https://img.shields.io/badge/tests-check--manifests%20%7C%20self--check%20%7C%20growth--check-brightgreen?style=flat-square)](https://github.com/quangapit/dbusvn-memory/tree/main/scripts)


DBUSVN gives a coding agent a memory that outlives the session. Decisions, rules,
preferences, finished tasks and solved bugs live in Markdown files on disk. The
agent reads them before starting work and adds to them when it is done, so the same
problem does not get debugged twice.

Nothing listens on a port, nothing leaves the machine, and the whole history stays
readable with `cat`.

It works with OpenCode, Claude Code, Codex, GitHub Copilot CLI, Gemini CLI, Pi,
Devin, Grok Build, Hermes, Qoder, Antigravity, Kimi Code, OpenClaw, Cursor,
Windsurf, Cline, Kiro, Goose, Aider, Zed, CodeWhale and the deepseek harness. Most
install a native plugin or extension. The rest read a rules file, and the repo
ships that file too.

## Install

| Agent / CLI | Install |
|---|---|
| OpenCode | `opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g` |
| Claude Code | `/plugin marketplace add quangapit/dbusvn-memory` then `/plugin install dbusvn@dbusvn` |
| Codex (CLI, IDE extension, desktop) | `codex plugin marketplace add quangapit/dbusvn-memory` then `codex plugin add dbusvn@dbusvn` |
| GitHub Copilot CLI | `copilot plugin marketplace add quangapit/dbusvn-memory` then `copilot plugin install dbusvn@dbusvn` |
| Gemini CLI | `gemini extensions install https://github.com/quangapit/dbusvn-memory` |
| Pi agent | `pi install git:github.com/quangapit/dbusvn-memory` |
| Devin CLI | `devin plugins install quangapit/dbusvn-memory` |
| Hermes Agent | `hermes plugins install quangapit/dbusvn-memory --enable` |
| Antigravity CLI | `agy plugin install https://github.com/quangapit/dbusvn-memory` |
| Qoder | `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN` then `qodercli plugins install ./DBUSVN` |
| Grok Build | `grok plugin install quangapit/dbusvn-memory --trust` then enable `dbusvn` in `/plugins` |
| Kimi Code | `/plugins install https://github.com/quangapit/dbusvn-memory` then `/reload` |
| OpenClaw | `npx -y github:quangapit/dbusvn-memory#main openclaw` |
| deepseek harness | `npx -y github:quangapit/dbusvn-memory#main deepseek-harness` |
| Cursor, Windsurf, Cline, Kiro, Goose, Aider, Zed, CodeWhale | copy the matching rules file: `.cursor/rules/dbusvn.mdc`, `.windsurf/rules/dbusvn.md`, `.clinerules/dbusvn.md`, `.kiro/steering/dbusvn.md`, `.agents/rules/dbusvn.md`, or `AGENTS.md` |
| Anything else | `npx -y github:quangapit/dbusvn-memory#main codex` then point the agent at `AGENTS.md` |

OpenCode is covered in its own section below. The other plugin hosts carry the
protocol as a skill, so the host knows how memory works without a rules file.
Records belong to the project, and the agent creates them on first use:

```bash
npx -y github:quangapit/dbusvn-memory#main <host-id> --data-only
```

The host id is the same one the installer takes: `claude-code`, `codex`,
`copilot-cli`, `gemini-cli`, `pi`, `devin-cli`, `grok-build`, `hermes`, `qoder`,
`antigravity`, `deepseek-harness`, `kimi`, `aider`, `zed`, `codewhale`, `cursor`,
`windsurf`, `cline`, `kiro`, `goose`, `openclaw` and `opencode`. Any id works with
`--data-only`, so every host can create `./DBUSVN` with the same command, and no
rules file is touched.

Kimi Code installs the plugin and reads `AGENT.md` as its system prompt, so it
needs no data-only run of its own.

OpenClaw and the deepseek harness have no native plugin command yet. For them the
installer does the whole job: it copies the data folder and writes the protocol
where the host reads it, a rules file or the OpenClaw skill. Records already on
disk stay as they are, so running it again is an update.

Cursor, Windsurf, Cline, Kiro, Goose, Aider, Zed and CodeWhale read a rules file
instead of a plugin. The repo ships one for each: `.cursor/rules/dbusvn.mdc`,
`.windsurf/rules/dbusvn.md`, `.clinerules/dbusvn.md`, `.kiro/steering/dbusvn.md`,
`.agents/rules/dbusvn.md`, and `AGENTS.md` for the rest. Run the installer with
the host id (`cursor`, `windsurf`, `cline`, `kiro`, `goose`, `aider`, `zed`,
`codewhale`) to copy the right file and create `./DBUSVN`, or copy it by hand.
[install/rules-only.md](install/rules-only.md) has the paths.

### OpenCode

OpenCode is the one host that sets itself up. Restart it after installing the
plugin and open a new session. The plugin registers the slash commands and
the `dbusvn` skill itself, so nothing is copied into
`~/.config/opencode/commands`. It adds `AGENT.md` to every request and keeps its
data in its own folder, the same idea as `~/.config/ponytail`:

- Windows: `%APPDATA%\dbusvn`
- macOS and Linux: `~/.config/dbusvn` (or `$XDG_CONFIG_HOME/dbusvn`)

The folder is created on first start with empty templates. If the project has its
own `DBUSVN/` folder, that one is used instead.

The `#main` at the end is what keeps it fresh. OpenCode checks that branch at
startup and then once a day, and reloads after a newer commit lands. Pin a tag
instead if you want it to change only when you say so.

Older builds record the entry under `plugin` rather than `plugins`. If `/memory`
does not appear after a restart, move the string across.

A clone works too: point `plugins` at the checkout, skip any `instructions` entry
because the plugin injects the protocol, and run `git pull` there when you want a
newer version.

### Native plugin hosts

The plugin skill tells the agent to run the data-only command when a project has
no `DBUSVN/` folder yet. You can also run it yourself before the first session. It
is safe to repeat, because existing records are left alone.

### Bins and manual install

If typing the host id gets old, each host has its own bin. Every host id above
has one, including the rules-file hosts (`dbusvn-cursor`, `dbusvn-kiro`,
`dbusvn-aider`, ...):

```bash
npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex
```

Take `dbusvn-` and add the id. From a checkout, `node scripts/bin/<id>.js` does the same.

The installer is one file, [`scripts/install-agent.js`](scripts/install-agent.js),
with no dependencies. When npm is not an option, do it by hand:

```bash
git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN
cat DBUSVN/AGENT.md >> CLAUDE.md
```

On Windows that second line is `Get-Content DBUSVN/AGENT.md | Add-Content
CLAUDE.md`. Append rather than replace; a rules file that already has content can
carry the protocol as one more section.

Outside OpenCode you lose the slash commands, the tools and the auto-compaction.
The agent still follows the protocol, edits `DBUSVN/memory/*.md` directly, and can
run the CLI when it has shell access.

Each host has a page with its exact paths and removal steps under
[install/](install/README.md).

## Commands

The commands ship twice. As `commands/*.md` at the plugin root, every host
that reads plugin commands picks them up: OpenCode, Claude Code, Codex, GitHub
Copilot CLI, Gemini CLI and Antigravity. Call them as `/memory`, or namespaced as
`/dbusvn:memory`, depending on the host.

As skills named `dbusvn-<command>` (for example `dbusvn-memory`,
`dbusvn-search`, `dbusvn-scan`, `dbusvn-pack`, `dbusvn-sync`), the same set
reaches Kimi Code, Devin, Grok Build, Pi, Hermes, Qoder and OpenClaw, which list
one command per skill. The `dbusvn` skill itself is the protocol, not a report.

Rules-file hosts (Cursor, Windsurf, Cline, Kiro, Goose, Aider, Zed, CodeWhale) have
no commands; ask in words or run the CLI.

A claude.ai chat turns these files into skills but has no filesystem, so there the
command can only tell you to run DBUSVN where the repo is installed. Use Claude
Code, or any host above, for the real report.

| Command | What it does |
|---|---|
| `/memory` | Record count, usage percentage, per-category stats, last update |
| `/search <query>` | Best matching records first, with score and a short snippet |
| `/learn` | Review this session and store what is worth keeping |
| `/train yes` | Start learning mode: keep durable knowledge, count the rest as skipped |
| `/train confirm` | Stop learning mode and print the report |
| `/train save` | Store everything not in memory yet, then stop and print the report |
| `/train` | Show whether learning mode is on and the current counters |
| `/cleanr` | Archive duplicate, outdated and low-value records, then report |
| `/cleanr scan` | Same analysis, report only, changes nothing |
| `/clearmemory` | Show what would be deleted (report only) |
| `/clearmemory yes` | Delete every record, keep one backup, reset usage to 0% |
| `/restore` | Show what the backup holds (report only) |
| `/restore yes` | Put the backup back, replacing current records |
| `/scan [--json] [--strict]` | Scan memory for tokens, keys, secrets and local absolute paths |
| `/redact <file> <title>` | Mask sensitive matches in one record as `[REDACTED: <kind>]` |
| `/pack [file.json] [--project <name>] [--redact]` | Pack the whole store into Downloads for sharing or a new machine |
| `/sync [file.json] [--prefer local\|incoming]` | One-command update from the newest shared pack in Downloads |
| `/review` | Report duplicates, conflicts, review flags and low-confidence records |
| `/distill [yes]` | Preview or merge near-duplicate records into one entry |
| `/backup [label\|list\|verify <id>\|restore <id> yes]` | Create, list, verify or roll back dated backups |
| `/integrity` | Check metadata, secrets, symlinks, duplicates and index drift |
| `/compact` | Write `SESSION_CHECKPOINT.md` for a cheap fresh start |

Six of these also exist as tools, which lets the agent check its own memory
without being asked.

### What `/memory` shows

```
╭────────────────────────────────────────────────────────────────╮
│  DBUSVN – AI MEMORY                                   ACTIVE   │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  ┌───────────────────────────┐  ┌───────────────────────────┐  │
│  │ 24                        │  │ 24%                       │  │
│  │ Total Records             │  │ Memory Progress           │  │
│  └───────────────────────────┘  └───────────────────────────┘  │
│                                                                │
├────────────────────────────────────────────────────────────────┤
│  Category                               Records  Status        │
├────────────────────────────────────────────────────────────────┤
│  Knowledge                                   12   Active       │
│  Rules                                        6   Active       │
│  Preferences                                  1   Active       │
│  Experience                                   0   Active       │
│  Work History                                 5   Stored       │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  Last Updated: 16/12/2026 – 21:34:38 (UTC+7)                   │
╰────────────────────────────────────────────────────────────────╯
```

`Total Records` counts every `###` entry in `memory/`, `knowledge/` and
`learning/` that is not archived or a format template. The categories follow each
entry's `category:` field: Knowledge is technical, practice, workflow and fact;
Rules is rule and decision; Preferences is preference and profile; Experience is
feedback and improvement; Work History is task-history. 100 active records show
100% memory progress.

### Learning mode

`/train yes` puts every message through a filter before the model replies. Things
that will still matter next week get written down: preferences, corrections,
decisions, workflows, errors that were solved. Greetings, small talk, duplicates,
one-off values and anything secret get dropped, and counted so the report has
something to say at the end.

`/train confirm` stops the mode and prints the same card style as `/memory`.
`/train save` stores whatever is still missing first, then stops. Counters live in
`MEMORY_STATE.json`, which is why the mode carries across messages.

### Fix playbook

`memory/FIX_PLAYBOOK.md` holds the bugs that were already solved. The symptom is
the error text exactly as it appeared, followed by one line of cause, the fix in
order, and a command that proves it. Repeated operations get a `HOW-###` entry
instead. The agent searches the file before debugging and appends an entry after a
fix. That habit is the part that pays off over months.

### Automatic compaction

OpenCode compacts on its own when the context gets close to the limit. The plugin
steps in earlier. Once a step's prompt crosses `DBUSVN_AUTO_COMPACT` percent of the
window, 80 by default, it compacts once and then waits ten minutes before looking
again.

```powershell
setx DBUSVN_AUTO_COMPACT 70
```

Set it to `0` if you would rather OpenCode handled all of it.

### Automatic recall

In OpenCode, the plugin adds a short `DBUSVN recall` block to the system prompt
when the current prompt matches stored records. It sends at most 3 records and
1200 characters, drops matches scoring under 15, and skips prompts that start
with `/` or have fewer than 2 meaningful words. An unrelated prompt adds
nothing, and the rest of memory stays on disk until the agent asks for it.

```powershell
setx DBUSVN_RECALL 0
```

Set it to `0` to turn auto-recall off. `DBUSVN_RECALL_LIMIT`,
`DBUSVN_RECALL_CHARS` and `DBUSVN_RECALL_MIN_SCORE` change the defaults.

### Hybrid memory and maintenance

Markdown stays the source of truth. On Node 22.5+ the scripts keep a rebuildable
SQLite index at `.dbusvn-index.sqlite` for metadata, BM25, the knowledge graph,
usage counters and analytics. FTS5 is used when the bundled SQLite includes it;
otherwise the same BM25 runs over the token table. Without `node:sqlite` (or
with `DBUSVN_NO_SQLITE=1`) search falls back to the in-memory matcher and every
other command still works on Markdown.

Search combines lexical field matches, BM25, importance/feedback and optional
embeddings, then reranks the merged scores. Embeddings are off by default:

```powershell
setx DBUSVN_EMBED_PROVIDER local            # zero-dependency hashing vectors
setx DBUSVN_EMBED_PROVIDER remote           # OpenAI-compatible /embeddings
setx DBUSVN_EMBED_URL https://host/v1/embeddings
setx DBUSVN_EMBED_MODEL text-embedding-3-small
setx DBUSVN_EMBED_KEY <key>                 # optional for local endpoints
```

New `memory.js` commands:

| Command | What it does |
|---|---|
| `feedback <file> <title> --helped yes\|no` | Mark whether a record helped; feeds adaptive ranking |
| `distill [--yes] [--threshold 0.35]` | Preview or merge near-duplicate records, keeping every unique detail; backup first |
| `graph <title>` | Show relationships: explicit links, merges, dependencies, shared tags, mentions |
| `adaptive` | Importance scores and stale/review candidates |
| `backup [label]`, `backups`, `verify-backup <id>`, `restore-backup <id> --yes` | Dated snapshots with SHA-256 manifests, verification and rollback |
| `integrity` | Check metadata, secrets, symlinks, temp files, duplicates and index drift |
| `scan [--json] [--strict]`, `redact <file> <title>` | Find records with tokens, keys or local absolute paths; mask one entry in place with a backup, or use `delete <file> <title> --yes` to remove it. `add`/`update` refuse sensitive text unless `--redact` or `--force` |
| `pack [file.json] [--project <name>] [--redact] [--no-downloads]` | Export the whole store (active + archived) with saved date, confidence, file path, hash, project and anonymous machine id. Without a path it writes a dated `dbusvn-pack-<project>-<date>.json` into your Downloads folder; with a path it writes there and also saves a dated copy in Downloads unless `--no-downloads`. Warns about sensitive records; `--redact` masks them in the package. Prints the `sync` hint for the other machine |
| `unpack <file.json> [--yes] [--prefer local\|incoming] [--project <name>] [--redact]` | Restore a pack on a new machine or merge into an existing store. Preview by default; records changed on both machines are reported as conflicts (local vs incoming date/confidence/hash) and stay local unless `--prefer incoming`. Warns on project mismatch and never writes outside the store |
| `sync [file.json] [--prefer local\|incoming] [--project <name>] [--redact] [--dry-run]` | One-command update from shared data: uses the given pack or the newest `dbusvn-pack-*.json` in Downloads, then merges without asking for `--yes`. New records are added, conflicts stay local by default with a warning, a backup is saved first, and `--dry-run` previews only |
| `export <file.json>`, `import <file.json> [--yes]` | Share safe records between agents; records with tokens, keys or internal paths and low-confidence records are excluded, and imports are deduplicated |
| `analytics` | Search hit rate, recall injections, feedback counts, top-used records |
| `index [--force]`, `embed` | Rebuild/sync the SQLite index; refresh embeddings |

Writing holds a directory lock (`.dbusvn.lock`, stale after 60 s), every rewrite
is atomic, symlinks that resolve outside the store are refused, and `delete`,
`archive`, `distill`, `import`, `restore-backup`, `redact`, `unpack` and
`/clearmemory` save a dated backup under `backups/` before changing anything.
`add` and `update` scan for tokens, private keys and local absolute paths
(`C:\Users\<name>\...`, `/home/<name>/...`, UNC paths) before writing: plain
writes are refused, `--redact` stores `[REDACTED: <kind>]` instead, and `--force`
keeps placeholders. `memory.js scan` lists every record that still has a match,
with ready-to-copy `redact` and `delete` commands; `memory.js redact` masks one
record in place.
`pack`/`unpack` move the whole store between laptops: the package carries each
record's saved date, confidence and relative file path plus the project name,
export timestamp and an anonymous machine id. `pack` writes to Downloads by
default (dated filename) and an explicit path still gets a dated copy there;
the output prints the share hint. On the new machine put the file in Downloads
and run one command, `memory.js sync`, which picks the newest
`dbusvn-pack-*.json` there (or pass a path) and merges it. Unpacking on an empty
store restores the files; merging into an existing store adds new records and
reports conflicts when another machine changed the same record, showing both
dates and confidences and keeping the local copy unless `--prefer incoming` is
passed. `DBUSVN_DOWNLOAD_DIR` overrides the Downloads folder.
`node scripts/benchmark.js`
measures indexing, search quality/latency, recall, distillation and backups on a
synthetic fixture; `node scripts/growth-check.js` covers the v2 layer.

## Verify

For a native plugin or the installer, `DBUSVN/memory/INDEX.md` should exist in the
project after the data-only command runs. Ask the agent to check DBUSVN memory
before starting work and it should read that folder.

In OpenCode, also look for `memory/INDEX.md` in `%APPDATA%\dbusvn` on Windows or
`~/.config/dbusvn` elsewhere. Type `/memory`: a card with counts means everything
loaded.

A fresh install starts with empty templates, so the first `/memory` report shows
zero records. The agent fills them as it works. `/clearmemory yes` empties the
store after copying it to `backup/`, and `/restore yes` puts that backup back.

Each entry carries a `status`. `review` marks one that may be stale: `/memory`
counts those and `/cleanr` lists them without archiving them. When a newer entry
replaces an older one, `- supersedes:` and `- superseded-by:` link the two, and
`/cleanr` reports any pair that is still active so the older copy can be
archived.

`memory.js` refuses a body that looks like an API key, a token or a private key,
and refuses a file path outside `memory/`, `knowledge/` and `learning/`, including
symlinks that resolve outside. Every write goes through a temp file and a rename,
so an interrupted run cannot leave half a record behind; writers hold a lock so
two agents cannot overwrite each other silently.

## Where things live

Native plugins and the installer keep records in the project:

```
DBUSVN/
├── AGENT.md                      memory protocol
├── scripts/
│   ├── dbusvn-commands.js        /memory, /train, /cleanr, /clearmemory
│   ├── memory-core.js            parsing, locks, backups, scoring, path/secret guards
│   ├── memory-index.js           SQLite index, BM25, graph, usage, analytics
│   ├── memory-embed.js           optional local/remote embeddings
│   ├── memory-search.js          hybrid ranking and reranking
│   ├── memory-ops.js             distill, graph, adaptive, pack/unpack, export/import, integrity
│   ├── benchmark.js              synthetic fixture benchmark
│   ├── growth-check.js           v2 integration checks
│   ├── uninstall.js              removal for OpenCode
│   └── memory-management/memory.js   CLI (add, search, feedback, distill, backup, ...)
├── memory/                       rules, decisions, tasks, profile, fix playbook
├── knowledge/                    reusable technical knowledge and workflows
├── learning/                     learning protocol, feedback and improvement logs
├── backups/                      dated snapshots with SHA-256 manifests
└── .dbusvn-index.sqlite          rebuildable index (safe to delete)
```

An OpenCode package install runs from a cache folder that updates replace, so its
records live outside OpenCode in `%APPDATA%\dbusvn` on Windows and
`~/.config/dbusvn` elsewhere. If the project has a `DBUSVN/` folder, the plugin
uses that one instead.

Templates are copied once. After that an update refreshes `AGENT.md` and
`scripts/`, and leaves the records alone.

The repo also carries the native plugin manifests (`.claude-plugin/`,
`.github/plugin/`, `.qoder-plugin/`, `.kimi-plugin/`,
`gemini-extension.json`, `plugin.yaml` and the rest), the Codex plugin folder
`.agents/plugins/marketplace.json` points at (`plugins/dbusvn/`), and the protocol
payloads `skills/dbusvn/SKILL.md` and the per-host rules files (`.cursor/`,
`.windsurf/`, `.clinerules/`, `.kiro/`, `.agents/`, `.qoder/rules/`), which
`scripts/build-skill.js` generates from `AGENT.md`. `scripts/check-manifests.js`
keeps their versions, paths and payload in sync.

### Standalone CLI

The same logic runs without OpenCode:

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
node DBUSVN/scripts/dbusvn-commands.js search "database connection"
node DBUSVN/scripts/dbusvn-commands.js cleanr
node DBUSVN/scripts/dbusvn-commands.js cleanr scan
node DBUSVN/scripts/dbusvn-commands.js clearmemory
node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
node DBUSVN/scripts/dbusvn-commands.js restore
node DBUSVN/scripts/dbusvn-commands.js restore yes
```

For an OpenCode package install, `DBUSVN` above is `%APPDATA%\dbusvn` on Windows
or `~/.config/dbusvn` elsewhere.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `opencode plugin` prints `Expected one of: exports["./tui"], exports["./server"], package.json main` | package has no server entry | use the current repo; `package.json` ships `main` and `exports` |
| Entry written but `/memory` never appears | OpenCode recorded the legacy `plugin` key | move the string into `plugins` and restart |
| Slash commands missing from the palette | plugin has not loaded | restart OpenCode; commands are registered during setup |
| In a claude.ai chat `/dbusvn:memory` answers that the script is missing | hosted chats have no filesystem or shell | run it in Claude Code or a local install; the chat cannot read `DBUSVN/` |
| `ENOENT` writing `MEMORY_STATE.json` | data folder is read-only | make `%APPDATA%\dbusvn` or `~/.config/dbusvn` writable |
| `NpmInstallFailedError ... GET https://registry.npmjs.org/DBUSVN` | legacy bare-name entry | use the `dbusvn@git+...#main` entry |
| Native plugin installed but the agent never mentions memory | skill not loaded, or the project has no `DBUSVN/` folder | restart the host, run the data-only command, then ask it to check DBUSVN memory |
| Installer wrote `AGENTS.md` in the wrong folder | it appends to the current directory | run it from the project root; use `--data-only` when the host already has the plugin |

## Uninstall

### OpenCode

```powershell
node "$env:APPDATA\dbusvn\scripts\uninstall.js" --yes
```
```
Uninstall plugin dbusvn
```
On macOS or Linux use
`node "${XDG_CONFIG_HOME:-$HOME/.config}/dbusvn/scripts/uninstall.js" --yes`.
`Uninstall plugin  dbusvn`
Without `--yes` it prints what it would remove and stops there. With it, the script
takes the `plugin` / `plugins` / `instructions` entries, the data folder, the
cached package and any old files left in the OpenCode config folder.

### Other hosts

Remove the plugin with the host's own command, or delete the rules file you copied,
then the `DBUSVN/` folder. That covers `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`,
`.cursor/rules/dbusvn.mdc`, `.windsurf/rules/dbusvn.md`, `.clinerules/dbusvn.md`,
`.kiro/steering/dbusvn.md`, `.agents/rules/dbusvn.md`, `.qoder/rules/dbusvn.md`
and the OpenClaw skill folder among others.

Records live in `DBUSVN/memory` and go with the folder. Copy it somewhere else
first if you want to keep them.


[![Featured on Chợ Dev](https://chodev.pro/api/badges/dbusvn-memory?theme=dark)](https://chodev.pro/p/dbusvn-memory?utm_source=chodev_badge&utm_medium=readme&utm_campaign=featured_on_chodev&ref=badge-dbusvn-memory)
