# Gemini CLI

Quick install: `npx -y github:quangapit/dbusvn-memory#main gemini-cli`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-gemini-cli`. The steps below are the manual equivalent.

- **Rules file:** `GEMINI.md` in the project, or `~/.gemini/GEMINI.md` for every
  project.
- **Plugin:** none. DBUSVN is not a Gemini CLI extension, so the tools and slash
  commands are not available.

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

The agent edits `DBUSVN/memory/*.md` following the protocol and can run the CLI
with its shell tool. There are no `/memory` or `/train` commands in Gemini CLI.

## Uninstall

Delete the copied section from `GEMINI.md` and the `DBUSVN/` folder.
