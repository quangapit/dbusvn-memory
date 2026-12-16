# Codex (CLI, IDE extension, desktop)

Quick install: `npx -y github:quangapit/dbusvn-memory#main codex`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex`. The steps below are the manual equivalent.

All three surfaces read `AGENTS.md`. None of them loads DBUSVN as a plugin.

| Surface | Where `AGENTS.md` goes |
|---|---|
| CLI | project root, or `~/.codex/AGENTS.md` for every project |
| VS Code / JetBrains extension | project root |
| Desktop app | project root; restart the app after adding it |

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Copy the protocol into `AGENTS.md`:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

   Keep whatever `AGENTS.md` already says. Append, don't replace.
3. Start a new thread, and restart the desktop app if that's what you use. Then
   say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Records live in `DBUSVN/memory/*.md`. The agent edits them directly and runs the
CLI through its shell tool. Codex has no DBUSVN plugin commands.

## Uninstall

Delete the copied section from `AGENTS.md`, then the `DBUSVN/` folder.
