# OpenClaw

Install: `npx -y github:quangapit/dbusvn-memory#main openclaw`.

OpenClaw loads skills from `~/.openclaw/skills/<name>/SKILL.md`. DBUSVN ships the
protocol as one skill and the installer writes it there for you.

## Install

1. From the project root, run:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main openclaw
   ```

   That writes `~/.openclaw/skills/dbusvn/SKILL.md` and copies the scripts and
   blank records into `./DBUSVN`. Existing records are left alone.

2. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The skill explains how to read and write `DBUSVN/memory/*.md`. The agent can run
the CLI with its shell tool when you want the report.

## Uninstall

Delete `~/.openclaw/skills/dbusvn/`, then delete the `DBUSVN/` folder. Records live
in `DBUSVN/memory`, so copy it first if you want to keep them.