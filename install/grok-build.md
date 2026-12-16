# Grok Build

Quick install: `npx -y github:quangapit/dbusvn-memory#main grok-build`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-grok-build`. The steps below are the manual equivalent.

Grok Build reads `AGENTS.md` as instructions, so running from a checkout of this
repository works with no setup at all. `grok plugin install` expects a Grok plugin,
which DBUSVN doesn't ship.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `AGENTS.md`:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

3. Start a new session, or reload plugins, then say: "Check DBUSVN memory before
   starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows `AGENTS.md` and edits `DBUSVN/memory/*.md` directly.

## Uninstall

Delete the copied section from `AGENTS.md`, then the `DBUSVN/` folder.
