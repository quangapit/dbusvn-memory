# OpenClaw

Quick install: `npx -y github:quangapit/dbusvn-memory#main openclaw`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-openclaw`. The steps below are the manual equivalent.

OpenClaw loads skills from `~/.openclaw/skills/<name>/SKILL.md`. The protocol fits
in one skill, with no native code behind it.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Build the skill from the protocol:

   ```bash
   mkdir -p ~/.openclaw/skills/dbusvn
   {
     printf -- '---\nname: dbusvn\ndescription: Persistent file-based memory. Check DBUSVN memory before work and record decisions, preferences and fixed bugs afterwards.\n---\n\n'
     cat DBUSVN/AGENT.md
   } > ~/.openclaw/skills/dbusvn/SKILL.md
   ```

   On Windows, create `%USERPROFILE%\.openclaw\skills\dbusvn\SKILL.md` and paste
   the frontmatter above followed by `DBUSVN/AGENT.md`.
3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The skill explains how to read and write `DBUSVN/memory/*.md`. The agent can run
the CLI with its shell tool when you want the report.

## Uninstall

Delete `~/.openclaw/skills/dbusvn/`, then the `DBUSVN/` folder.
