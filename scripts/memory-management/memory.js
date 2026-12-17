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
 *   node memory.js verify <file> <title> [--on YYYY-MM-DD]
 *   node memory.js stale <dependency>
 *   node memory.js repair-metadata [--yes]
 *
 * Safety: delete/archive require explicit confirmation (--yes).
 */

import { readFileSync, writeFileSync, renameSync, existsSync, readdirSync } from "node:fs";
import { join, basename, extname, resolve, sep } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
/* One matcher for the CLI, the /search command and the plugin tool. */
import { cmdSearch } from "../dbusvn-commands.js";

/* The memory folders sit beside this script, so the CLI works from any cwd. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MEMORY_DIR = join(ROOT, "memory");
const KNOWLEDGE_DIR = join(ROOT, "knowledge");
const ARCHIVE_FILE = join(MEMORY_DIR, "ARCHIVE.md");

const ENTRY_DIRS = [MEMORY_DIR, KNOWLEDGE_DIR, join(ROOT, "learning")];

/* File arguments come from the agent's own command line, so keep every write
   inside the store: `add memory/../../x.md` must not escape. */
function entryFile(arg) {
  const full = resolve(ROOT, arg);
  if (!ENTRY_DIRS.some((dir) => full === dir || full.startsWith(dir + sep))) {
    die(`Refusing to touch ${arg}: records live in memory/, knowledge/ or learning/.`);
  }
  return full;
}

/* A pasted token in a record body outlives the session, so refuse the patterns
   that are never a legitimate memory. --force is the escape hatch for samples. */
const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/, "API token"],
  [/(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*\S{12,}/i, "key/value secret"],
];

function assertNoSecret(body) {
  if (process.argv.includes("--force")) return;
  for (const [pattern, label] of SECRET_PATTERNS) {
    if (pattern.test(body)) {
      die(`Refusing to store this body: it looks like a ${label}. Remove it, or pass --force if it is a placeholder.`);
    }
  }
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
  const temp = `${file}.tmp`;
  writeFileSync(temp, text, "utf8");
  renameSync(temp, file);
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

function metadataBlock({ source, agent, confidence, category, date }) {
  const lines = [];
  if (date) lines.push(`- date: ${date}`);
  if (source) lines.push(`- source: ${source}`);
  if (agent) lines.push(`- agent: ${agent}`);
  if (confidence) lines.push(`- confidence: ${confidence}`);
  if (category) lines.push(`- category: ${category}`);
  lines.push("- status: active");
  return lines.join("\n");
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
    "Usage: node memory.js <add|update|search|delete|merge|archive|review|verify|stale|repair-metadata> ...\n" +
      "Run `node memory.js` with no args for this help."
  );
}

switch (command) {
  case "add": {
    const [file, title, body] = process.argv.slice(3);
    if (!file || !title || !body) die("add requires: <file> <title> <body>");
    assertNoSecret(body);
    const fullPath = entryFile(file);
    if (!existsSync(fullPath)) die(`File not found: ${fullPath}`);
    const args = process.argv.slice(3);
    const source = flagValue(args, "--source", "task");
    const agent = flagValue(args, "--agent", defaultAgent());
    const confidence = flagValue(args, "--confidence", "medium");
    const category = flagValue(args, "--category", "fact");
    const date = today();

    const text = readText(fullPath);
    const entry = [
      "",
      `### ${title}`,
      metadataBlock({ source, agent, confidence, category, date }),
      "",
      body,
      "",
    ].join("\n");

    writeText(fullPath, text.endsWith("\n") ? text + entry : text + "\n" + entry);
    console.log(`Added entry "${title}" to ${file}`);
    break;
  }

  case "update": {
    const [file, title, body] = process.argv.slice(3);
    if (!file || !title || !body) die("update requires: <file> <title> <body>");
    assertNoSecret(body);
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

    writeText(fullPath, newText);
    console.log(`Updated entry "${title}" in ${file}`);
    break;
  }

  case "search": {
    const query = process.argv[3];
    if (!query) die("search requires: <query>");
    const { output } = cmdSearch(ROOT, query, 20, 8000);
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
    writeText(fullPath, newText);
    console.log(`Deleted entry "${title}" from ${file}`);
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
    writeText(fullPath, newText);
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
    writeText(fullPath, lines.join("\n"));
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
        if (touched) writeText(file, lines.join("\n"));
      }
    }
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
        if (yes) writeText(file, out.join("\n"));
      }
    }
    console.log(`\n${lines} metadata line(s) in ${files} file(s).`);
    if (!yes && lines) console.log("Run again with --yes to repair.");
    break;
  }

  case "review": {
    console.log("Memory review — duplicates, conflicts, and low-confidence entries:\n");
    const all = [];
    for (const dir of [MEMORY_DIR, KNOWLEDGE_DIR]) {
      for (const file of listMdFiles(dir)) {
        const { sections } = entriesInFile(file);
        for (const s of sections) all.push({ file: basename(file), title: s.title, body: s.body });
      }
    }

    // Duplicate titles across all files.
    const seen = {};
    const dups = [];
    for (const e of all) {
      const key = e.title.toLowerCase();
      if (seen[key]) dups.push([seen[key], e]);
      else seen[key] = e;
    }
    console.log("Duplicate titles:");
    if (dups.length === 0) console.log("  (none)");
    for (const [a, b] of dups)
      console.log(`  - "${a.title}" (${a.file}) vs "${b.title}" (${b.file})`);

    // Low-confidence entries.
    const low = all.filter((e) => /- confidence: low/.test(e.body));
    console.log("\nLow-confidence entries (treat as assumptions):");
    if (low.length === 0) console.log("  (none)");
    for (const e of low) console.log(`  - "${e.title}" (${e.file})`);

    console.log("\nTotal entries scanned:", all.length);
    break;
  }

  default:
    die(`Unknown command: ${command}`);
}

