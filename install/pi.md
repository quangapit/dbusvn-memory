# Pi agent

Native install: `pi install git:github.com/quangapit/dbusvn-memory`. Fallback: `npx -y github:quangapit/dbusvn-memory#main pi`.

The repo declares `pi.skills` in `package.json` and ships the protocol as
`skills/dbusvn/SKILL.md`. Pi loads the skill with the package and keeps records in
the project.

## Install

1. Install the package:

   ```bash
   pi install git:github.com/quangapit/dbusvn-memory
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main pi --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

If the package install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` instead.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill and edits `DBUSVN/memory/*.md` directly. It can run the
CLI when it has shell access. Pi lists the five skills as `/dbusvn-memory` and the
rest.

## Uninstall

Remove the package with Pi, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.

## Oh My Pi (omp)

omp installs the same package through its own marketplace:

```bash
omp plugin marketplace add quangapit/dbusvn-memory
omp plugin install dbusvn@dbusvn
```

If omp only looks for a Pi extension, install the package the Pi way instead
(`pi install git:github.com/quangapit/dbusvn-memory`) or copy `AGENTS.md` into the
project.