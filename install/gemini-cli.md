# Gemini CLI

Quick install: `npx -y github:quangapit/dbusvn-memory#main gemini-cli`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-gemini-cli`. The steps below are the manual equivalent.

The rules file is `GEMINI.md` in the project, or `~/.gemini/GEMINI.md` for every
project. DBUSVN is not a Gemini CLI extension, so the tools and slash commands
aren't available here.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `GEMINI.md`:

   ```bash
   cat DBUSVN/AGENT.md >> GEMINI.md
   ```

3. Start a session and say: "Follow GEMINI.md. Check DBUSVN memory before
   starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent edits `DBUSVN/memory/*.md` by following the protocol, and can run the CLI
with its shell tool. Gemini CLI has no `/memory` or `/train`.

## Uninstall

Delete the copied section from `GEMINI.md`, then the `DBUSVN/` folder.
