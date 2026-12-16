# deepseek harness

Install: `npx -y github:quangapit/dbusvn-memory#main deepseek-harness`.

The harness reads `AGENTS.md` from the project. DBUSVN does not ship a plugin for
it, so the installer copies the data folder and appends the protocol.

## Install

1. From the project root, run:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main deepseek-harness
   ```

   That copies the protocol and scripts into `./DBUSVN` and appends the protocol
   to `AGENTS.md`. Existing records are left alone.

2. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows `AGENTS.md`, writes records into `DBUSVN/memory` and can run the
CLI through its shell tool.

## Uninstall

Delete the DBUSVN section from `AGENTS.md`, then delete the `DBUSVN/` folder.
Records live in `DBUSVN/memory`, so copy it first if you want to keep them.