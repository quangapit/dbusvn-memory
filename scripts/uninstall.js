// Remove DBUSVN from OpenCode: config entries, data and package caches.
// Records are deleted with the folder; there is no backup.
// Usage: node <data folder>/scripts/uninstall.js --yes
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const COMMANDS = ["memory.md", "train.md", "cleanr.md", "clearmemory.md", "compact.md"];

/* Split a JSON array body on top-level commas, ignoring strings, comments and
   nested objects, so one entry can be dropped without touching the others. */
const splitItems = (body) => {
  const items = [];
  let current = "";
  let depth = 0;
  let quote = false;
  let comment = false;
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    const next = body[i + 1];
    if (comment) {
      current += char;
      if (char === "\n") comment = false;
      continue;
    }
    if (!quote && char === "/" && next === "/") {
      comment = true;
      current += char;
      continue;
    }
    if (char === '"' && body[i - 1] !== "\\") quote = !quote;
    if (!quote) {
      if (char === "{" || char === "[") depth++;
      if (char === "}" || char === "]") depth--;
      if (char === "," && depth === 0) {
        items.push(current);
        current = "";
        continue;
      }
    }
    current += char;
  }
  items.push(current);
  return items;
};

/* Drop every dbusvn entry from the plugin, plugins and instructions arrays. */
export const stripDbusvn = (text) =>
  text.replace(/("(?:plugins|plugin|instructions)"\s*:\s*\[)([\s\S]*?)\]/g, (match, open, body) => {
    if (!/dbusvn/i.test(body)) return match;
    const kept = splitItems(body).filter((item) => !/dbusvn/i.test(item));
    return open + kept.join(",") + "]";
  });

const removeEntries = (configRoot) => {
  for (const name of ["opencode.jsonc", "opencode.json"]) {
    const file = join(configRoot, name);
    if (!existsSync(file)) continue;
    const before = readFileSync(file, "utf8");
    const after = stripDbusvn(before);
    if (after === before) continue;
    writeFileSync(file, after);
    return file;
  }
  return null;
};

const removeMatching = (dir) => {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (/dbusvn/i.test(name)) rmSync(join(dir, name), { recursive: true, force: true });
  }
};

const main = () => {
  const configRoot = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "opencode");
  const base =
    process.env.XDG_CONFIG_HOME ||
    (process.platform === "win32"
      ? process.env.APPDATA || join(homedir(), "AppData", "Roaming")
      : join(homedir(), ".config"));
  const dataRoot = join(base, "dbusvn");
  const legacyData = join(configRoot, "DBUSVN");
  const cacheRoot = join(homedir(), ".cache", "opencode");

  const config = ["opencode.jsonc", "opencode.json"].find((name) => existsSync(join(configRoot, name)));
  console.log(`Config: ${config ? join(configRoot, config) : "(no config file)"}`);
  console.log(`Data:   ${dataRoot}`);
  console.log("Commands: registered by the plugin, not copied");

  if (!process.argv.includes("--yes")) {
    console.log("\nNothing removed. Re-run with --yes to delete the entries and records.");
    return;
  }

  console.log(`Removed config entry: ${removeEntries(configRoot) ?? "none found"}`);
  /* Clean up files written by older versions that copied commands and data into the config folder. */
  for (const name of COMMANDS) rmSync(join(configRoot, "commands", name), { force: true });
  removeMatching(join(configRoot, "skills"));
  rmSync(legacyData, { recursive: true, force: true });
  rmSync(dataRoot, { recursive: true, force: true });
  removeMatching(join(cacheRoot, "packages"));
  removeMatching(join(cacheRoot, "npm"));
  console.log("Removed data and cached package. Restart OpenCode.");
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
