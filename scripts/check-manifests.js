// Check that every native plugin manifest points at files that exist and that
// the generated payload still matches AGENT.md. Run: node scripts/check-manifests.js
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { commandSkill, commandSkills as commandSkillsForge, cursorRule, kiroRule, rules, skill } from "./build-skill.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFileSync(join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
const json = (file) => JSON.parse(read(file));
const pkg = json("package.json");
/* Codex keeps its manifest inside the plugin folder it uploads, so the root
   has no .codex-plugin/ of its own: two would look like two plugins. */
const CODEX = "plugins/dbusvn/.codex-plugin/plugin.json";

const manifests = [
  ".claude-plugin/marketplace.json",
  ".claude-plugin/plugin.json",
  CODEX,
  ".agents/plugins/marketplace.json",
  ".github/plugin/marketplace.json",
  ".github/plugin/plugin.json",
  ".devin-plugin/plugin.json",
  ".grok-plugin/marketplace.json",
  ".qoder-plugin/plugin.json",
  ".antigravity-plugin/plugin.json",
  ".kimi-plugin/plugin.json",
  "skills/plugin.json",
  "gemini-extension.json",
];

for (const file of manifests) {
  const data = json(file);
  assert.equal(data.name, "dbusvn", `${file}: name`);
  if (data.version) assert.equal(data.version, pkg.version, `${file}: version matches package.json`);
}

assert.equal(pkg.license, "MIT", "package license");
assert.ok(pkg.description && pkg.repository?.url && pkg.author?.name, "package metadata");
for (const file of [
  CODEX,
  ".github/plugin/plugin.json",
  ".devin-plugin/plugin.json",
  ".qoder-plugin/plugin.json",
]) {
  assert.equal(json(file).license, "MIT", `${file}: license`);
}
for (const dir of ["commands/", "skills/", "scripts/", "memory/", "assets/", "plugins/", ".antigravity-plugin/", ".hermes-plugin/", ".kimi-plugin/", ".cursor/", ".windsurf/", ".clinerules/", ".kiro/", ".agents/"]) {
  assert.ok(pkg.files?.includes(dir), `package files include ${dir}`);
}
assert.ok(existsSync(join(ROOT, "commands/memory.md")), "commands/ ships the slash commands");
assert.ok(!existsSync(join(ROOT, "scripts/commands")), "commands live at the plugin root, where hosts scan for them");

const claude = json(".claude-plugin/plugin.json");
assert.equal(claude.license, "MIT", "claude license");
assert.ok(existsSync(join(ROOT, claude.icon)), "claude icon exists");
assert.ok(existsSync(join(ROOT, "skills/dbusvn/SKILL.md")), "claude skill exists");
assert.ok(existsSync(join(ROOT, "index.js")), "OpenCode directory entrypoint exists");
/* claude.ai-hosted plugin uploads reject a top-level bin/ directory. */
assert.ok(!existsSync(join(ROOT, "bin")), "no top-level bin/ for claude.ai uploads");

const antigravity = json(".antigravity-plugin/plugin.json");
for (const field of ["name", "displayName", "version", "description", "logo", "suggestedPrompts", "author"]) {
  assert.ok(antigravity[field], `antigravity ${field}`);
}
assert.ok(antigravity.description.length <= 160, "antigravity description fits a Marketplace card");
assert.ok(antigravity.suggestedPrompts.length >= 1 && antigravity.suggestedPrompts.length <= 3, "antigravity prompts");
assert.ok(antigravity.suggestedPrompts.every((prompt) => prompt.trim()), "antigravity prompts are not blank");
assert.equal(antigravity.version, json(".claude-plugin/plugin.json").version, "antigravity version matches Claude manifest");
assert.deepEqual(antigravity.author, json(".claude-plugin/plugin.json").author, "antigravity author matches Claude manifest");
assert.ok(existsSync(join(ROOT, antigravity.logo)), "antigravity logo exists");
/* agy reads a root plugin.json instead of .antigravity-plugin/ when both exist. */
assert.ok(!existsSync(join(ROOT, "plugin.json")), "no root plugin.json alongside the Antigravity manifest");

assert.equal(json(CODEX).skills, "./skills/", "codex skills path");
assert.deepEqual(json(CODEX).hooks, {}, "codex declares no hooks");
const codexInterface = json(CODEX).interface;
for (const field of ["displayName", "shortDescription", "longDescription", "developerName", "category", "brandColor", "composerIcon", "logo", "websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) {
  assert.ok(codexInterface[field], `codex interface ${field}`);
}
/* Icon paths resolve against the Codex plugin folder, not the repo root. */
const codexDir = CODEX.replace(/\/\.codex-plugin\/plugin\.json$/, "");
assert.ok(existsSync(join(ROOT, codexDir, codexInterface.composerIcon)), "codex composer icon exists");
assert.ok(existsSync(join(ROOT, codexDir, codexInterface.logo)), "codex logo exists");
/* Only one .codex-plugin/ may exist in the archive, or the uploader sees two
   plugins and answers "Expected a single plugin archive". */
assert.ok(!existsSync(join(ROOT, ".codex-plugin")), "no root .codex-plugin alongside plugins/dbusvn");
/* A marketplace archive upload only accepts plugins stored inside the archive,
   so the .agents entry must be `source: local` with a path that holds a
   .codex-plugin/plugin.json. */
const agentsSource = json(".agents/plugins/marketplace.json").plugins[0].source;
assert.equal(agentsSource.source, "local", "agents marketplace source kind");
assert.match(agentsSource.path, /^\.\/plugins\/[a-z0-9-]+$/, "agents marketplace path shape");
const codexPluginDir = agentsSource.path.replace(/^\.\//, "");
assert.equal(json(`${codexPluginDir}/.codex-plugin/plugin.json`).name, "dbusvn", "agents marketplace plugin manifest");
assert.ok(existsSync(join(ROOT, codexPluginDir, "skills/dbusvn/SKILL.md")), "agents plugin ships the protocol skill");
assert.ok(existsSync(join(ROOT, codexPluginDir, "commands/memory.md")), "agents plugin ships the commands");
for (const field of ["composerIcon", "logo"]) {
  assert.ok(existsSync(join(ROOT, codexPluginDir, codexInterface[field].replace(/^\.\//, ""))), `agents plugin ${field} exists`);
}
assert.equal(json(".github/plugin/plugin.json").skills, "skills/", "copilot skills path");
assert.equal(json(".qoder-plugin/plugin.json").rules, "./.qoder/rules/", "qoder rules path");
assert.ok(existsSync(join(ROOT, "skills/dbusvn/SKILL.md")), "skill exists");
assert.ok(existsSync(join(ROOT, ".qoder/rules/dbusvn.md")), "qoder rules exist");
assert.ok(existsSync(join(ROOT, json("gemini-extension.json").contextFileName)), "gemini context file exists");
assert.equal(json(".grok-plugin/marketplace.json").plugins[0].source, "./skills", "grok source is a subdirectory");
/* plugin.json takes precedence over the marketplace entry version, so the only
   copy lives in plugin.json and claude plugin validate stays quiet. */
assert.ok(!json(".claude-plugin/marketplace.json").plugins[0].version, "no version in the Claude marketplace entry");

for (const file of ["plugin.yaml", ".hermes-plugin/plugin.yaml"]) {
  const yaml = read(file);
  assert.match(yaml, /^name: dbusvn$/m, `${file}: name`);
  assert.match(yaml, new RegExp(`^version: ${pkg.version.replace(/\./g, "\\.")}$`, "m"), `${file}: version`);
  for (const name of ["dbusvn", "dbusvn-memory", "dbusvn-search", "dbusvn-learn", "dbusvn-train", "dbusvn-cleanr", "dbusvn-clearmemory", "dbusvn-restore", "dbusvn-compact", "dbusvn-review", "dbusvn-scan", "dbusvn-redact", "dbusvn-pack", "dbusvn-sync", "dbusvn-distill", "dbusvn-backup", "dbusvn-integrity"]) {
    assert.match(yaml, new RegExp(`^  - ${name}$`, "m"), `${file}: provides_skills ${name}`);
  }
}

const kimi = json(".kimi-plugin/plugin.json");
assert.equal(kimi.skills, "./skills/", "kimi skills path");
assert.ok(existsSync(join(ROOT, kimi.systemPromptPath)), "kimi system prompt exists");

assert.equal(read("skills/dbusvn/SKILL.md"), skill(), "skill payload matches AGENT.md");
assert.equal(read(".openclaw/skills/dbusvn/SKILL.md"), skill(), "openclaw skill matches");
for (const file of [".qoder/rules/dbusvn.md", ".agents/rules/dbusvn.md", ".windsurf/rules/dbusvn.md", ".clinerules/dbusvn.md"]) {
  assert.equal(read(file), rules(), `${file} matches AGENT.md`);
}
assert.equal(read(".cursor/rules/dbusvn.mdc"), cursorRule(), "cursor rule matches");
assert.match(read(".cursor/rules/dbusvn.mdc"), /^---\ndescription: .+\nglobs:\nalwaysApply: true\n---\n/, "cursor rule frontmatter");
assert.equal(read(".kiro/steering/dbusvn.md"), kiroRule(), "kiro rule matches");
assert.match(read(".kiro/steering/dbusvn.md"), /^---\ntitle: .+\ninclusion: always\n---\n/, "kiro rule frontmatter");

/* Every command also ships as a skill, so hosts without a command file
   mechanism still list it as a slash command. */
const commandSkills = new Map(commandSkillsForge().map((item) => [item.name, commandSkill(item)]));
assert.deepEqual(
  [...commandSkills.keys()],
  ["dbusvn-backup", "dbusvn-cleanr", "dbusvn-clearmemory", "dbusvn-compact", "dbusvn-distill", "dbusvn-integrity", "dbusvn-learn", "dbusvn-memory", "dbusvn-pack", "dbusvn-redact", "dbusvn-restore", "dbusvn-review", "dbusvn-scan", "dbusvn-search", "dbusvn-sync", "dbusvn-train"],
  "command skills generated"
);
for (const [name, text] of commandSkills) {
  assert.equal(read(`skills/${name}/SKILL.md`), text, `${name}: skill matches the command`);
  assert.equal(read(`.openclaw/skills/${name}/SKILL.md`), text, `${name}: openclaw skill matches`);
  assert.match(text, new RegExp(`^---\\nname: ${name}\\ndescription: .+\\n---\\n`), `${name}: skill frontmatter`);
}

assert.deepEqual(pkg.pi?.skills, ["./skills"], "pi reads skills/");

console.log(`manifests ok (${manifests.length} files, version ${pkg.version})`);
