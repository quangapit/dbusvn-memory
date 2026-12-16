# Pi agent

Quick install: `npx -y github:quangapit/dbusvn-memory#main pi`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-pi`. The steps below are the manual equivalent.

Pi builds that read project rules pick up `AGENTS.md` from the working directory.
If yours doesn't, paste the protocol into whatever rules or system-prompt setting
it offers. `pi install` expects a Pi extension and DBUSVN doesn't ship one.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `AGENTS.md`:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent edits `DBUSVN/memory/*.md` directly. No slash commands outside the rules
file.

## Uninstall

Delete the copied section from `AGENTS.md`, then the `DBUSVN/` folder.
