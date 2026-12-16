// Build the protocol payload that the native plugin manifests point at.
// Run: node scripts/build-skill.js
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const DESCRIPTION =
  "Persistent file-based memory for coding agents. Use before starting a task to check stored rules, decisions and known fixes, and after finishing to record what was learned. Also use when the user says \"dbusvn\", \"memory\", \"check memory\", \"remember this\", or \"what did we fix\".";

const PREAMBLE = `## Getting the data folder

If the project has no \`DBUSVN/\` folder yet, run this once:

\`\`\`bash
npx -y github:quangapit/dbusvn-memory#main <host-id> --data-only
\`\`\`

Host ids: claude-code, codex, copilot-cli, gemini-cli, pi, devin-cli, grok-build,
hermes, qoder, antigravity, deepseek-harness. Any id works with \`--data-only\`, so
use \`codex\` when your host has no id. That copies the protocol and the scripts
into \`./DBUSVN\` and leaves every rules file alone. Then read \`DBUSVN/AGENT.md\`
and follow it.
`;

export const skill = () => {
  const protocol = readFileSync(join(ROOT, "AGENT.md"), "utf8").trim();
  return `---
name: dbusvn
description: ${DESCRIPTION}
---

${PREAMBLE}
${protocol}
`;
};

export const rules = () => {
  const protocol = readFileSync(join(ROOT, "AGENT.md"), "utf8").trim();
  return `# DBUSVN memory protocol

${PREAMBLE}
${protocol}
`;
};

/* Cursor reads .mdc rules and wants the frontmatter keys below. */
export const cursorRule = () => `---
description: DBUSVN memory. Check stored rules, decisions and known fixes before starting work, and record what was learned afterwards.
globs:
alwaysApply: true
---

${rules()}`;

/* Kiro reads steering files and wants a title plus an always-on inclusion. */
export const kiroRule = () => `---
title: DBUSVN memory protocol
inclusion: always
---

${rules()}`;

/* Hosts without a command file mechanism list each skill as a slash command, so
   every command ships twice: commands/<name>.md and skills/dbusvn-<name>. */
export const commandSkills = () =>
  readdirSync(join(ROOT, "commands"))
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => {
      const text = readFileSync(join(ROOT, "commands", file), "utf8").replace(/\r\n/g, "\n");
      const [, frontmatter, body] = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/) ?? [];
      const description = frontmatter?.match(/^description:\s*(.+)$/m)?.[1]?.trim();
      return {
        name: `dbusvn-${file.replace(/\.md$/, "")}`,
        description: `${description}. Use for /dbusvn-${file.replace(/\.md$/, "")}.`,
        body: body
          .trim()
          .replaceAll("$ARGUMENTS", "the text the user typed after the command name"),
      };
    });

export const commandSkill = (skill) => `---
name: ${skill.name}
description: ${skill.description}
---

${skill.body}
`;

/* Codex reads a plugin from a directory inside the archive, listed as
   `source: local` in .agents/plugins/marketplace.json, so mirror the plugin
   surface there: manifest, skills, commands and the icons it points at. */
const codexPlugin = () => {
  const PLUGIN = "plugins/dbusvn";
  const put = (file, text) => {
    mkdirSync(dirname(join(ROOT, file)), { recursive: true });
    writeFileSync(join(ROOT, file), text);
  };
  const copy = (from, to) => {
    mkdirSync(dirname(join(ROOT, to)), { recursive: true });
    cpSync(join(ROOT, from), join(ROOT, to));
  };
  const files = [];
  copy(".codex-plugin/plugin.json", `${PLUGIN}/.codex-plugin/plugin.json`);
  files.push(`${PLUGIN}/.codex-plugin/plugin.json`);
  for (const asset of readdirSync(join(ROOT, "assets"))) {
    copy(`assets/${asset}`, `${PLUGIN}/assets/${asset}`);
    files.push(`${PLUGIN}/assets/${asset}`);
  }
  for (const file of readdirSync(join(ROOT, "commands"))) {
    copy(`commands/${file}`, `${PLUGIN}/commands/${file}`);
    files.push(`${PLUGIN}/commands/${file}`);
  }
  put(`${PLUGIN}/skills/dbusvn/SKILL.md`, skill());
  files.push(`${PLUGIN}/skills/dbusvn/SKILL.md`);
  for (const command of commandSkills()) {
    put(`${PLUGIN}/skills/${command.name}/SKILL.md`, commandSkill(command));
    files.push(`${PLUGIN}/skills/${command.name}/SKILL.md`);
  }
  return files;
};

export const writeAll = () => {
  const outputs = {
    "skills/dbusvn/SKILL.md": skill(),
    ".openclaw/skills/dbusvn/SKILL.md": skill(),
    ".qoder/rules/dbusvn.md": rules(),
    ".agents/rules/dbusvn.md": rules(),
    ".windsurf/rules/dbusvn.md": rules(),
    ".clinerules/dbusvn.md": rules(),
    ".cursor/rules/dbusvn.mdc": cursorRule(),
    ".kiro/steering/dbusvn.md": kiroRule(),
  };
  for (const command of commandSkills()) {
    outputs[`skills/${command.name}/SKILL.md`] = commandSkill(command);
    outputs[`.openclaw/skills/${command.name}/SKILL.md`] = commandSkill(command);
  }
  for (const [file, text] of Object.entries(outputs)) {
    mkdirSync(dirname(join(ROOT, file)), { recursive: true });
    writeFileSync(join(ROOT, file), text);
  }
  codexPlugin();
  return Object.keys(outputs);
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log("wrote", writeAll().join(", "));
}
