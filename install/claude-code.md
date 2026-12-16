# Claude Code

Quick install: `npx -y github:quangapit/dbusvn-memory#main claude-code`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-claude-code`. The steps below are the manual equivalent.

Claude Code reads `CLAUDE.md` from the project, or `~/.claude/CLAUDE.md` when you
want the rules in every project. There is no DBUSVN plugin for it, so the slash
commands and auto-compaction don't come along.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `CLAUDE.md`:

   ```bash
   cat DBUSVN/AGENT.md >> CLAUDE.md
   ```

   Appending is enough when the file already exists. The protocol is a section of
   its own, so don't paste it twice.
3. Start a session and say: "Follow CLAUDE.md. Check DBUSVN memory before starting
   and record fixed bugs afterwards."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent writes records into `DBUSVN/memory` by following the protocol. There are
no native slash commands; ask for the report in words, or run the line above in a
terminal.

## Uninstall

Delete the copied section from `CLAUDE.md`, then the `DBUSVN/` folder.
