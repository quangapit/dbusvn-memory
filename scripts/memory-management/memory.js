#!/usr/bin/env node
/*
 * memory.js — AI Memory & Self-Learning management tool.
 *
 * Operations on Markdown memory files under memory/ and knowledge/.
 * Entries are delimited by `### <title>` headings; each entry carries
 * date, source, confidence, category, and status metadata.
 *
 * Usage:
 *   node memory.js add <file> <title> "<body>" [--source X] [--confidence Y] [--category Z]
 *   node memory.js update <file> <title> "<body>"
 *   node memory.js search <query>
 *   node memory.js delete <file> <title>
 *   node memory.js merge <file> [--with <other>]
 *   node memory.js archive <file> <title>
 *   node memory.js review
 *   node memory.js scan [--json] [--strict]
 *   node memory.js redact <file> <title>
 *   node memory.js pack [file.json] [--project <name>] [--redact] [--no-downloads]
 *   node memory.js unpack <file.json> [--yes] [--prefer local|incoming] [--project <name>] [--redact]
 *   node memory.js sync [file.json] [--prefer local|incoming] [--project <name>] [--redact] [--dry-run]
 *   node memory.js verify <file> <title> [--on YYYY-MM-DD]
 *   node memory.js stale <dependency>
 *   node memory.js repair-metadata [--yes]
 *
 * Safety: delete/archive require explicit confirmation (--yes). Sensitive
 * patterns (tokens, keys, internal paths) are refused on add/update unless
 * --redact masks them or --force stores them as-is.
 */

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, basename, extname } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
/* One matcher for the CLI, the /search command and the plugin tool. */
import { cmdSearch } from "../dbusvn-commands.js";
import {
  createBackup,
  findSensitive,
  isArchived,
  listBackups,
  parseMeta,
  readAllEntries,
  redactSensitive,
  restoreBackup,
  safeEntryPath,
  verifyBackup,
  withLock,
  writeTextAtomic,
} from "../memory-core.js";
import { embedPendingAsync, recordUsage, syncIndex } from "../memory-index.js";
import {
  adaptiveReport,
  analyticsReport,
  distill,
  downloadsDir,
  exportBundle,
  graphReport,
  importBundle,
  integrityReport,
  latestDownloadsPack,
  packStore,
  unpackStore,
} from "../memory-ops.js";

/* The memory folders sit beside this script, so the CLI works from any cwd. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MEMORY_DIR = join(ROOT, "memory");
const KNOWLEDGE_DIR = join(ROOT, "knowledge");
const ARCHIVE_FILE = join(MEMORY_DIR, "ARCHIVE.md");

const ENTRY_DIRS = [MEMORY_DIR, KNOWLEDGE_DIR, join(ROOT, "learning")];

/* File arguments come from the agent's own command line, so keep every write
   inside the store: `add memory/../../x.md` must not escape, and a symlink
   cannot point outside either. */
function entryFile(arg) {
  try {
    return safeEntryPath(ROOT, arg);
  } catch (err) {
    die(err.message);
  }
}

/* A pasted token or local path in a record body outlives the session, so scan
   before writing: --redact masks the matches, --force stores placeholders. */
function sanitizeSensitive(text, label = "body") {
  const src = String(text ?? "");
  const findings = findSensitive(src);
  if (findings.length === 0) return src;
  const kinds = [...new Set(findings.map((f) => f.label))].join(", ");
  if (process.argv.includes("--redact")) {
    const cleaned = redactSensitive(src);
    console.log(
      `Redacted ${cleaned.findings.length} sensitive match(es) in ${label}: ${[...new Set(cleaned.findings)].join(", ")}`
    );
    return cleaned.text;
  }
  if (process.argv.includes("--force")) return src;
  die(
    `Refusing to store this ${label}: it contains ${findings.length} sensitive match(es) (${kinds}). Pass --redact to mask them before saving, or --force if they are placeholders.`
  );
}

const CONFIRM_PROMPT =
  "This is destructive. Type YES to confirm: ";

function die(message, code = 1) {
  console.error(`Error: ${message}`);
  process.exit(code);
}

function readText(file) {
  if (!existsSync(file)) return "";
  /* CRLF (git checkout on Windows) would hide every `### ` heading. */
  return readFileSync(file, "utf8").replace(/\r\n/g, "\n");
}

function writeText(file, text) {
  /* Temp file plus rename: an interrupted run leaves the old file intact. */
  writeTextAtomic(file, text);
}

/* Split a file's content into sections delimited by `### ` headings.
   Returns [{title, body, start, end}] where body excludes the heading line. */
function splitSections(text) {
  const lines = text.split("\n");
  const sections = [];
  let current = null;
  let bodyStart = 0;

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^###\s+(.+)$/);
    if (m) {
      if (current) {
        current.body = lines.slice(current.bodyStart, i).join("\n").trimEnd();
        sections.push(current);
      }
      current = { title: m[1].trim(), body: "", bodyStart: i + 1 };
    }
  }
  if (current) {
    current.body = lines.slice(current.bodyStart).join("\n").trimEnd();
    sections.push(current);
  }
  return sections;
}

function serializeEntry(title, body) {
  return `### ${title}\n${body}\n`;
}

function metadataBlock({ source, agent, confidence, category, date, tags, dependsOn, outcome }) {
  const lines = [];
  if (date) lines.push(`- date: ${date}`);
  if (source) lines.push(`- source: ${source}`);
  if (agent) lines.push(`- agent: ${agent}`);
  if (confidence) lines.push(`- confidence: ${confidence}`);
  if (category) lines.push(`- category: ${category}`);
  if (tags) lines.push(`- tags: ${tags}`);
  if (dependsOn) lines.push(`- depends-on: ${dependsOn}`);
  if (outcome) lines.push(`- outcome: ${outcome}`);
  lines.push("- status: active");
  return lines.join("\n");
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* The SQLite index follows Markdown writes; an index failure never breaks the CLI. */
function syncQuiet() {
  try {
    syncIndex(ROOT);
  } catch {}
}

function listMdFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => extname(f) === ".md")
    .map((f) => join(dir, f));
}

function findSection(sections, title) {
  const lower = title.toLowerCase();
  return sections.find((s) => s.title.toLowerCase() === lower);
}

async function confirm(prompt) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((res) =>
    rl.question(prompt, (a) => {
      rl.close();
      res(a);
    })
  );
  return answer.trim() === "YES";
}

function entriesInFile(file) {
  const text = readText(file);
  return { file, sections: splitSections(text), text };
}

/* ================================================================== */

/* `args.indexOf("--flag")` is -1 when the flag is absent, and -1 + 1 is 0, so
   the old code silently took the file path as source, confidence and category. */
function flagValue(args, name, fallback) {
  const at = args.indexOf(name);
  return at !== -1 && args[at + 1] ? args[at + 1] : fallback;
}

/* Flags that take a value, so the value is not mistaken for a positional file. */
const VALUE_FLAGS = new Set(["--project", "--prefer", "--min-confidence", "--agent", "--threshold", "--helped", "--note", "--on"]);
function positionals(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (VALUE_FLAGS.has(args[i])) {
      i++;
      continue;
    }
    if (String(args[i]).startsWith("--")) continue;
    out.push(args[i]);
  }
  return out;
}

/* The host stamps AGENT_ID at startup, so every record says which agent wrote
   it. A plain CLI run falls back to "cli". */
function defaultAgent() {
  try {
    const file = join(ROOT, "AGENT_ID");
    if (existsSync(file)) return readFileSync(file, "utf8").trim() || "cli";
  } catch {}
  return "cli";
}

/* A record whose source/confidence/category holds its own path was written by
   the flag bug above. */
const CORRUPT_VALUE = /^(?:memory|knowledge|learning)\/[A-Za-z0-9_.-]+\.md$/;

function categoryFor(file) {
  const name = basename(file);
  if (/LEARNED_RULES/.test(name)) return "rule";
  if (/DECISION_LOG/.test(name)) return "decision";
  if (/FIX_PLAYBOOK/.test(name)) return "technical";
  if (/TASK_HISTORY/.test(name)) return "task-history";
  if (/USER_PREFERENCES/.test(name)) return "preference";
  if (/USER_PROFILE/.test(name)) return "profile";
  if (/ARCHIVE/.test(name)) return "archive";
  if (/FEEDBACK_LOG|IMPROVEMENT_LOG|LEARNING_PROTOCOL/.test(name)) return "feedback";
  return "technical";
}

const command = process.argv[2];

if (!command) {
  die(
    "Usage: node memory.js <add|update|search|delete|merge|archive|review|verify|stale|repair-metadata|feedback|scan|redact|pack|unpack|sync|backup|backups|verify-backup|restore-backup|integrity|distill|graph|adaptive|export|import|analytics|index|embed> ...\n" +
      "Run `node memory.js` with no args for this help."
  );
}

switch (command) {
  case "add": {
    const [file, rawTitle, rawBody] = process.argv.slice(3);
    if (!file || !rawTitle || !rawBody) die("add requires: <file> <title> <body>");
    const title = sanitizeSensitive(rawTitle, "title");
    const body = sanitizeSensitive(rawBody, "body");
    if (/[\r\n]/.test(title)) die("add: the title must be one line");
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const args = process.argv.slice(3);
    const source = flagValue(args, "--source", "task");
    const agent = flagValue(args, "--agent", defaultAgent());
    const confidence = flagValue(args, "--confidence", "medium");
    const category = flagValue(args, "--category", "fact");
    const tags = flagValue(args, "--tags", "");
    const dependsOn = flagValue(args, "--depends-on", "");
    const outcome = flagValue(args, "--outcome", "");
    const date = today();

    withLock(ROOT, () => {
      const text = readText(fullPath);
      const entry = [
        "",
        `### ${title}`,
        metadataBlock({ source, agent, confidence, category, date, tags, dependsOn, outcome }),
        "",
        body,
        "",
      ].join("\n");

      writeText(fullPath, text.endsWith("\n") ? text + entry : text + "\n" + entry);
    });
    syncQuiet();
    console.log(`Added entry "${title}" to ${file}`);
    break;
  }

  case "update": {
    const [file, title, rawBody] = process.argv.slice(3);
    if (!file || !title || !rawBody) die("update requires: <file> <title> <body>");
    const body = sanitizeSensitive(rawBody, "body");
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const { sections, text } = entriesInFile(fullPath);
    const s = findSection(sections, title);
    if (!s) die(`Entry "${title}" not found in ${file}`);

    // Preserve original metadata, replace body after metadata block.
    const metaLines = [];
    const restLines = s.body.split("\n");
    let inMeta = true;
    let bodyStart = 0;
    for (let i = 0; i < restLines.length; i++) {
      if (inMeta && restLines[i].match(/^- /)) {
        metaLines.push(restLines[i]);
        bodyStart = i + 1;
      } else {
        inMeta = false;
      }
    }
    const newBody = [...metaLines, "", body, ""].join("\n");

    const before = text.slice(0, s.bodyStart === undefined ? 0 : 0);
    // Reconstruct: everything before this section's title line.
    const lines = text.split("\n");
    let titleLineIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].match(new RegExp(`^###\\s+${title.replace(/[.*+?^${}()|[\]\\\\]/g, "\\$&")}$`, "i"))) {
        titleLineIndex = i;
        break;
      }
    }
    if (titleLineIndex === -1) die(`Could not locate title line for "${title}"`);

    // Find end of this section: next `### ` or EOF.
    let endIndex = lines.length;
    for (let i = titleLineIndex + 1; i < lines.length; i++) {
      if (/^###\s/.test(lines[i])) { endIndex = i; break; }
    }

    const head = lines.slice(0, titleLineIndex).join("\n");
    const tail = lines.slice(endIndex).join("\n");
    const newText = [head, `### ${title}`, newBody, tail]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");

    withLock(ROOT, () => writeText(fullPath, newText));
    syncQuiet();
    console.log(`Updated entry "${title}" in ${file}`);
    break;
  }

  case "search": {
    const query = process.argv[3];
    if (!query) die("search requires: <query>");
    const { output } = await cmdSearch(ROOT, query, 20, 8000);
    console.log(output);
    break;
  }

  case "delete": {
    const [file, title] = process.argv.slice(3);
    const yes = process.argv.includes("--yes");
    if (!file || !title) die("delete requires: <file> <title>");
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const { sections, text } = entriesInFile(fullPath);
    const s = findSection(sections, title);
    if (!s) die(`Entry "${title}" not found in ${file}`);

    if (!yes) {
      const ok = await confirm(CONFIRM_PROMPT);
      if (!ok) { console.log("Aborted."); break; }
    }

    const lines = text.split("\n");
    let titleLineIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].match(new RegExp(`^###\\s+${title.replace(/[.*+?^${}()|[\]\\\\]/g, "\\$&")}$`, "i"))) {
        titleLineIndex = i;
        break;
      }
    }
    if (titleLineIndex === -1) die(`Could not locate title line for "${title}"`);
    let endIndex = lines.length;
    for (let i = titleLineIndex + 1; i < lines.length; i++) {
      if (/^###\s/.test(lines[i])) { endIndex = i; break; }
    }

    // Remove the section and surrounding blank lines.
    const before = lines.slice(0, titleLineIndex);
    const after = lines.slice(endIndex);
    while (before.length && before[before.length - 1].trim() === "") before.pop();
    while (after.length && after[0].trim() === "") after.shift();
    const newText = [...before, "", ...after].join("\n").replace(/\n{3,}/g, "\n\n");
    withLock(ROOT, () => {
      createBackup(ROOT, "delete");
      writeText(fullPath, newText);
    });
    syncQuiet();
    console.log(`Deleted entry "${title}" from ${file} (backup saved)`);
    break;
  }

  case "archive": {
    const [file, title] = process.argv.slice(3);
    const yes = process.argv.includes("--yes");
    if (!file || !title) die("archive requires: <file> <title>");
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const { sections, text } = entriesInFile(fullPath);
    const s = findSection(sections, title);
    if (!s) die(`Entry "${title}" not found in ${file}`);

    if (!yes) {
      const ok = await confirm(CONFIRM_PROMPT);
      if (!ok) { console.log("Aborted."); break; }
    }

    // Append to ARCHIVE.md with archive metadata.
    withLock(ROOT, () => {
      createBackup(ROOT, "archive");
      const archiveText = readText(ARCHIVE_FILE);
      const archiveEntry = [
        "",
        `### ${title} (archived ${today()})`,
        `- Original location: ${file}`,
        `- Reason: archived via memory-management script`,
        `- Original body:`,
        s.body.replace(/^/gm, "    "),
        "",
      ].join("\n");
      writeText(ARCHIVE_FILE, archiveText.endsWith("\n") ? archiveText + archiveEntry : archiveText + "\n" + archiveEntry);
    });

    // Remove from source.
    const lines = text.split("\n");
    let titleLineIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].match(new RegExp(`^###\\s+${title.replace(/[.*+?^${}()|[\]\\\\]/g, "\\$&")}$`, "i"))) {
        titleLineIndex = i;
        break;
      }
    }
    let endIndex = lines.length;
    for (let i = titleLineIndex + 1; i < lines.length; i++) {
      if (/^###\s/.test(lines[i])) { endIndex = i; break; }
    }
    const before = lines.slice(0, titleLineIndex);
    const after = lines.slice(endIndex);
    while (before.length && before[before.length - 1].trim() === "") before.pop();
    while (after.length && after[0].trim() === "") after.shift();
    const newText = [...before, "", ...after].join("\n").replace(/\n{3,}/g, "\n\n");
    withLock(ROOT, () => writeText(fullPath, newText));
    syncQuiet();
    console.log(`Archived entry "${title}" from ${file} to ARCHIVE.md`);
    break;
  }

  case "merge": {
    const [file] = process.argv.slice(3);
    const otherArg = process.argv.indexOf("--with");
    const other = otherArg !== -1 ? process.argv[otherArg + 1] : null;
    if (!file) die("merge requires: <file> [--with <other>]");
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const { sections } = entriesInFile(fullPath);

    // Report duplicate titles within the file.
    const seen = {};
    const dups = [];
    for (const s of sections) {
      const key = s.title.toLowerCase();
      if (seen[key]) dups.push([seen[key], s.title]);
      else seen[key] = s.title;
    }

    console.log(`Potential duplicates in ${file}:`);
    if (dups.length === 0) console.log("  (none)");
    for (const [a, b] of dups) console.log(`  - "${a}" vs "${b}"`);

    if (other) {
      const otherPath = entryFile(other);
      if (!existsSync(otherPath)) die(`File not found: ${otherPath}`);
      const { sections: os } = entriesInFile(otherPath);
      const titlesA = new Set(sections.map((s) => s.title.toLowerCase()));
      const cross = [];
      for (const s of os) {
        if (titlesA.has(s.title.toLowerCase())) cross.push(s.title);
      }
      console.log(`\nCross-file duplicates with ${other}:`);
      if (cross.length === 0) console.log("  (none)");
      for (const t of cross) console.log(`  - "${t}"`);
    }
    console.log("\nMerge manually: keep one entry, archive the other(s) with `archive`.");
    break;
  }

  /* Title line index and the line where the next section starts. */
function sectionRange(lines, title) {
  const lower = title.trim().toLowerCase();
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].match(/^###\s+/) && lines[i].slice(4).trim().toLowerCase() === lower) {
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^###\s/.test(lines[j])) {
          end = j;
          break;
        }
      }
      return { start: i, end };
    }
  }
  return null;
}

case "verify": {
    const [file, title] = process.argv.slice(3);
    if (!file || !title) die("verify requires: <file> <title> [--on YYYY-MM-DD]");
    const on = flagValue(process.argv.slice(3), "--on", today());
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const lines = readText(fullPath).split("\n");
    const range = sectionRange(lines, title);
    if (!range) die(`Entry "${title}" not found in ${file}`);
    let stamped = false;
    for (let i = range.start + 1; i < range.end; i++) {
      if (/^- verified-on:/.test(lines[i])) {
        lines[i] = `- verified-on: ${on}`;
        stamped = true;
      } else if (/^- status: review\s*$/.test(lines[i])) {
        lines[i] = "- status: active";
      }
    }
    if (!stamped) {
      let at = range.start + 1;
      for (let i = range.start + 1; i < range.end; i++) if (/^- /.test(lines[i])) at = i + 1;
      lines.splice(at, 0, `- verified-on: ${on}`);
    }
    withLock(ROOT, () => writeText(fullPath, lines.join("\n")));
    syncQuiet();
    console.log(`Verified "${title}" in ${file} as of ${on}`);
    break;
  }

  case "stale": {
    const dep = process.argv[3];
    if (!dep) die("stale requires: <dependency>, e.g. react@18");
    const needle = dep.toLowerCase();
    let changed = 0;
    for (const dir of ENTRY_DIRS) {
      for (const file of listMdFiles(dir)) {
        const text = readText(file);
        const lines = text.split("\n");
        let touched = false;
        for (const s of splitSections(text)) {
          const on = /^- depends-on:\s*(.*)$/m.exec(s.body);
          if (!on || !on[1].toLowerCase().includes(needle)) continue;
          const range = sectionRange(lines, s.title);
          if (!range) continue;
          let hadStatus = false;
          for (let i = range.start + 1; i < range.end; i++) {
            if (/^- status:/.test(lines[i])) {
              lines[i] = "- status: review";
              hadStatus = true;
            }
          }
          if (!hadStatus) {
            let at = range.start + 1;
            for (let i = range.start + 1; i < range.end; i++) if (/^- /.test(lines[i])) at = i + 1;
            lines.splice(at, 0, "- status: review");
          }
          changed++;
          touched = true;
          console.log(`- ${s.title} (${basename(dir)}/${basename(file)})`);
        }
        if (touched) withLock(ROOT, () => writeText(file, lines.join("\n")));
      }
    }
    syncQuiet();
    console.log(`\n${changed} record(s) marked review for ${dep}.`);
    break;
  }

  case "repair-metadata": {
    const yes = process.argv.includes("--yes");
    let files = 0;
    let lines = 0;
    for (const dir of ENTRY_DIRS) {
      for (const file of listMdFiles(dir)) {
        const rel = `${basename(dir)}/${basename(file)}`;
        const out = [];
        let changed = 0;
        for (const line of readText(file).split("\n")) {
          const m = line.match(/^- (source|confidence|category): (.*)$/);
          if (!m || m[2].trim() !== rel) {
            out.push(line);
            continue;
          }
          changed++;
          const value = m[1] === "source" ? "task" : m[1] === "confidence" ? "medium" : categoryFor(file);
          out.push(`- ${m[1]}: ${value}`);
        }
        if (!changed) continue;
        files++;
        lines += changed;
        console.log(`${yes ? "fixed" : "would fix"} ${rel}: ${changed} line(s)`);
        if (yes) withLock(ROOT, () => writeText(file, out.join("\n")));
      }
    }
    if (yes) syncQuiet();
    console.log(`\n${lines} metadata line(s) in ${files} file(s).`);
    if (!yes && lines) console.log("Run again with --yes to repair.");
    break;
  }

  case "review": {
    /* Active records across memory/, knowledge/ and learning/; templates and
       archived/superseded copies are not part of the review queue. */
    const entries = readAllEntries(ROOT).filter((e) => !isArchived(e));
    const where = (e) => `${basename(dirname(e.filePath))}/${basename(e.filePath)}`;
    const byTitle = new Map();
    for (const e of entries) {
      const key = e.title.trim().toLowerCase();
      if (!byTitle.has(key)) byTitle.set(key, []);
      byTitle.get(key).push(e);
    }
    const dups = [...byTitle.values()].filter((g) => g.length > 1);
    const conflicts = [];
    const conflictSeen = new Set();
    for (const e of entries) {
      const meta = parseMeta(e.body);
      const links = [];
      if (meta.supersedes) links.push(...String(meta.supersedes).split(";"));
      if (meta["superseded-by"]) links.push(...String(meta["superseded-by"]).split(";"));
      if (meta.merges) links.push(...String(meta.merges).split(";"));
      for (const raw of links) {
        const target = raw.trim().toLowerCase();
        if (!target) continue;
        for (const other of byTitle.get(target) || []) {
          if (other === e) continue;
          const key = [e.title.toLowerCase(), other.title.toLowerCase()].sort().join("\u0000");
          if (conflictSeen.has(key)) continue;
          conflictSeen.add(key);
          conflicts.push([e, other]);
        }
      }
    }
    const reviewFlag = entries.filter((e) => parseMeta(e.body).status === "review");
    const low = entries.filter((e) => parseMeta(e.body).confidence === "low");

    console.log("Memory review — duplicates, conflicts, review flags and low-confidence entries:\n");
    console.log("Duplicate active titles:");
    if (dups.length === 0) console.log("  (none)");
    for (const g of dups) console.log(`  - "${g[0].title}": ${g.map(where).join(" vs ")}`);

    console.log("\nActive conflicts (supersedes / merges links pointing at another active entry):");
    if (conflicts.length === 0) console.log("  (none)");
    for (const [a, b] of conflicts) console.log(`  - "${a.title}" (${where(a)}) <-> "${b.title}" (${where(b)})`);

    console.log("\nMarked status: review:");
    if (reviewFlag.length === 0) console.log("  (none)");
    for (const e of reviewFlag) console.log(`  - "${e.title}" (${where(e)})`);

    console.log("\nLow-confidence entries (treat as assumptions):");
    if (low.length === 0) console.log("  (none)");
    for (const e of low) console.log(`  - "${e.title}" (${where(e)})`);

    console.log("\nTotal active entries scanned:", entries.length);
    break;
  }

  case "feedback": {
    const [file, title] = process.argv.slice(3);
    const helpedArg = flagValue(process.argv.slice(3), "--helped", "");
    const note = flagValue(process.argv.slice(3), "--note", "");
    if (!file || !title || !helpedArg) die("feedback requires: <file> <title> --helped yes|no [--note <text>]");
    const helped = /^(yes|true|1|helped)$/i.test(helpedArg);
    const value = helped ? "helped" : "not-helpful";
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const lines = readText(fullPath).split("\n");
    const range = sectionRange(lines, title);
    if (!range) die(`Entry "${title}" not found in ${file}`);
    withLock(ROOT, () => {
      let had = false;
      for (let i = range.start + 1; i < range.end; i++) {
        if (/^- feedback:/i.test(lines[i])) {
          lines[i] = `- feedback: ${value}`;
          had = true;
        }
      }
      if (!had) {
        let at = range.start + 1;
        for (let i = range.start + 1; i < range.end; i++) if (/^- /.test(lines[i])) at = i + 1;
        lines.splice(at, 0, `- feedback: ${value}`);
        range.end++;
      }
      if (note) lines.splice(range.end, 0, `Feedback note: ${note}`);
      writeText(fullPath, lines.join("\n"));
    });
    recordUsage(ROOT, [title], helped ? "helpful" : "unhelpful");
    syncQuiet();
    console.log(`Recorded feedback for "${title}" in ${file}: ${value}`);
    break;
  }

  case "backup": {
    const label = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : "manual";
    const result = withLock(ROOT, () => createBackup(ROOT, label));
    console.log(`Backup ${result.id}: ${result.count} active record(s), ${result.files} file(s).`);
    console.log(`Stored at ${result.dir}`);
    break;
  }

  case "backups": {
    const list = listBackups(ROOT);
    if (!list.length) {
      console.log("No backups yet. Run `node memory.js backup [label]`.");
      break;
    }
    for (const b of list) {
      console.log(`${b.id}  |  ${b.count} records  |  ${b.created || "unknown"}  |  ${b.label || ""}`);
    }
    break;
  }

  case "verify-backup": {
    const id = process.argv[3];
    if (!id) die("verify-backup requires: <backup-id>");
    const result = verifyBackup(ROOT, id);
    console.log(result.ok ? `Backup ${id}: OK` : `Backup ${id}: ${result.issues.length} issue(s)`);
    for (const issue of result.issues) console.log(`  - ${issue}`);
    if (!result.ok) process.exitCode = 1;
    break;
  }

  case "restore-backup": {
    const id = process.argv[3];
    if (!id) die("restore-backup requires: <backup-id> --yes");
    if (!process.argv.includes("--yes")) die("restore-backup replaces current records; pass --yes after verifying with verify-backup.");
    const result = withLock(ROOT, () => {
      const check = verifyBackup(ROOT, id);
      if (!check.ok) return check;
      createBackup(ROOT, "pre-restore");
      return restoreBackup(ROOT, id);
    });
    if (!result.ok) {
      for (const issue of result.issues) console.error(`  - ${issue}`);
      die(`Backup ${id} failed verification; nothing restored.`);
    }
    syncIndex(ROOT, { force: true });
    console.log(`Restored backup ${id} (${result.manifest?.count ?? "?"} records). Previous state saved as a pre-restore backup.`);
    break;
  }

  case "scan": {
    const entries = readAllEntries(ROOT);
    const findings = [];
    for (const e of entries) {
      const hits = findSensitive(`${e.title}\n${e.body}`);
      if (!hits.length) continue;
      findings.push({
        title: e.title,
        file: `${basename(dirname(e.filePath))}/${basename(e.filePath)}`,
        kinds: [...new Set(hits.map((h) => h.label))],
        count: hits.length,
      });
    }
    const meta = { entriesScanned: entries.length, flagged: findings.length, findings };
    if (process.argv.includes("--json")) {
      console.log(JSON.stringify(meta, null, 2));
      if (process.argv.includes("--strict") && findings.length) process.exitCode = 1;
      break;
    }
    console.log(`Sensitive scan: ${findings.length} record(s) with findings across ${entries.length} record(s).\n`);
    if (!findings.length) console.log("  (none)");
    for (const f of findings) {
      console.log(`  - "${f.title}" (${f.file}) — ${f.kinds.join(", ")} (${f.count} match(es))`);
      console.log(`    redact: node memory.js redact ${f.file} "${f.title}"`);
      console.log(`    delete: node memory.js delete ${f.file} "${f.title}" --yes`);
    }
    if (process.argv.includes("--strict") && findings.length) process.exitCode = 1;
    break;
  }

  case "redact": {
    const [file, title] = process.argv.slice(3).filter((a) => !a.startsWith("--"));
    if (!file || !title) die("redact requires: <file> <title>");
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const lines = readText(fullPath).split("\n");
    const range = sectionRange(lines, title);
    if (!range) die(`Entry "${title}" not found in ${file}`);
    const bodyText = lines.slice(range.start + 1, range.end).join("\n");
    const titleResult = redactSensitive(title);
    const bodyResult = redactSensitive(bodyText);
    const total = titleResult.findings.length + bodyResult.findings.length;
    if (!total) {
      console.log(`No sensitive patterns found in "${title}" (${file}).`);
      break;
    }
    withLock(ROOT, () => {
      createBackup(ROOT, "redact");
      lines[range.start] = `### ${titleResult.text}`;
      lines.splice(range.start + 1, range.end - range.start - 1, ...bodyResult.text.split("\n"));
      writeText(fullPath, lines.join("\n"));
    });
    syncQuiet();
    const kinds = [...new Set([...titleResult.findings, ...bodyResult.findings])].join(", ");
    console.log(`Redacted ${total} sensitive match(es) in "${titleResult.text}" (${file}): ${kinds}. Backup saved.`);
    break;
  }

  case "pack": {
    const args = process.argv.slice(3);
    const outPath = positionals(args)[0] || "";
    const project = flagValue(args, "--project", null);
    const result = packStore(ROOT, outPath, {
      project,
      redact: args.includes("--redact"),
      downloads: !args.includes("--no-downloads"),
    });
    console.log(result.output);
    break;
  }

  case "sync": {
    const args = process.argv.slice(3);
    const explicit = positionals(args)[0] || "";
    let inPath = explicit ? explicit : latestDownloadsPack();
    if (!inPath) {
      die(
        `No dbusvn-pack-*.json found in ${downloadsDir()}. Run pack on the other machine, copy the file there, or pass a path: memory.js sync <file.json>`
      );
    }
    const prefer = flagValue(args, "--prefer", "local");
    const project = flagValue(args, "--project", null);
    const result = unpackStore(ROOT, inPath, {
      yes: !args.includes("--dry-run"),
      prefer,
      project,
      redact: args.includes("--redact"),
    });
    console.log(result.output);
    break;
  }

  case "unpack": {
    const args = process.argv.slice(3);
    const inPath = positionals(args)[0] || "";
    const prefer = flagValue(args, "--prefer", "local");
    const project = flagValue(args, "--project", null);
    const result = unpackStore(ROOT, inPath, {
      yes: args.includes("--yes"),
      prefer,
      project,
      redact: args.includes("--redact"),
    });
    console.log(result.output);
    break;
  }

  case "integrity": {
    const report = integrityReport(ROOT);
    console.log(report.output);
    if (!report.metadata.ok) process.exitCode = 1;
    break;
  }

  case "distill": {
    const dryRun = !process.argv.includes("--yes");
    const file = flagValue(process.argv.slice(3), "--file", null);
    const threshold = Number(flagValue(process.argv.slice(3), "--threshold", 0.35)) || 0.35;
    const result = distill(ROOT, { dryRun, file, threshold });
    console.log(result.output);
    break;
  }

  case "graph": {
    const args = process.argv.slice(3).filter((a) => !a.startsWith("--"));
    const title = args.join(" ");
    const result = graphReport(ROOT, title);
    console.log(process.argv.includes("--json") ? JSON.stringify(result.metadata, null, 2) : result.output);
    break;
  }

  case "adaptive": {
    const result = adaptiveReport(ROOT);
    console.log(process.argv.includes("--json") ? JSON.stringify(result.metadata, null, 2) : result.output);
    break;
  }

  case "export": {
    const args = process.argv.slice(3);
    const outPath = positionals(args)[0] || "";
    const minConfidence = flagValue(args, "--min-confidence", "medium");
    const agent = flagValue(args, "--agent", null);
    const result = exportBundle(ROOT, outPath, { minConfidence, agent });
    console.log(result.output);
    break;
  }

  case "import": {
    const args = process.argv.slice(3);
    const inPath = positionals(args)[0] || "";
    const result = importBundle(ROOT, inPath, { yes: args.includes("--yes") });
    console.log(result.output);
    break;
  }

  case "analytics": {
    const result = analyticsReport(ROOT);
    console.log(process.argv.includes("--json") ? JSON.stringify(result.metadata, null, 2) : result.output);
    break;
  }

  case "index": {
    const force = process.argv.includes("--force") || process.argv.includes("--rebuild");
    const result = syncIndex(ROOT, { force });
    console.log(
      result.available
        ? `Index synced (${result.engine}): ${result.entries} entries, ${result.reindexed} file(s) reindexed in ${result.durationMs}ms.`
        : `SQLite index unavailable (${result.error || "node:sqlite missing"}); Markdown search still works.`
    );
    break;
  }

  case "embed": {
    const result = await embedPendingAsync(ROOT);
    console.log(`Embeddings (${result.provider}): ${result.embedded} vector(s) updated${result.error ? ` (${result.error})` : ""}.`);
    break;
  }

  default:
    die(`Unknown command: ${command}`);
}

