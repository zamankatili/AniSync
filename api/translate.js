// src/lib/geminiEndpoints.ts
import { GoogleGenAI } from "@google/genai";

// src/lib/verifyIdToken.ts
import crypto from "crypto";
var CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var DEFAULT_PROJECT_ID = "folkloric-centaur-q6tp2";
var certCache = null;
async function getCerts() {
  const now = Date.now();
  if (certCache && certCache.expires > now) return certCache.certs;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Google certs fetch failed: ${res.status}`);
  const certs = await res.json();
  const maxAge = /max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "");
  const ttlMs = maxAge ? Number(maxAge[1]) * 1e3 : 36e5;
  certCache = { certs, expires: now + ttlMs };
  return certs;
}
var b64urlJson = (segment) => JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
async function verifyFirebaseIdToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    const header = b64urlJson(h);
    const payload = b64urlJson(p);
    if (header?.alg !== "RS256" || typeof header?.kid !== "string") return null;
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
    const nowSec = Math.floor(Date.now() / 1e3);
    if (typeof payload?.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload?.iat !== "number" || payload.iat > nowSec + 300) return null;
    if (payload?.aud !== projectId) return null;
    if (payload?.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof payload?.sub !== "string" || !payload.sub) return null;
    const certs = await getCerts();
    const cert = certs[header.kid];
    if (!cert) return null;
    const key = cert.includes("BEGIN CERTIFICATE") ? new crypto.X509Certificate(cert).publicKey : crypto.createPublicKey(cert);
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${h}.${p}`);
    if (!verifier.verify(key, s, "base64url")) return null;
    return { uid: payload.sub };
  } catch {
    return null;
  }
}

// src/lib/apiAuth.ts
function headerValue(raw) {
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return "";
}
async function requireApiAuth(headers) {
  const raw = headers && (headers["authorization"] ?? headers["Authorization"]);
  const auth = headerValue(raw);
  if (auth.startsWith("Bearer ")) {
    const verified = await verifyFirebaseIdToken(auth.slice(7).trim());
    if (verified) return { ok: true, uid: verified.uid };
    return { ok: false, status: 401, error: "Invalid token" };
  }
  if (process.env.NODE_ENV === "production") {
    return { ok: false, status: 401, error: "Authorization required" };
  }
  return { ok: true };
}

// src/lib/api/http.ts
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function createRateLimiter(minIntervalMs) {
  let chain = Promise.resolve();
  let lastRun = 0;
  return () => {
    chain = chain.then(async () => {
      const wait = Math.max(0, lastRun + minIntervalMs - Date.now());
      if (wait > 0) await sleep(wait);
      lastRun = Date.now();
    });
    return chain;
  };
}

// src/lib/api/cache.ts
var DEFAULT_TTL_MS = 15 * 60 * 1e3;
function createTtlCache(options = {}) {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const memory = /* @__PURE__ */ new Map();
  const storageKey = options.persistKey ? `anisync.cache.${options.persistKey}` : null;
  const silent = options.silent ?? true;
  const readStorage = () => {
    if (!storageKey || typeof localStorage === "undefined") return {};
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  };
  const writeStorage = (data) => {
    if (!storageKey || typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch (error) {
      if (!silent) throw error;
      try {
        const keys = Object.keys(data);
        const trimmed = Object.fromEntries(keys.slice(Math.floor(keys.length / 2)).map((k) => [k, data[k]]));
        localStorage.setItem(storageKey, JSON.stringify(trimmed));
      } catch {
      }
    }
  };
  const get = (key) => {
    const now = Date.now();
    const fromMemory = memory.get(key);
    if (fromMemory) {
      if (fromMemory.expiresAt > now) return fromMemory.value;
      memory.delete(key);
    }
    const stored = readStorage()[key];
    if (stored && stored.expiresAt > now) {
      memory.set(key, stored);
      return stored.value;
    }
    return null;
  };
  const set = (key, value) => {
    const entry = { value, expiresAt: Date.now() + ttlMs };
    memory.set(key, entry);
    if (storageKey) {
      const data = readStorage();
      data[key] = entry;
      writeStorage(data);
    }
  };
  const remove = (key) => {
    memory.delete(key);
    if (storageKey) {
      const data = readStorage();
      delete data[key];
      writeStorage(data);
    }
  };
  const clear = () => {
    memory.clear();
    if (storageKey && typeof localStorage !== "undefined") {
      try {
        localStorage.removeItem(storageKey);
      } catch {
      }
    }
  };
  const wrap = async (key, producer) => {
    const cached = get(key);
    if (cached !== null) return cached;
    const value = await producer();
    set(key, value);
    return value;
  };
  return { get, set, delete: remove, clear, wrap };
}

// src/lib/api/anilist.ts
var limiter = createRateLimiter(700);
var cache = createTtlCache({ ttlMs: 15 * 60 * 1e3 });

// src/lib/geminiEndpoints.ts
var MAX_TRANSLATE_CHARS = 2e3;
var ai = null;
var aiInit = false;
function getGeminiClient() {
  if (!aiInit) {
    ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;
    aiInit = true;
  }
  return ai;
}
var translationCache = /* @__PURE__ */ new Map();
var MAX_TRANSLATION_CACHE = 300;
async function handleTranslate(body, headers, preAuth) {
  const auth = preAuth ?? await requireApiAuth(headers);
  if (!auth.ok) return { status: auth.status ?? 401, body: { error: auth.error ?? "Unauthorized" } };
  try {
    const { text, targetLang } = body ?? {};
    if (typeof text !== "string" || !text.trim() || typeof targetLang !== "string" || !targetLang) {
      return { status: 400, body: { error: "Missing text or targetLang" } };
    }
    if (text.length > MAX_TRANSLATE_CHARS) {
      return { status: 400, body: { error: "TEXT_TOO_LONG", maxChars: MAX_TRANSLATE_CHARS } };
    }
    const lang = targetLang.toLowerCase().slice(0, 2);
    if (!["tr", "en", "ja", "fr"].includes(lang)) {
      return { status: 400, body: { error: "Unsupported target language" } };
    }
    const client = getGeminiClient();
    if (!client) {
      return { status: 503, body: { error: "Gemini API key is not configured" } };
    }
    const cacheKey = `${lang}:${text}`;
    const cached = translationCache.get(cacheKey);
    if (cached) {
      return { status: 200, body: { translation: cached, cached: true } };
    }
    const prompt = `Translate the following text to ${lang}. Return ONLY the translated text. Do not include any other explanations.

Text: ${text}`;
    const response = await client.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: prompt,
      config: { maxOutputTokens: 1600 }
    });
    const translation = response.text ?? "";
    if (translation) {
      if (translationCache.size >= MAX_TRANSLATION_CACHE) {
        const oldest = translationCache.keys().next().value;
        if (oldest) translationCache.delete(oldest);
      }
      translationCache.set(cacheKey, translation);
    }
    return { status: 200, body: { translation } };
  } catch (error) {
    console.error("Translation error", error);
    if (error?.status === 429 || error?.code === 429 || error?.message?.includes("429") || error?.message?.includes("quota")) {
      return { status: 429, body: { error: "LIMIT_REACHED" } };
    }
    return { status: 500, body: { error: "Translation failed" } };
  }
}

// src/lib/rateLimit.ts
var RATE_LIMITS = {
  "anime-news": { name: "anime-news", limit: 60, windowMs: 6e4 },
  "games-search": { name: "games-search", limit: 30, windowMs: 6e4 },
  "games-appid": { name: "games-appid", limit: 40, windowMs: 6e4 },
  og: { name: "og", limit: 240, windowMs: 6e4 },
  translate: { name: "translate", limit: 20, windowMs: 6e4 },
  "moderate-room": { name: "moderate-room", limit: 20, windowMs: 6e4 },
  "ai-recommendations": { name: "ai-recommendations", limit: 10, windowMs: 6e4 },
  "refresh-news": { name: "refresh-news", limit: 6, windowMs: 6e4 }
};
function hashClientKey(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
var firstHeader = (value) => {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return String(value ?? "");
};
function clientKeyFromHeaders(headers) {
  const bag = headers ?? {};
  const forwarded = firstHeader(bag["x-forwarded-for"]);
  const candidate = forwarded.split(",")[0]?.trim() || firstHeader(bag["x-real-ip"]).trim() || firstHeader(bag["cf-connecting-ip"]).trim() || "unknown";
  return hashClientKey(candidate);
}
function evaluateRateLimit(result, rule, nowMs = Date.now()) {
  const allowed = result.count <= rule.limit;
  const remaining = Math.max(0, rule.limit - result.count);
  const ttlMs = Math.max(0, result.ttlMs);
  return {
    allowed,
    limit: rule.limit,
    remaining,
    retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(ttlMs / 1e3)),
    resetAtMs: nowMs + ttlMs
  };
}
function createMemoryStore(now = Date.now) {
  const buckets = /* @__PURE__ */ new Map();
  const MAX_BUCKETS = 5e3;
  const prune = (current) => {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= current) buckets.delete(key);
    }
    if (buckets.size <= MAX_BUCKETS) return;
    const sorted = [...buckets.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
    for (const [key] of sorted.slice(0, buckets.size - MAX_BUCKETS)) buckets.delete(key);
  };
  return {
    async consume(key, windowMs) {
      const current = now();
      if (buckets.size > MAX_BUCKETS) prune(current);
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= current) {
        const resetAt = current + windowMs;
        buckets.set(key, { count: 1, resetAt });
        return { count: 1, ttlMs: windowMs };
      }
      existing.count += 1;
      return { count: existing.count, ttlMs: existing.resetAt - current };
    }
  };
}
var REDIS_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`.trim();
function createRedisStore(url, token) {
  const endpoint = url.replace(/\/+$/, "");
  return {
    async consume(key, windowMs) {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(["EVAL", REDIS_SCRIPT, "1", key, String(windowMs)]),
        cache: "no-store"
      });
      if (!response.ok) {
        throw new Error(`redis ${response.status}`);
      }
      const payload = await response.json();
      const [count, ttlMs] = payload.result ?? [0, 0];
      return { count: Number(count) || 0, ttlMs: Number(ttlMs) || 0 };
    }
  };
}
var cachedStore = null;
function getRateLimitStore() {
  if (cachedStore) return cachedStore;
  const url = String(process.env.UPSTASH_REDIS_REST_URL ?? "").trim();
  const token = String(process.env.UPSTASH_REDIS_REST_TOKEN ?? "").trim();
  cachedStore = url && token ? createRedisStore(url, token) : createMemoryStore();
  return cachedStore;
}
async function enforceRateLimit(req, res, rule, identity) {
  if (process.env.RATE_LIMIT_DISABLED === "1") return true;
  const subject = identity ? `uid:${hashClientKey(identity)}` : `ip:${clientKeyFromHeaders(req?.headers)}`;
  const key = `anisync:rl:${rule.name}:${subject}`;
  let storeResult;
  try {
    storeResult = await getRateLimitStore().consume(key, rule.windowMs);
  } catch (error) {
    console.warn("[rate-limit] store hatas\u0131, istek ge\xE7irildi:", error);
    return true;
  }
  const decision = evaluateRateLimit(storeResult, rule);
  res.setHeader("X-RateLimit-Limit", String(decision.limit));
  res.setHeader("X-RateLimit-Remaining", String(decision.remaining));
  res.setHeader("X-RateLimit-Reset", String(Math.ceil(decision.resetAtMs / 1e3)));
  if (decision.allowed) return true;
  res.setHeader("Retry-After", String(decision.retryAfterSeconds));
  res.setHeader("Cache-Control", "no-store");
  res.status(429).json({
    error: "rate_limited",
    retryAfterSeconds: decision.retryAfterSeconds
  });
  return false;
}

// src/lib/apiGuard.ts
var DEFAULT_ALLOWED_ORIGINS = [
  "https://anisync-tau.vercel.app",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost"
];
function getAllowedOrigins() {
  const extra = String(process.env.API_ALLOWED_ORIGINS ?? "").split(",").map((item) => item.trim().replace(/\/+$/, "")).filter(Boolean);
  return [.../* @__PURE__ */ new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra])];
}
function isOriginAllowed(origin) {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, "");
  return getAllowedOrigins().includes(normalized);
}
function applyApiCors(req, res) {
  const rawOrigin = req?.headers?.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  if (!origin) return;
  res.setHeader("Vary", "Origin");
  if (isOriginAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
}
function handleApiPreflight(req, res) {
  applyApiCors(req, res);
  if (String(req?.method ?? "").toUpperCase() !== "OPTIONS") return false;
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
  res.status(204).end?.();
  return true;
}
async function guardApiRequest(req, res, rule) {
  applyApiCors(req, res);
  const auth = await requireApiAuth(req.headers);
  if (!auth.ok) {
    res.setHeader("Cache-Control", "no-store");
    res.status(auth.status ?? 401).json({ error: auth.error ?? "Unauthorized" });
    return null;
  }
  if (!await enforceRateLimit(req, res, rule, auth.uid)) return null;
  return auth;
}

// server/api/translate.ts
async function handler(req, res) {
  if (handleApiPreflight(req, res)) return;
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const auth = await guardApiRequest(req, res, RATE_LIMITS.translate);
  if (!auth) return;
  const r = await handleTranslate(req.body, req.headers ?? {}, auth);
  res.setHeader("Cache-Control", "no-store");
  res.status(r.status).json(r.body);
}
export {
  handler as default
};
