# Hermes Agent

Quick install: `npx -y github:quangapit/dbusvn-memory#main hermes`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-hermes`. The steps below are the manual equivalent.

Hermes reads workspace instructions from `AGENTS.md`. Its plugin installer expects
a `plugin.yaml` plugin, and DBUSVN doesn't ship one, so the rules file is the way
in.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `AGENTS.md`, or paste it into the prompt field in
   Hermes settings:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

3. Restart Hermes and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Records live in `DBUSVN/memory/*.md`. Hermes has no DBUSVN slash commands.

## Uninstall

Delete the copied section or prompt text, then the `DBUSVN/` folder.
