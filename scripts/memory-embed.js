// memory-embed.js — optional embeddings. "none" (default) disables them,
// "local" is a zero-dependency hashing vectorizer, "remote" calls an
// OpenAI-compatible /embeddings endpoint configured through env vars.
import { sha256, tokenize } from "./memory-core.js";

export function embedConfig() {
  const provider = String(process.env.DBUSVN_EMBED_PROVIDER || "none").toLowerCase();
  if (provider === "local") return { provider: "local", dim: Number(process.env.DBUSVN_EMBED_DIM) || 96 };
  if (provider === "remote") {
    return {
      provider: "remote",
      url: process.env.DBUSVN_EMBED_URL || "",
      model: process.env.DBUSVN_EMBED_MODEL || "text-embedding-3-small",
      key: process.env.DBUSVN_EMBED_KEY || "",
      dim: 0,
    };
  }
  return { provider: "none", dim: 0 };
}

function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* Deterministic bag-of-words hashing: the same text always maps to the same
   unit vector, and similar wording shares buckets. No model download needed. */
export function localEmbed(text, dim = embedConfig().dim || 96) {
  const vec = new Array(dim).fill(0);
  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i++) {
    const h = hash32(tokens[i]);
    const bucket = h % dim;
    const sign = (h >>> 31) & 1 ? -1 : 1;
    vec[bucket] += sign;
  }
  let norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (!norm) return vec;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

export function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function embedKey(title, body) {
  return sha256(`${title}\n${body}`);
}

/* Single short query embedding for remote providers; returns a vector or null. */
export async function queryEmbedRemote(text, cfg) {
  const res = await embedRemote([{ key: "query", text }], cfg);
  return res?.[0]?.vector ?? null;
}

/* Returns [{key, vector}] or null when the provider is off/unreachable. */
export async function embedRemote(items, cfg) {
  if (!cfg.url) return null;
  const out = [];
  for (let i = 0; i < items.length; i += 32) {
    const batch = items.slice(i, i + 32);
    try {
      const res = await fetch(cfg.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}),
        },
        body: JSON.stringify({ model: cfg.model, input: batch.map((b) => b.text) }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const data = Array.isArray(json.data) ? [...json.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)) : [];
      if (data.length < batch.length) return null;
      for (let j = 0; j < batch.length; j++) {
        const vector = data[j]?.embedding;
        if (!Array.isArray(vector)) return null;
        out.push({ key: batch[j].key, vector });
      }
    } catch {
      return null;
    }
  }
  return out;
}
