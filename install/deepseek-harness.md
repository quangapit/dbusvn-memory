# deepseek harness

Quick install: `npx -y github:quangapit/dbusvn-memory#main deepseek-harness`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-deepseek-harness`. The steps below are the manual equivalent.

- **Rules file:** `AGENTS.md` in the project; if your build reads a different
  rules file, paste the protocol there instead.
- **Plugin:** none. DBUSVN does not ship a plugin for this harness.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to the rules file:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent writes records into `DBUSVN/memory` following the protocol and can run
the CLI through its shell tool.

## Uninstall

Delete the copied section from the rules file and the `DBUSVN/` folder.
