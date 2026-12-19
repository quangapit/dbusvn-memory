// memory-ops.js — higher-level features built on memory-core/index:
// distillation, knowledge graph lookup, adaptive scoring, cross-agent
// export/import, integrity checks and analytics formatting.
import { existsSync, lstatSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  ENTRY_DIRS,
  META_LINE,
  createBackup,
  detectSecret,
  detectStale,
  entryImportance,
  isArchived,
  isTemplateSection,
  listMdFiles,
  parseMeta,
  readAllEntries,
  readText,
  sectionRange,
  sha256,
  splitSections,
  tokenize,
  withLock,
  writeTextAtomic,
} from "./memory-core.js";
import {
  analytics,
  graphNeighbors,
  indexIntegrity,
  syncIndex,
  usageMap,
} from "./memory-index.js";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const relPath = (root, file) => relative(root, file).replace(/\\/g, "/");

/* Replace one `### title` section body in a Markdown file, atomically. */
function replaceSection(file, title, newBody) {
  const lines = readText(file).split("\n");
  const range = sectionRange(lines, title);
  if (!range) return false;
  const block = [`### ${title}`, ...String(newBody).replace(/\n+$/, "").split("\n")];
  if (range.end < lines.length) block.push("");
  const out = [...lines.slice(0, range.start), ...block, ...lines.slice(range.end)];
  writeTextAtomic(file, out.join("\n"));
  return true;
}

/* Content lines of a body: metadata lines removed, indentation kept so code
   blocks survive distillation. */
function contentLinesRaw(body) {
  return String(body)
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      return trimmed !== "" && !META_LINE.test(trimmed);
    });
}

function unionTags(metas) {
  const tags = new Set();
  for (const m of metas) {
    for (const part of String(m.tags || "").split(/[;,]/)) {
      const t = part.trim();
      if (t) tags.add(t);
    }
  }
  return [...tags].join(", ");
}

/* ================================================================== */
/* Knowledge Distillation                                             */
/* ================================================================== */

export function distill(root, { dryRun = true, file = null, threshold = 0.35 } = {}) {
  const entries = readAllEntries(root).filter((e) => !isArchived(e) && !isTemplateSection(e.title));
  const pool = file ? entries.filter((e) => relPath(root, e.filePath) === file.replace(/\\/g, "/")) : entries;

  const docs = pool.map((e) => {
    const content = contentLinesRaw(e.body).join("\n");
    return {
      entry: e,
      titleKey: e.title.trim().toLowerCase(),
      tokens: new Set(tokenize(`${e.title} ${content}`)),
      lines: contentLinesRaw(e.body),
    };
  });

  const parent = docs.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      if (docs[i].titleKey === docs[j].titleKey) {
        union(i, j);
        continue;
      }
      const a = docs[i].tokens;
      const b = docs[j].tokens;
      if (!a.size || !b.size) continue;
      let common = 0;
      for (const t of a) if (b.has(t)) common++;
      const jaccard = common / (a.size + b.size - common);
      if (jaccard >= threshold) union(i, j);
    }
  }

  const groups = new Map();
  docs.forEach((d, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(d);
  });

  const clusters = [...groups.values()].filter((g) => g.length > 1);
  if (!clusters.length) {
    return {
      output: "Distillation: no duplicate or near-duplicate clusters found.",
      metadata: { dryRun, clusters: 0, merged: 0, superseded: 0 },
    };
  }

  const plans = [];
  for (const group of clusters) {
    const sorted = [...group].sort((a, b) => b.lines.length - a.lines.length || a.entry.title.localeCompare(b.entry.title));
    const base = sorted[0];
    const others = sorted.slice(1);
    const seen = new Set();
    const mergedLines = [];
    for (const item of sorted) {
      for (const line of item.lines) {
        const key = line.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        mergedLines.push(line);
      }
    }
    const metas = sorted.map((s) => parseMeta(s.entry.body));
    const ranks = { low: 0, medium: 1, high: 2 };
    const weakest = metas
      .map((m) => m.confidence || "medium")
      .sort((a, b) => (ranks[a] ?? 1) - (ranks[b] ?? 1))[0];
    const baseMeta = metas[0];
    const metaLines = [
      `- date: ${baseMeta.date || today()}`,
      "- source: distilled",
      `- agent: ${baseMeta.agent || "cli"}`,
      `- confidence: ${weakest}`,
      `- category: ${baseMeta.category || "fact"}`,
    ];
    const tags = unionTags(metas);
    if (tags) metaLines.push(`- tags: ${tags}`);
    if (baseMeta["depends-on"]) metaLines.push(`- depends-on: ${baseMeta["depends-on"]}`);
    metaLines.push(`- merges: ${others.map((o) => o.entry.title).join("; ")}`);
    metaLines.push("- status: active");
    const mergedBody = `${metaLines.join("\n")}\n\n${mergedLines.join("\n")}`;
    const beforeChars = sorted.reduce((s, x) => s + x.entry.body.length, 0);
    plans.push({
      base,
      others,
      mergedTitle: base.entry.title,
      mergedBody,
      beforeChars,
      afterChars: mergedBody.length,
    });
  }

  const lines = [];
  let totalMerged = 0;
  let totalSuperseded = 0;
  for (const plan of plans) {
    totalMerged++;
    totalSuperseded += plan.others.length;
    const ratio = plan.beforeChars ? Math.round((1 - plan.afterChars / plan.beforeChars) * 100) : 0;
    lines.push(`Cluster: ${plan.base.entry.title} (${relPath(root, plan.base.entry.filePath)})`);
    for (const other of plan.others) {
      lines.push(`  - merges: ${other.entry.title} (${relPath(root, other.entry.filePath)})`);
    }
    lines.push(`  - characters: ${plan.beforeChars} -> ${plan.afterChars} (${ratio}% smaller)`);
    if (dryRun) {
      lines.push("  - preview:");
      for (const l of plan.mergedBody.split("\n")) lines.push(`      ${l}`);
    }
  }

  if (!dryRun) {
    withLock(root, () => {
      createBackup(root, "distill");
      for (const plan of plans) {
        const baseFile = plan.base.entry.filePath;
        replaceSection(baseFile, plan.base.entry.title, plan.mergedBody);
        for (const other of plan.others) {
          const file = other.entry.filePath;
          const linesOfFile = readText(file).split("\n");
          const range = sectionRange(linesOfFile, other.entry.title);
          if (!range) continue;
          let body = linesOfFile.slice(range.start + 1, range.end).join("\n");
          if (/^- status:/m.test(body)) body = body.replace(/^- status:.*$/m, "- status: superseded");
          else body = `- status: superseded\n${body}`;
          if (!/^- superseded-by:/m.test(body)) {
            if (/^- status:/m.test(body)) body = body.replace(/^(- status:.*)$/m, `$1\n- superseded-by: ${plan.mergedTitle}`);
            else body = `- superseded-by: ${plan.mergedTitle}\n${body}`;
          }
          replaceSection(file, other.entry.title, body);
        }
      }
    });
    syncIndex(root);
  }

  const head = dryRun
    ? `Distillation preview: ${plans.length} cluster(s), ${totalSuperseded} record(s) to supersede.`
    : `Distilled ${plans.length} cluster(s); ${totalSuperseded} record(s) marked superseded. Backup saved under backups/.`;
  return {
    output: [head, ...lines].join("\n"),
    metadata: { dryRun, clusters: plans.length, merged: totalMerged, superseded: totalSuperseded, backup: !dryRun },
  };
}

/* ================================================================== */
/* Knowledge Graph                                                    */
/* ================================================================== */

export function graphReport(root, title) {
  if (!title) throw new Error("graph needs a record title");
  const entries = readAllEntries(root);
  const target = entries.find((e) => e.title.trim().toLowerCase() === title.trim().toLowerCase());
  let neighbors = graphNeighbors(root, title);
  if (!neighbors) {
    neighbors = [];
    if (target) {
      const meta = parseMeta(target.body);
      for (const f of ["supersedes", "superseded-by", "relates-to", "links"]) {
        if (meta[f]) neighbors.push({ other: meta[f], type: f });
      }
    }
  }
  const lines = [];
  lines.push(`Graph: ${target ? target.title : title}${target ? ` (${relPath(root, target.filePath)})` : " (not found as a record)"}`);
  if (!neighbors.length) lines.push("  (no relationships)");
  for (const n of neighbors) lines.push(`  - [${n.type}] ${n.other}`);
  return { output: lines.join("\n"), metadata: { title, found: Boolean(target), neighbors: neighbors.length, edges: neighbors } };
}

/* ================================================================== */
/* Adaptive Memory                                                    */
/* ================================================================== */

export function adaptiveReport(root) {
  syncIndex(root);
  const entries = readAllEntries(root).filter((e) => !isArchived(e) && !isTemplateSection(e.title));
  const usage = usageMap(root);
  const scored = entries
    .map((e) => ({
      title: e.title,
      file: relPath(root, e.filePath),
      importance: entryImportance(e, usage[e.title.toLowerCase()] || usage[e.title] || {}),
      meta: parseMeta(e.body),
    }))
    .sort((a, b) => a.importance - b.importance || a.title.localeCompare(b.title));
  const stale = detectStale(entries, usage);
  const lines = [];
  lines.push(`Adaptive memory: ${entries.length} active record(s) scored.`);
  lines.push(`Stale or due for review: ${stale.length}`);
  for (const s of stale.slice(0, 10)) {
    lines.push(`  - ${s.title} [importance ${s.importance}] — ${s.reason}`);
  }
  lines.push("Lowest importance:");
  for (const s of scored.slice(0, 5)) lines.push(`  - ${s.title} (${s.importance})`);
  lines.push("Highest importance:");
  for (const s of scored.slice(-3).reverse()) lines.push(`  - ${s.title} (${s.importance})`);
  return { output: lines.join("\n"), metadata: { evaluated: entries.length, stale: stale.length, staleList: stale } };
}

/* ================================================================== */
/* Cross-Agent Sharing                                                */
/* ================================================================== */

const CONF_RANK = { low: 0, medium: 1, high: 2 };

export function exportBundle(root, outPath, { minConfidence = "medium", agent = null } = {}) {
  if (!outPath) throw new Error("export needs: <file.json> [--min-confidence low|medium|high] [--agent <id>]");
  const min = CONF_RANK[minConfidence] ?? 1;
  const entries = readAllEntries(root).filter((e) => !isArchived(e) && !isTemplateSection(e.title));
  const items = [];
  let skippedSecret = 0;
  let skippedConfidence = 0;
  let skippedAgent = 0;
  for (const e of entries) {
    const meta = parseMeta(e.body);
    if ((CONF_RANK[meta.confidence] ?? 1) < min || meta.status === "review") {
      skippedConfidence++;
      continue;
    }
    if (agent && meta.agent !== agent) {
      skippedAgent++;
      continue;
    }
    if (detectSecret(`${e.title}\n${e.body}`)) {
      skippedSecret++;
      continue;
    }
    items.push({ title: e.title, file: relPath(root, e.filePath), body: e.body, meta });
  }
  const bundle = { version: 1, exported: new Date().toISOString(), agent: agent || "all", entries: items };
  const full = resolve(process.cwd(), outPath);
  writeTextAtomic(full, JSON.stringify(bundle, null, 2) + "\n");
  const output = [
    `Exported ${items.length} record(s) to ${full}`,
    `Skipped: ${skippedSecret} possible secret(s), ${skippedConfidence} low-confidence/review, ${skippedAgent} other agent(s).`,
  ].join("\n");
  return {
    output,
    metadata: { exported: items.length, skippedSecret, skippedConfidence, skippedAgent, path: full },
  };
}

export function importBundle(root, inPath, { yes = false } = {}) {
  if (!inPath) throw new Error("import needs: <file.json> [--yes]");
  const full = resolve(process.cwd(), inPath);
  if (!existsSync(full)) throw new Error(`Bundle not found: ${full}`);
  let bundle;
  try {
    bundle = JSON.parse(readText(full));
  } catch {
    throw new Error(`Bundle ${full} is not valid JSON.`);
  }
  if (!bundle || bundle.version !== 1 || !Array.isArray(bundle.entries)) {
    throw new Error("Not a DBUSVN v1 bundle.");
  }
  const existing = readAllEntries(root).filter((e) => !isArchived(e));
  const seen = new Set(existing.map((e) => `${e.title.trim().toLowerCase()}\u0000${sha256(e.body)}`));
  const titles = new Set(existing.map((e) => e.title.trim().toLowerCase()));
  const accepted = [];
  let skippedSecret = 0;
  let skippedDup = 0;
  let skippedInvalid = 0;
  for (const item of bundle.entries) {
    if (!item || typeof item.title !== "string" || typeof item.body !== "string" || !item.title.trim()) {
      skippedInvalid++;
      continue;
    }
    if (detectSecret(`${item.title}\n${item.body}`)) {
      skippedSecret++;
      continue;
    }
    const titleKey = item.title.trim().toLowerCase();
    const key = `${titleKey}\u0000${sha256(item.body)}`;
    if (seen.has(key) || titles.has(titleKey)) {
      skippedDup++;
      continue;
    }
    seen.add(key);
    titles.add(titleKey);
    accepted.push(item);
  }
  const summary = `Import from ${full}: ${accepted.length} new, ${skippedDup} duplicate, ${skippedSecret} possible secret, ${skippedInvalid} invalid.`;
  if (!yes) {
    const preview = accepted.slice(0, 10).map((a) => `  - ${a.title}`).join("\n");
    return {
      output: `${summary}\n(dry run; pass --yes to import into knowledge/SHARED.md)${preview ? "\n" + preview : ""}`,
      metadata: { dryRun: true, accepted: accepted.length, skippedDup, skippedSecret, skippedInvalid },
    };
  }
  if (accepted.length === 0) {
    return { output: summary, metadata: { dryRun: false, imported: 0, skippedDup, skippedSecret, skippedInvalid } };
  }
  withLock(root, () => {
    createBackup(root, "import");
    const target = join(root, "knowledge", "SHARED.md");
    if (!existsSync(target)) {
      writeTextAtomic(target, "# SHARED KNOWLEDGE\n\nRecords shared between agents. Each keeps its origin.\n");
    }
    let text = readText(target);
    for (const item of accepted) {
      const m = parseMeta(item.body);
      const content = item.body
        .split("\n")
        .filter((l) => !META_LINE.test(l.trim()))
        .join("\n")
        .trim();
      const metaLines = [
        `- date: ${today()}`,
        `- source: shared:${bundle.agent || "unknown"}`,
        `- agent: ${m.agent || bundle.agent || "shared"}`,
        `- confidence: ${m.confidence || "medium"}`,
        `- category: ${m.category || "fact"}`,
      ];
      if (m.tags) metaLines.push(`- tags: ${m.tags}`);
      metaLines.push("- status: active");
      const block = ["", `### ${item.title.trim()}`, ...metaLines, "", content, ""];
      text += block.join("\n");
    }
    writeTextAtomic(target, text);
  });
  syncIndex(root);
  return {
    output: `${summary}\nImported into knowledge/SHARED.md (backup saved).`,
    metadata: { dryRun: false, imported: accepted.length, skippedDup, skippedSecret, skippedInvalid },
  };
}

/* ================================================================== */
/* Integrity                                                          */
/* ================================================================== */

export function integrityReport(root) {
  const issues = [];
  for (const dir of ENTRY_DIRS) {
    const abs = join(root, dir);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs)) {
      const full = join(abs, name);
      if (name.endsWith(".tmp")) {
        issues.push({ file: `${dir}/${name}`, issue: "temporary file left behind" });
        continue;
      }
      if (!name.endsWith(".md")) continue;
      try {
        if (lstatSync(full).isSymbolicLink()) issues.push({ file: `${dir}/${name}`, issue: "symlink inside store" });
      } catch {}
      let text;
      try {
        text = readText(full);
      } catch (err) {
        issues.push({ file: `${dir}/${name}`, issue: `unreadable: ${err.message}` });
        continue;
      }
      for (const s of splitSections(text, full)) {
        if (isTemplateSection(s.title)) continue;
        if (isArchived({ body: s.body })) continue;
        const meta = parseMeta(s.body);
        if (!meta.date) issues.push({ file: `${dir}/${name}`, title: s.title, issue: "missing date metadata" });
        if (!meta.status) issues.push({ file: `${dir}/${name}`, title: s.title, issue: "missing status metadata" });
        const secret = detectSecret(`${s.title}\n${s.body}`);
        if (secret) issues.push({ file: `${dir}/${name}`, title: s.title, issue: `possible ${secret}` });
      }
    }
  }
  const active = readAllEntries(root).filter((e) => !isArchived(e) && !isTemplateSection(e.title));
  const counts = new Map();
  for (const e of active) {
    const key = e.title.trim().toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const [title, n] of counts) {
    if (n > 1) issues.push({ title, issue: `duplicate active title (${n} copies)` });
  }
  const idx = indexIntegrity(root);
  for (const d of idx.drift || []) issues.push({ file: d.file, issue: `index ${d.reason}` });
  const lines = [];
  const errors = issues.filter((i) => !/index /.test(i.issue));
  lines.push(`Integrity check: ${active.length} active record(s), ${issues.length} issue(s).`);
  if (!issues.length) lines.push("  OK");
  for (const i of issues.slice(0, 30)) {
    lines.push(`  - ${i.file || i.title || "store"}: ${i.issue}${i.title && i.file ? ` ("${i.title}")` : ""}`);
  }
  return {
    output: lines.join("\n"),
    metadata: {
      ok: errors.length === 0,
      issues: issues.length,
      drift: (idx.drift || []).length,
      indexAvailable: Boolean(idx.available),
    },
  };
}

/* ================================================================== */
/* Analytics                                                          */
/* ================================================================== */

export function analyticsReport(root) {
  const data = analytics(root);
  if (!data.available) {
    return {
      output: "Analytics need node:sqlite (Node >= 22.5 with the built-in sqlite module). Nothing was recorded.",
      metadata: { available: false },
    };
  }
  const lines = [
    `Analytics (${data.stats.engine}):`,
    `  Records indexed: ${data.stats.entries}`,
    `  Searches: ${data.searches} (zero-result ${data.zeroResult}, rate ${data.zeroResultRate})`,
    `  Average records shown per search: ${data.avgShown}`,
    `  Auto-recall injections: ${data.recalls}`,
    `  Feedback: helpful ${data.helpful}, not helpful ${data.unhelpful}`,
    `  Tokens indexed: ${data.stats.tokens}, relations: ${data.stats.relations}`,
    `  Embeddings: ${data.embed_provider}; last index: ${data.stats.built_at || "never"}`,
  ];
  if (data.top.length) {
    lines.push("Most used records:");
    for (const t of data.top) {
      lines.push(`  - ${t.title} (recalls ${t.recalls}, searches ${t.searches}, helpful ${t.helpful}, unhelpful ${t.unhelpful})`);
    }
  }
  return { output: lines.join("\n"), metadata: data };
}
