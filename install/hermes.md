# Hermes Agent

Quick install: `npx -y github:quangapit/dbusvn-memory#main hermes`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-hermes`. The steps below are the manual equivalent.

- **Rules file:** `AGENTS.md` if your Hermes build reads it; otherwise paste the
  protocol into the system-prompt or rules setting it provides.
- **Plugin:** none. `hermes plugins install` expects a `plugin.yaml` plugin;
  DBUSVN does not ship one, so it cannot be installed with that command.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `AGENTS.md`, or paste `DBUSVN/AGENT.md` into the
   prompt/rules field:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

3. Restart Hermes and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Records live in `DBUSVN/memory/*.md`. There are no DBUSVN slash commands in
Hermes.

## Uninstall

Delete the copied section or prompt text and the `DBUSVN/` folder.
