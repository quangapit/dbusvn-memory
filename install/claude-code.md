# Claude Code

Quick install: `npx -y github:quangapit/dbusvn-memory#main claude-code`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-claude-code`. The steps below are the manual equivalent.

- **Rules file:** `CLAUDE.md` in the project, or `~/.claude/CLAUDE.md` for every
  project.
- **Plugin:** none. DBUSVN ships no Claude Code marketplace or hooks, so the
  tools, slash commands and auto-compaction are not available.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `CLAUDE.md`:

   ```bash
   cat DBUSVN/AGENT.md >> CLAUDE.md
   ```

   If `CLAUDE.md` already exists, appending is enough; the protocol is a section
   of its own. Do not paste it twice.
3. Start a session and say: "Follow CLAUDE.md. Check DBUSVN memory before
   starting and record fixed bugs afterwards."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent writes records into `DBUSVN/memory` following the protocol. There are
no native slash commands; ask for the report in words or run the command above
in the terminal.

## Uninstall

Delete the copied section from `CLAUDE.md` and the `DBUSVN/` folder.
