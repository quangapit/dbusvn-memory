# Grok Build

Install: `npx -y github:quangapit/dbusvn-memory#main grok-build`.

Grok Build reads `AGENTS.md` from the project. The repo carries a
`.grok-plugin/marketplace.json` for a future marketplace listing, but DBUSVN does
not ship the runtime plugin that `grok plugin install` expects. The installer is
the supported path.

## Install

1. From the project root, run:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main grok-build
   ```

   That copies the protocol and scripts into `./DBUSVN` and appends the protocol
   to `AGENTS.md`. Existing records are left alone.

2. Start a new session, or reload plugins, then say: "Check DBUSVN memory before
   starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows `AGENTS.md`, edits `DBUSVN/memory/*.md` directly, and can run the
CLI with its shell tool.

## Uninstall

Delete the DBUSVN section from `AGENTS.md`, then delete the `DBUSVN/` folder.
Records live in `DBUSVN/memory`, so copy it first if you want to keep them.