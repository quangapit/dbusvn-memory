// memory-search.js — hybrid ranking: lexical field matches + BM25 (SQLite
// index, with an in-memory fallback) + optional embeddings + importance.
// Markdown is read directly so results never depend on a fresh index.
import {
  entryImportance,
  isArchived,
  isTemplateSection,
  parseMeta,
  readAllEntries,
  searchableText,
  termFreq,
  tokenize,
} from "./memory-core.js";
import {
  bm25Scores,
  ensureEmbeddings,
  semanticScores,
  syncIndex,
  trackSearch,
} from "./memory-index.js";
import { embedConfig, localEmbed, queryEmbedRemote } from "./memory-embed.js";

function lexicalScore(entry, query, wanted) {
  const q = query.trim().toLowerCase();
  const meta = parseMeta(entry.body);
  const title = entry.title.toLowerCase();
  const body = entry.body.toLowerCase();
  const tags = `${meta.tags || ""} ${meta.keywords || ""}`.toLowerCase();
  const hay = searchableText(title, entry.body, tags).toLowerCase();
  const hits = wanted.filter((w) => hay.includes(w) || tags.includes(w));
  if (hits.length === 0) return null;
  let score = hits.length * 10;
  if (title === q) score += 100;
  else if (title.includes(q)) score += 40;
  if (hay.includes(q)) score += 30;
  if (tags && wanted.some((w) => tags.includes(w))) score += 15;
  const age = meta.date ? (Date.now() - new Date(meta.date).getTime()) / 86400000 : Infinity;
  if (age <= 30) score += 6;
  else if (age <= 90) score += 3;
  if (meta.status === "review") score -= 5;
  return score;
}

/* In-memory BM25 used when SQLite is unavailable. */
function memoryBm25(entries, wanted) {
  const docs = entries.map((e) => {
    const meta = parseMeta(e.body);
    const tags = `${meta.tags || ""} ${meta.keywords || ""}`;
    const tokens = tokenize(searchableText(e.title, e.body, tags));
    return { title: e.title.toLowerCase(), tf: termFreq(tokens), len: tokens.length };
  });
  const N = docs.length || 1;
  const avgdl = docs.reduce((s, d) => s + d.len, 0) / N || 1;
  const df = new Map();
  for (const t of wanted) df.set(t, docs.filter((d) => d.tf.has(t)).length);
  const idf = new Map([...df].map(([t, n]) => [t, Math.log(1 + (N - n + 0.5) / (n + 0.5))]));
  const k1 = 1.2;
  const b = 0.75;
  const raw = [];
  for (const d of docs) {
    let score = 0;
    for (const t of wanted) {
      const tf = d.tf.get(t) || 0;
      if (!tf) continue;
      score += (idf.get(t) || 0) * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.len) / avgdl)));
    }
    if (score > 0) raw.push({ title: d.title, score });
  }
  const max = Math.max(...raw.map((r) => r.score), 0) || 1;
  const out = new Map();
  for (const r of raw) out.set(r.title, Math.max(out.get(r.title) || 0, r.score / max));
  return out;
}

export function lexicalRank(entries, query, { limit = 20, minScore = 0 } = {}) {
  const tokens = tokenize(query);
  const wanted = tokens.length ? tokens : [query.trim().toLowerCase()];
  const q = query.trim().toLowerCase();
  const ranked = [];
  for (const e of entries) {
    const score = lexicalScore(e, query, wanted);
    if (score === null || score < minScore) continue;
    const meta = parseMeta(e.body);
    let bonus = 0;
    if (meta.date) {
      const age = (Date.now() - new Date(meta.date).getTime()) / 86400000;
      if (age <= 30) bonus += 2;
    }
    ranked.push({ ...e, score: score + bonus, bm25: 0, vector: 0, lexical: score + bonus, q });
  }
  ranked.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return ranked.slice(0, Math.max(1, limit));
}

async function queryVector(query) {
  const cfg = embedConfig();
  if (cfg.provider === "local") return localEmbed(query, cfg.dim || 96);
  if (cfg.provider === "remote") return queryEmbedRemote(query, cfg);
  return null;
}

/* Full hybrid ranking. Returns the ranked entries plus metadata; never throws
   on missing SQLite or a dead embedding endpoint. */
export async function hybridSearch(root, query, opts = {}) {
  const { limit = 8, minScore = 0, eventType = "search", excludeArchived = false, lean = false } = opts;
  const started = Date.now();
  const text = String(query ?? "").trim();
  if (!text) throw new Error("search needs a query");
  const q = text.toLowerCase();
  const tokens = tokenize(text);
  const wanted = tokens.length ? tokens : [q];
  const entries = readAllEntries(root).filter((e) => !isTemplateSection(e.title));
  const pool = excludeArchived ? entries.filter((e) => !isArchived(e)) : entries;

  let index = { available: false, engine: "markdown" };
  let bm25 = null;
  try {
    index = syncIndex(root);
    ensureEmbeddings(root);
    if (index.available) bm25 = bm25Scores(root, wanted);
  } catch {}
  if (!bm25) bm25 = memoryBm25(pool, wanted);

  let vecScores = null;
  const cfg = embedConfig();
  /* lean skips remote query embedding (network) for auto-recall; local is cheap. */
  if (cfg.provider !== "none" && index.available && !(lean && cfg.provider === "remote")) {
    try {
      const qvec = await queryVector(text);
      if (qvec) vecScores = semanticScores(root, qvec, cfg.provider);
    } catch {}
  }

  const results = [];
  for (const e of pool) {
    const lex = lexicalScore(e, text, wanted);
    const key = e.title.toLowerCase();
    const bm = bm25.get(key) || 0;
    const vs = vecScores ? vecScores.get(key) || 0 : 0;
    if (lex === null && bm === 0 && vs < 0.35) continue;
    const meta = parseMeta(e.body);
    const importance = entryImportance(e, {});
    let score = (lex ?? 0) + Math.round(bm * 15) + Math.round(Math.max(0, vs) * 20) + Math.round(importance * 5);
    if (meta.feedback === "helped") score += 3;
    else if (meta.feedback === "not-helpful") score -= 3;
    if (meta.status === "review") score -= 3;
    if (isArchived(e)) score -= 10;
    score = Math.max(0, Math.round(score));
    if (score < minScore) continue;
    results.push({ ...e, score, lexical: lex ?? 0, bm25: Number(bm.toFixed(3)), vector: Number(vs.toFixed(3)), importance });
  }
  results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  const shown = results.slice(0, Math.max(1, limit));
  const metadata = {
    query: text,
    total: results.length,
    shown: shown.length,
    titles: shown.map((r) => r.title),
    engine: index.available ? index.engine : "markdown",
    embedding: cfg.provider,
    elapsedMs: Date.now() - started,
  };

  try {
    trackSearch(
      root,
      eventType,
      {
        query: text,
        hits: results.length,
        shown: shown.length,
        engine: metadata.engine,
        embedding: cfg.provider,
      },
      shown.map((r) => r.title)
    );
  } catch {}

  return { results: shown, ranked: results, metadata };
}
