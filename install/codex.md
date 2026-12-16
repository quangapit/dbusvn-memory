# Codex (CLI, IDE extension, desktop)

Quick install: `npx -y github:quangapit/dbusvn-memory#main codex`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-codex`. The steps below are the manual equivalent.

All three surfaces read `AGENTS.md`; none loads DBUSVN as a plugin.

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

   Keep your existing `AGENTS.md` content; append, do not replace.
3. Start a new thread (and restart the desktop app if you use it) and tell the
   agent: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Records live in `DBUSVN/memory/*.md`. The agent edits them directly and runs the
CLI through its shell tool. There are no Codex plugin commands for DBUSVN.

## Uninstall

Delete the copied section from `AGENTS.md` and the `DBUSVN/` folder.
