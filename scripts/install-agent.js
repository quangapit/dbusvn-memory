#!/usr/bin/env node
// Quick install for agents that read a rules file instead of OpenCode plugins.
// Usage: npx -y github:quangapit/dbusvn-memory#main <agent>
// Copies the protocol and CLI into ./DBUSVN, then appends the protocol to the
// host's rules file. Records are never overwritten.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SOURCE = dirname(dirname(fileURLToPath(import.meta.url)));
const MARKER = "# AGENT.md — AI Memory & Self-Learning Instructions";

const TARGETS = {
  "claude-code": "CLAUDE.md",
  codex: "AGENTS.md",
  "copilot-cli": ".github/copilot-instructions.md",
  "gemini-cli": "GEMINI.md",
  pi: "AGENTS.md",
  "devin-cli": "AGENTS.md",
  "grok-build": "AGENTS.md",
  hermes: "AGENTS.md",
  qoder: ".qoder/rules/dbusvn.md",
  antigravity: "AGENTS.md",
  "deepseek-harness": "AGENTS.md",
  kimi: "AGENTS.md",
  aider: "AGENTS.md",
  zed: "AGENTS.md",
  codewhale: "AGENTS.md",
};

/* Hosts that read a formatted rule file the repo already generates. */
const RULE_FILES = {
  cursor: ".cursor/rules/dbusvn.mdc",
  windsurf: ".windsurf/rules/dbusvn.md",
  cline: ".clinerules/dbusvn.md",
  kiro: ".kiro/steering/dbusvn.md",
  goose: ".agents/rules/dbusvn.md",
};

const hostList = () =>
  `${Object.keys(TARGETS).join(", ")}, ${Object.keys(RULE_FILES).join(", ")}, openclaw, opencode`;

const copy = (from, to) => {
  if (!existsSync(from)) return;
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true, force: true });
};

const refresh = (from, to) => {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      mkdirSync(dst, { recursive: true });
      refresh(src, dst);
    } else if (!existsSync(dst) || !readFileSync(dst).equals(readFileSync(src))) {
      writeFileSync(dst, readFileSync(src));
    }
  }
};

const protocol = readFileSync(join(SOURCE, "AGENT.md"), "utf8");

const installData = () => {
  const dest = resolve("DBUSVN");
  for (const dir of ["memory", "knowledge", "learning"]) {
    if (!existsSync(join(dest, dir))) copy(join(SOURCE, dir), join(dest, dir));
  }
  copy(join(SOURCE, "AGENT.md"), join(dest, "AGENT.md"));
  const marker = join(dest, "package.json");
  if (!existsSync(marker)) writeFileSync(marker, '{\n  "type": "module"\n}\n');
  mkdirSync(join(dest, "scripts"), { recursive: true });
  refresh(join(SOURCE, "scripts"), join(dest, "scripts"));
  return dest;
};

const appendRules = (file) => {
  if (!file) return "none";
  const target = file.startsWith("~") ? join(homedir(), file.slice(1)) : resolve(file);
  const text = existsSync(target) ? readFileSync(target, "utf8") : "";
  if (text.includes(MARKER)) return `${target} (already installed)`;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${text}${text && !text.endsWith("\n") ? "\n" : ""}\n${protocol}`);
  return target;
};

/* Run one host install and return the process exit code. */
export const install = (agent, options = {}) => {
  if (!agent || agent === "--help" || agent === "-h") {
    console.log(`Usage: npx -y github:quangapit/dbusvn-memory#main <agent>
Host bin: npx -y -p github:quangapit/dbusvn-memory#main dbusvn-<agent>

Agents: ${hostList()}`);
    return agent ? 0 : 1;
  }

  /* Any host id works for a data-only install, even one without a rules target. */
  if (options.dataOnly) {
    const dest = installData();
    console.log(`CLI: ${dest}`);
    return 0;
  }

  if (agent === "opencode") {
    console.log("OpenCode uses the plugin, not a rules file:\n");
    console.log('  opencode plugin "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main" -g');
    console.log("\nRestart OpenCode afterwards.");
    return 0;
  }

  if (agent === "openclaw") {
    const skillsDir = join(SOURCE, "skills");
    const written = [];
    for (const name of readdirSync(skillsDir)) {
      const file = join(skillsDir, name, "SKILL.md");
      if (!existsSync(file)) continue;
      const target = join(homedir(), ".openclaw", "skills", name, "SKILL.md");
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, readFileSync(file));
      written.push(name);
    }
    const dest = installData();
    console.log(`Installed skills: ${written.join(", ")}`);
    console.log(`Protocol and CLI: ${dest}`);
    console.log(`Report: node ${dest}/scripts/dbusvn-commands.js memory`);
    return 0;
  }

  if (RULE_FILES[agent]) {
    const from = join(SOURCE, RULE_FILES[agent]);
    if (!existsSync(from)) {
      console.error(`Rules file missing from the package: ${RULE_FILES[agent]}`);
      return 1;
    }
    const dest = installData();
    const target = resolve(RULE_FILES[agent]);
    mkdirSync(dirname(target), { recursive: true });
    const current = existsSync(target) ? readFileSync(target) : null;
    const next = readFileSync(from);
    if (!current || !current.equals(next)) writeFileSync(target, next);
    console.log(`Installed rules: ${target}${current?.equals(next) ? " (already up to date)" : ""}`);
    console.log(`CLI: ${dest}`);
    console.log(`Report: node ${dest}/scripts/dbusvn-commands.js memory`);
    console.log("Start a session and say: check DBUSVN memory before starting.");
    return 0;
  }

  if (!TARGETS[agent]) {
    console.error(`Unknown agent: ${agent}`);
    console.error(`Known: ${hostList()}`);
    return 1;
  }

  const dest = installData();
  if (!options.dataOnly) console.log(`Installed protocol: ${appendRules(TARGETS[agent])}`);
  console.log(`CLI: ${dest}`);
  console.log(`Report: node ${dest}/scripts/dbusvn-commands.js memory`);
  console.log("Start a session and say: check DBUSVN memory before starting.");
  return 0;
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exit(install(process.argv[2], { dataOnly: process.argv.includes("--data-only") }));
}
