// Check that every native plugin manifest points at files that exist and that
// the generated payload still matches AGENT.md. Run: node scripts/check-manifests.js
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { rules, skill } from "./build-skill.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const json = (file) => JSON.parse(read(file));
const pkg = json("package.json");

const manifests = [
  ".claude-plugin/marketplace.json",
  ".claude-plugin/plugin.json",
  ".codex-plugin/plugin.json",
  ".agents/plugins/marketplace.json",
  ".github/plugin/marketplace.json",
  ".github/plugin/plugin.json",
  ".devin-plugin/plugin.json",
  ".grok-plugin/marketplace.json",
  ".qoder-plugin/plugin.json",
  "plugin.json",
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
  ".codex-plugin/plugin.json",
  ".github/plugin/plugin.json",
  ".devin-plugin/plugin.json",
  ".qoder-plugin/plugin.json",
]) {
  assert.equal(json(file).license, "MIT", `${file}: license`);
}
for (const dir of ["commands/", "skills/", "scripts/", "memory/"]) {
  assert.ok(pkg.files?.includes(dir), `package files include ${dir}`);
}

assert.equal(json(".codex-plugin/plugin.json").skills, "./skills/", "codex skills path");
assert.equal(json(".github/plugin/plugin.json").skills, "skills/", "copilot skills path");
assert.equal(json(".qoder-plugin/plugin.json").rules, "./.qoder/rules/", "qoder rules path");
assert.ok(existsSync(join(ROOT, "skills/dbusvn/SKILL.md")), "skill exists");
assert.ok(existsSync(join(ROOT, ".qoder/rules/dbusvn.md")), "qoder rules exist");
assert.ok(existsSync(join(ROOT, json("gemini-extension.json").contextFileName)), "gemini context file exists");
assert.equal(json(".grok-plugin/marketplace.json").plugins[0].source, "./skills", "grok source is a subdirectory");

const yaml = read("plugin.yaml");
assert.match(yaml, /^name: dbusvn$/m, "hermes plugin name");
assert.match(yaml, new RegExp(`^version: ${pkg.version.replace(/\./g, "\\.")}$`, "m"), "hermes version");

assert.equal(read("skills/dbusvn/SKILL.md"), skill(), "skill payload matches AGENT.md");
assert.equal(read(".openclaw/skills/dbusvn/SKILL.md"), skill(), "openclaw skill matches");
assert.equal(read(".qoder/rules/dbusvn.md"), rules(), "qoder rules match");

assert.deepEqual(pkg.pi?.skills, ["./skills"], "pi reads skills/");

console.log(`manifests ok (${manifests.length} files, version ${pkg.version})`);
