# Devin CLI

Quick install: `npx -y github:quangapit/dbusvn-memory#main devin-cli`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-devin-cli`. The steps below are the manual equivalent.

- **Rules file:** `AGENTS.md` in the project.
- **Plugin:** none. `devin plugins install` expects a Devin plugin; DBUSVN does
  not ship one, so the instructions path is the supported one.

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

The agent writes records into `DBUSVN/memory` following the protocol and can run
the CLI through its shell tool.

## Uninstall

Delete the copied section from `AGENTS.md` and the `DBUSVN/` folder.
