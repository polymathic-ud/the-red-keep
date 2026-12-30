/**
 * Ultra-Fast LLM Router with Automatic Free-Tier Fallback Rotation.
 * Supports FREE API-key providers (zero Mac install!) AND optimized Local Ollama:
 *  - Groq Free Tier (sub-second LPU, openai/gpt-oss-20b → 120b → qwen3.8-27b)
 *  - Google Gemini Free Tier (gemini-3.5-flash-lite → gemini-3.8-flash)
 *  - OpenRouter (:free router: openrouter/free)
 *  - Local Ollama (keep_alive: "30m", format: "json", num_ctx: 1536, temperature: 0)
 *  - Ollama Cloud (Pay-as-you-go API key)
 *
 * Includes persistent hash caching, HTTP-status cooldown tracking (429/402/404/401),
 * strict AbortController timeouts, and silent fallback to Unified Local Engine v2.
 */

export const AI_PRESETS = [
  {
    id: 'groq',
    label: 'Groq (Free API)',
    provider: 'openai_compat',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-20b',
    fallbackModels: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'],
    keyHint: 'gsk_… (free at console.groq.com — no card)',
    note: 'Fastest free cloud API (~300–600 ms). Rotates across 3 free Groq models (100 req/day each).',
  },
  {
    id: 'gemini',
    label: 'Gemini (Free API)',
    provider: 'gemini',
    endpoint: '',
    model: 'gemini-3.5-flash-lite',
    fallbackModels: ['gemini-3.8-flash'],
    keyHint: 'AIza… (free at aistudio.google.com — no card)',
    note: 'Free tier on Google AI Studio (no card required). Note: free tier may use prompts to improve Google products.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (:free)',
    provider: 'openai_compat',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'openrouter/free',
    fallbackModels: [],
    keyHint: 'sk-or-… (free models at openrouter.ai)',
    note: 'Auto-routes to an active :free model (50 req/day free, or 1,000/day after a one-time $10 top-up).',
  },
  {
    id: 'ollama_local',
    label: 'Local Ollama',
    provider: 'ollama',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    model: 'qwen2.5:3b',
    fallbackModels: [],
    keyHint: '',
    note: 'Unlimited $0 offline on your Mac (uses keep_alive + compact ctx for max speed).',
  },
  {
    id: 'ollama_cloud',
    label: 'Ollama Cloud',
    provider: 'openai_compat',
    endpoint: 'https://ollama.com/v1/chat/completions',
    model: 'qwen3:8b',
    fallbackModels: [],
    keyHint: 'Ollama Cloud API key (ollama.com/settings/keys)',
    note: 'No local install; requires Ollama Cloud credits.',
  },
];

export const ROTATION_SLOTS = [
  { id: 'groq', label: 'Groq Free', provider: 'openai_compat', endpoint: 'https://api.groq.com/openai/v1/chat/completions', defaultModel: 'openai/gpt-oss-20b', keyHint: 'gsk_…' },
  { id: 'gemini', label: 'Gemini Free', provider: 'gemini', endpoint: '', defaultModel: 'gemini-3.5-flash-lite', keyHint: 'AIza…' },
  { id: 'openrouter', label: 'OpenRouter (:free)', provider: 'openai_compat', endpoint: 'https://openrouter.ai/api/v1/chat/completions', defaultModel: 'openrouter/free', keyHint: 'sk-or-…' },
  { id: 'ollama_local', label: 'Local Ollama', provider: 'ollama', endpoint: 'http://localhost:11434/v1/chat/completions', defaultModel: 'qwen2.5:3b', keyHint: '' },
];

export function defaultRotationPool() {
  return {
    groq: { enabled: true, apiKey: '', model: 'openai/gpt-oss-20b' },
    gemini: { enabled: true, apiKey: '', model: 'gemini-3.5-flash-lite' },
    openrouter: { enabled: true, apiKey: '', model: 'openrouter/free' },
    ollama_local: { enabled: false, endpoint: 'http://localhost:11434/v1/chat/completions', model: 'qwen2.5:3b' },
  };
}

const CACHE_KEY = 'rk_llm_cls_cache';
const COOLDOWN_KEY = 'rk_llm_cooldowns';
const MAX_CACHE = 250;

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function readJsonStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE) {
      const pruned = {};
      for (const k of keys.slice(keys.length - MAX_CACHE)) pruned[k] = cache[k];
      localStorage.setItem(CACHE_KEY, JSON.stringify(pruned));
    } else {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    }
  } catch {
    // ignore storage errors
  }
}

export function getCooldownMap() {
  const raw = readJsonStorage(COOLDOWN_KEY);
  const now = Date.now();
  const active = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && Number(v.until) > now) active[k] = v;
  }
  return active;
}

function setCooldown(candidateId, status, message = '') {
  const now = Date.now();
  let durationMs = 60 * 1000; // transient / timeout / 5xx -> 1 min
  if (status === 429) durationMs = 15 * 60 * 1000; // rate limit / daily quota -> 15 min
  else if (status === 402 || status === 404) durationMs = 6 * 60 * 60 * 1000; // billing/retired model -> 6 hr
  else if (status === 401 || status === 403) durationMs = 10 * 60 * 1000; // auth error -> 10 min

  const map = getCooldownMap();
  map[candidateId] = {
    until: now + durationMs,
    status: status || 0,
    reason: String(message || '').slice(0, 80),
  };
  try {
    localStorage.setItem(COOLDOWN_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearCooldown(candidateId) {
  const map = getCooldownMap();
  delete map[candidateId];
  try {
    localStorage.setItem(COOLDOWN_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearAllCooldowns() {
  try {
    localStorage.removeItem(COOLDOWN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function formatCooldownRemaining(entry) {
  if (!entry || !entry.until) return '';
  const ms = Math.max(0, Number(entry.until) - Date.now());
  if (ms === 0) return '';
  const mins = Math.ceil(ms / 60000);
  if (mins >= 60) return `${Math.round(mins / 60)}h`;
  return `${mins}m`;
}

function isSingleConfigReady(cfg) {
  if (!cfg) return false;
  if (cfg.provider === 'ollama') return Boolean((cfg.endpoint || 'http://localhost:11434').trim());
  return Boolean(cfg.apiKey && String(cfg.apiKey).trim().length >= 8);
}

function inferSlotId(cfg) {
  if (!cfg) return 'custom';
  if (cfg.provider === 'gemini') return 'gemini';
  if (cfg.provider === 'ollama' || /^https?:\/\/(localhost|127\.0\.0\.1):11434/i.test(cfg.endpoint || '')) return 'ollama_local';
  const ep = String(cfg.endpoint || '').toLowerCase();
  if (ep.includes('api.groq.com')) return 'groq';
  if (ep.includes('openrouter.ai')) return 'openrouter';
  if (ep.includes('ollama.com')) return 'ollama_cloud';
  return 'custom';
}

function candidateIdOf(c) {
  return `${c.slotId || inferSlotId(c)}:${c.model || 'default'}:${fnv1a(String(c.apiKey || c.endpoint || ''))}`;
}

function expandWithModelFallbacks(baseCandidate) {
  const preset = AI_PRESETS.find((p) => p.id === baseCandidate.slotId);
  const models = [baseCandidate.model, ...(preset?.fallbackModels || [])]
    .map((m) => String(m || '').trim())
    .filter(Boolean);
  const uniqueModels = Array.from(new Set(models));
  return uniqueModels.map((m) => ({
    ...baseCandidate,
    model: m,
    id: candidateIdOf({ ...baseCandidate, model: m }),
  }));
}

/**
 * Builds the ordered fallback chain: Primary (+ model fallbacks) → enabled pool slots (+ model fallbacks).
 * Deduplicates identical provider/endpoint/model/key tuples automatically.
 */
export function buildRotationCandidates(cfg) {
  if (!cfg) return [];
  const raw = [];

  if (isSingleConfigReady(cfg)) {
    const primarySlot = inferSlotId(cfg);
    const primaryBase = {
      slotId: primarySlot,
      label: AI_PRESETS.find((p) => p.id === primarySlot)?.label || primarySlot,
      provider: cfg.provider,
      endpoint: cfg.endpoint || '',
      model: cfg.model || (cfg.provider === 'gemini' ? 'gemini-3.5-flash-lite' : cfg.provider === 'ollama' ? 'qwen2.5:3b' : 'openai/gpt-oss-20b'),
      apiKey: String(cfg.apiKey || '').trim(),
    };
    if (cfg.rotationEnabled !== false) {
      raw.push(...expandWithModelFallbacks(primaryBase));
    } else {
      raw.push({ ...primaryBase, id: candidateIdOf(primaryBase) });
      return raw;
    }
  }

  if (cfg.rotationEnabled !== false && cfg.pool && typeof cfg.pool === 'object') {
    for (const slot of ROTATION_SLOTS) {
      const entry = cfg.pool[slot.id];
      if (!entry || entry.enabled === false) continue;
      const candidate = {
        slotId: slot.id,
        label: slot.label,
        provider: slot.provider,
        endpoint: entry.endpoint || slot.endpoint || '',
        model: String(entry.model || slot.defaultModel).trim(),
        apiKey: String(entry.apiKey || '').trim(),
      };
      if (!isSingleConfigReady(candidate)) continue;
      raw.push(...expandWithModelFallbacks(candidate));
    }
  }

  const seen = new Set();
  const deduped = [];
  for (const c of raw) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    deduped.push(c);
  }
  return deduped;
}

export function isAIConfigured(cfg) {
  return buildRotationCandidates(cfg).length > 0;
}

export function shouldUseAIForSorting(cfg) {
  return Boolean(isAIConfigured(cfg) && cfg.autoSortEnabled !== false);
}

/**
 * Returns live per-candidate status for Settings → AI Bridge UI.
 */
export function getRotationStatus(cfg) {
  const cooldowns = getCooldownMap();
  const candidates = buildRotationCandidates(cfg);
  return candidates.map((c) => {
    const cd = cooldowns[c.id] || null;
    return {
      ...c,
      coolingDown: Boolean(cd),
      cooldown: cd,
      remainingText: cd ? formatCooldownRemaining(cd) : '',
    };
  });
}

function parseStatusCode(err) {
  if (err && typeof err.status === 'number') return err.status;
  const m = String(err?.message || '').match(/\b(400|401|402|403|404|408|429|500|502|503|504)\b/);
  return m ? Number(m[1]) : 0;
}

/**
 * Executes an async LLM request across the rotation chain, skipping cooling-down
 * entries and recording cooldowns automatically on HTTP 429/402/404/401/timeout.
 */
export async function callWithRotation(config, requestFn, opts = {}) {
  const candidates = buildRotationCandidates(config);
  if (!candidates.length) {
    throw new Error('No AI provider configured. Open Settings → AI Bridge to add a free key or choose Local Ollama.');
  }

  const cooldowns = opts.ignoreCooldown ? {} : getCooldownMap();
  const ready = candidates.filter((c) => !cooldowns[c.id]);
  const order = ready.length > 0 ? ready : candidates; // If all cooling down, probe once in order

  let lastErr = null;
  let attempts = 0;

  for (const candidate of order) {
    attempts += 1;
    try {
      const value = await requestFn(candidate);
      if (cooldowns[candidate.id]) clearCooldown(candidate.id);
      return { value, candidate, attempts };
    } catch (err) {
      lastErr = err;
      const status = parseStatusCode(err);
      setCooldown(candidate.id, status, err?.message || 'error');
      // If user explicitly disabled rotation, stop immediately
      if (config?.rotationEnabled === false) break;
    }
  }

  throw lastErr || new Error('All configured AI providers failed or hit rate limits.');
}

function extractJsonObject(text) {
  let raw = String(text || '').trim();
  if (!raw) return null;
  // Strip <think>...</think> blocks emitted by reasoning models (Qwen3 / DeepSeek R1 / etc.)
  raw = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // Strip markdown ```json ... ``` fences if present
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) raw = fenceMatch[1].trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractChoiceText(msg) {
  if (!msg) return '';
  if (typeof msg.content === 'string' && msg.content.trim()) return msg.content;
  if (Array.isArray(msg.content)) {
    const joined = msg.content.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('').trim();
    if (joined) return joined;
  }
  // Some reasoning models on OpenRouter place output in reasoning / reasoning_content when content is empty
  if (typeof msg.reasoning === 'string' && msg.reasoning.includes('{')) return msg.reasoning;
  if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.includes('{')) return msg.reasoning_content;
  return '';
}

function previewText(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'empty reply (token budget exhausted?)';
  return clean.length > 48 ? `${clean.slice(0, 47)}…` : clean;
}

function makeHttpError(prefix, status) {
  const err = new Error(`${prefix} HTTP ${status}`);
  err.status = status;
  return err;
}

/**
 * Fires a minimal, ultra-fast JSON-mode completion request to a single candidate
 * (Groq / Gemini / OpenRouter / Local Ollama / Ollama Cloud).
 */
async function callFastJSON({ config, systemPrompt, userPrompt, maxTokens = 180, timeoutMs = 8000, numCtx = 1536, requireJson = false }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();

  try {
    let rawText = '';
    if (config.provider === 'gemini') {
      const model = config.model || 'gemini-3.5-flash-lite';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: maxTokens,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) throw makeHttpError('Gemini', res.status);
      const data = await res.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (
      config.provider === 'ollama' ||
      /^https?:\/\/(localhost|127\.0\.0\.1):11434/i.test(config.endpoint || '')
    ) {
      // Use native Ollama /api/chat when talking to localhost Ollama for keep_alive + num_ctx speed flags!
      const base = (config.endpoint || 'http://localhost:11434').replace(/\/v1\/chat\/completions\/?$/i, '').replace(/\/api\/chat\/?$/i, '').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model || 'qwen2.5:3b',
          stream: false,
          format: 'json',
          keep_alive: '30m',
          options: {
            temperature: 0,
            num_predict: maxTokens,
            num_ctx: numCtx,
          },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw makeHttpError('Ollama', res.status);
      const data = await res.json();
      rawText = data?.message?.content || '';
    } else {
      // OpenAI-compatible (Groq, OpenRouter, Ollama Cloud, custom)
      const endpoint = config.endpoint || 'https://api.groq.com/openai/v1/chat/completions';
      const headers = { 'Content-Type': 'application/json' };
      if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
      if (endpoint.includes('openrouter.ai') && typeof window !== 'undefined') {
        headers['HTTP-Referer'] = window.location.origin;
        headers['X-Title'] = 'The Red Keep';
      }
      const payload = {
        model: config.model || 'openai/gpt-oss-20b',
        temperature: 0,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };
      if (endpoint.includes('api.groq.com') && /gpt-oss/i.test(payload.model)) {
        payload.reasoning_effort = 'low';
        payload.max_tokens = Math.max(maxTokens, 260);
      }
      if (endpoint.includes('openrouter.ai')) {
        // openrouter/free may route to reasoning models that spend tokens thinking before emitting JSON
        payload.max_tokens = Math.max(maxTokens, 360);
      }

      let res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers,
        body: JSON.stringify(payload),
      });

      // Some OpenRouter :free models or reasoning endpoints reject response_format / reasoning_effort — retry cleanly
      if (res.status === 400) {
        delete payload.response_format;
        delete payload.reasoning_effort;
        res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) throw makeHttpError('AI API', res.status);
      const data = await res.json();
      rawText = extractChoiceText(data?.choices?.[0]?.message);
    }

    const parsed = extractJsonObject(rawText);
    const latencyMs = Math.round(performance.now() - t0);
    if (requireJson && (!parsed || typeof parsed !== 'object')) {
      throw new Error(`Invalid JSON: ${previewText(rawText)}`);
    }
    return { parsed, latencyMs, rawPreview: parsed ? '' : previewText(rawText) };
  } finally {
    clearTimeout(timer);
  }
}

function buildSectorSummary(domains) {
  return domains.map((d) => ({
    id: d.id,
    name: d.name,
    focus: d.subtitle || '',
    kw: Array.isArray(d.keywords) ? d.keywords.slice(0, 8) : [],
    areas: Array.isArray(d.areas) ? d.areas.slice(0, 6) : [],
  }));
}

function classificationCacheKey(doc, sectorList, allowNewTags) {
  const snippet = String(doc.content || '').slice(0, 900);
  return fnv1a(JSON.stringify({
    t: doc.title || '',
    s: doc.source || '',
    c: snippet,
    d: sectorList.map((s) => `${s.id}:${s.name}:${s.kw.join(',')}`),
    ant: allowNewTags,
  }));
}

function normalizeLLMClassification(parsed, domains, latencyMs, candidate) {
  if (!parsed || typeof parsed !== 'object') return null;
  const validIds = new Set(domains.map((d) => d.id));
  const isNew = parsed.domainId === 'NEW' || (parsed.domainId && !validIds.has(parsed.domainId));
  return {
    domainId: isNew ? null : parsed.domainId,
    needsNewSector: Boolean(isNew),
    area: typeof parsed.area === 'string' ? parsed.area.trim() : '',
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0.7)),
    reason: typeof parsed.reason === 'string' ? parsed.reason.trim().slice(0, 120) : '',
    newSector: parsed.newSector && typeof parsed.newSector === 'object'
      ? {
          name: String(parsed.newSector.name || '').trim(),
          subtitle: String(parsed.newSector.subtitle || '').trim(),
          description: String(parsed.newSector.description || '').trim(),
          keywords: Array.isArray(parsed.newSector.keywords)
            ? parsed.newSector.keywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean).slice(0, 10)
            : [],
        }
      : null,
    tags: Array.isArray(parsed.tags)
      ? parsed.tags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean).slice(0, 3)
      : [],
    latencyMs,
    modelUsed: candidate.model,
    providerUsed: candidate.label,
    fromLLM: true,
  };
}

/**
 * Classifies a single note into the best Sector (+ optional new Sector profile & clean tags)
 * using the configured fast LLM rotation pool. Returns null cleanly on timeout/error/offline.
 */
export async function classifyWithLLM(doc, domains, existingTags = [], config, allowNewTags = true) {
  if (!shouldUseAIForSorting(config) || !domains?.length) return null;

  const sectorList = buildSectorSummary(domains);
  const snippet = String(doc.content || '').slice(0, 900);
  const cacheSig = classificationCacheKey(doc, sectorList, allowNewTags);

  const cache = readJsonStorage(CACHE_KEY);
  if (cache[cacheSig]) return { ...cache[cacheSig], fromCache: true };

  const systemPrompt =
    'You classify knowledge-vault notes into the single best Sector. Respond ONLY with strict JSON. ' +
    'Schema: {"domainId":"<existing id or NEW>","area":"<matching area or empty>","confidence":0.0-1.0,' +
    '"reason":"<short 6-12 word reason>",' +
    '"newSector":{"name":"","subtitle":"","description":"","keywords":[""]},' +
    '"tags":["max 3 concise lowercase hyphenated topic tags, NEVER generic words like pdf/note/page/section/document/article/2024"]}. ' +
    'Distinguish PRIMARY legal authorities (court judgments, orders, ratios, statutes, treaties) from SECONDARY scholarship (law review/journal articles, abstracts, SSRN, DOI, commentary); never put law journals into a primary precedent/case-law Sector when a journal/scholarship/research Sector exists. ' +
    'Only set domainId to "NEW" if the topic truly does NOT fit any existing Sector.';

  const userPrompt = JSON.stringify({
    sectors: sectorList,
    existingTags: existingTags.slice(0, 30),
    allowNewTags,
    note: {
      title: doc.title || '',
      source: doc.source || '',
      excerpt: snippet,
    },
  });

  try {
    const { value: { parsed, latencyMs }, candidate } = await callWithRotation(
      config,
      (cand) => callFastJSON({
        config: cand,
        systemPrompt,
        userPrompt,
        maxTokens: 200,
        timeoutMs: 8500,
        requireJson: true,
      })
    );
    const result = normalizeLLMClassification(parsed, domains, latencyMs, candidate);
    if (!result) return null;

    cache[cacheSig] = result;
    writeCache(cache);
    return result;
  } catch {
    return null;
  }
}

export const DEFAULT_CLASSIFY_BATCH_SIZE = 10;

/**
 * True multi-file batching: classifies up to `batchSize` (default 10) uncached notes
 * per single LLM API call, reusing per-doc cache entries so re-uploads cost 0 calls.
 * Returns `{ results: Map<noteId, cls>, requestsSent, cacheHits }`.
 */
export async function classifyBatchWithLLM(
  docs,
  domains,
  existingTags = [],
  config,
  allowNewTags = true,
  opts = {}
) {
  const results = new Map();
  let requestsSent = 0;
  let cacheHits = 0;

  if (!shouldUseAIForSorting(config) || !domains?.length || !Array.isArray(docs) || !docs.length) {
    return { results, requestsSent, cacheHits };
  }

  // Single-file fast path keeps full 900-char excerpt & identical behavior
  if (docs.length === 1) {
    const doc = docs[0];
    const single = await classifyWithLLM(doc, domains, existingTags, config, allowNewTags);
    if (single) {
      results.set(doc.id, single);
      if (single.fromCache) cacheHits = 1;
      else requestsSent = 1;
    } else {
      requestsSent = 1;
    }
    return { results, requestsSent, cacheHits };
  }

  const batchSize = Math.max(2, Math.min(20, opts.batchSize || DEFAULT_CLASSIFY_BATCH_SIZE));
  const sectorList = buildSectorSummary(domains);
  const cache = readJsonStorage(CACHE_KEY);
  const uncached = [];

  for (const doc of docs) {
    const sig = classificationCacheKey(doc, sectorList, allowNewTags);
    if (cache[sig]) {
      results.set(doc.id, { ...cache[sig], fromCache: true });
      cacheHits += 1;
    } else {
      uncached.push({ doc, sig });
    }
  }

  if (!uncached.length) {
    return { results, requestsSent, cacheHits };
  }

  const systemPrompt =
    'You classify a batch of knowledge-vault notes into the single best Sector each. Respond ONLY with strict JSON. ' +
    'Schema: {"items":[{"i":0,"domainId":"<existing id or NEW>","area":"<matching area or empty>","confidence":0.0-1.0,' +
    '"reason":"<short 6-10 word reason>",' +
    '"newSector":{"name":"","subtitle":"","description":"","keywords":[""]},' +
    '"tags":["max 3 concise lowercase hyphenated topic tags, NEVER generic words like pdf/note/page/section/document/article/2024"]}]}. ' +
    'Distinguish PRIMARY legal authorities (court judgments, holdings, statutes, treaties) from SECONDARY scholarship (law review/journal articles, abstracts, SSRN, DOI, commentary); never put law journals into a primary precedent/case-law Sector when a journal/scholarship/research Sector exists. ' +
    'Return one entry per input note preserving its exact integer index `i`. Only set domainId to "NEW" if a note truly does NOT fit any existing Sector.';

  let cacheDirty = false;
  const totalChunks = Math.ceil(uncached.length / batchSize);
  const runner = opts.runRequest || ((cand, args) => callFastJSON({ config: cand, ...args }));

  for (let start = 0; start < uncached.length; start += batchSize) {
    const chunk = uncached.slice(start, start + batchSize);
    const chunkIdx = Math.floor(start / batchSize) + 1;
    opts.onProgress?.(`Smart-sorting batch ${chunkIdx}/${totalChunks} (${chunk.length} files in 1 AI call)…`);

    const userPrompt = JSON.stringify({
      sectors: sectorList,
      existingTags: existingTags.slice(0, 30),
      allowNewTags,
      notes: chunk.map((entry, idx) => ({
        i: idx,
        title: entry.doc.title || '',
        source: entry.doc.source || '',
        excerpt: String(entry.doc.content || '').slice(0, 450),
      })),
    });

    const maxTokens = Math.min(1800, 140 + chunk.length * 145);
    const numCtx = Math.max(1536, 900 + chunk.length * 320);

    requestsSent += 1;
    try {
      const { value: { parsed, latencyMs }, candidate } = await callWithRotation(
        config,
        (cand) => runner(cand, {
          systemPrompt,
          userPrompt,
          maxTokens,
          timeoutMs: 16000,
          numCtx,
          requireJson: true,
        })
      );

      const list = Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.results)
          ? parsed.results
          : [];

      for (const item of list) {
        const idx = typeof item?.i === 'number' ? item.i : Number(item?.i);
        if (!Number.isInteger(idx) || idx < 0 || idx >= chunk.length) continue;
        const normalized = normalizeLLMClassification(item, domains, latencyMs, candidate);
        if (!normalized) continue;
        const { doc, sig } = chunk[idx];
        results.set(doc.id, normalized);
        cache[sig] = normalized;
        cacheDirty = true;
      }
    } catch {
      // Leave any failed chunk notes unmapped so Unified Local Engine v2 handles them cleanly
    }
  }

  if (cacheDirty) writeCache(cache);
  return { results, requestsSent, cacheHits };
}

/**
 * Generates a crisp Subtitle, Description, and Signal Keywords for a Sector
 * inferred straight from its title (plus optional sample context), with rotation.
 */
export async function generateSectorProfileWithLLM(title, sampleContext = '', config) {
  if (!isAIConfigured(config) || !title?.trim()) return null;
  const systemPrompt =
    'Given a knowledge-vault Sector title, infer its main focus and return ONLY strict JSON: ' +
    '{"subtitle":"<3-5 word focus>","description":"<1 concise sentence describing what notes belong here>",' +
    '"keywords":["8-12 lowercase high-signal terms/phrases for auto-sorting"]}.';
  const userPrompt = JSON.stringify({ title: title.trim(), sample: String(sampleContext || '').slice(0, 500) });

  try {
    const { value: { parsed, latencyMs }, candidate } = await callWithRotation(
      config,
      (cand) => callFastJSON({
        config: cand,
        systemPrompt,
        userPrompt,
        maxTokens: 160,
        timeoutMs: 7000,
        requireJson: true,
      })
    );
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      subtitle: String(parsed.subtitle || '').trim(),
      description: String(parsed.description || '').trim(),
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean).slice(0, 14)
        : [],
      latencyMs,
      modelUsed: candidate.model,
      fromLLM: true,
    };
  } catch {
    return null;
  }
}

/**
 * Fast ping test for Settings → AI Bridge showing exact round-trip latency in ms.
 */
export async function testAIConnection(config) {
  if (!isSingleConfigReady(config)) {
    return { ok: false, latencyMs: 0, error: 'Add an API key first (or choose Local Ollama).' };
  }
  try {
    const { parsed, latencyMs, rawPreview } = await callFastJSON({
      config,
      systemPrompt: 'Return ONLY {"ok":true}',
      userPrompt: 'ping',
      maxTokens: 160,
      timeoutMs: 10000,
    });
    return {
      ok: Boolean(parsed),
      latencyMs,
      error: parsed ? '' : `Invalid JSON (${rawPreview || 'no output'})`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: 0,
      error: err?.name === 'AbortError' ? 'Timed out (10s)' : (err?.message || 'Connection failed'),
    };
  }
}

/**
 * Tests every configured entry in the rotation pool concurrently and updates cooldowns.
 */
export async function testAllProviders(config) {
  const candidates = buildRotationCandidates(config);
  if (!candidates.length) return [];
  return Promise.all(
    candidates.map(async (c) => {
      try {
        const { parsed, latencyMs, rawPreview } = await callFastJSON({
          config: c,
          systemPrompt: 'Return ONLY {"ok":true}',
          userPrompt: 'ping',
          maxTokens: 160,
          timeoutMs: 10000,
        });
        if (parsed) {
          clearCooldown(c.id);
          return { id: c.id, slotId: c.slotId, label: c.label, model: c.model, ok: true, latencyMs, error: '' };
        }
        return {
          id: c.id,
          slotId: c.slotId,
          label: c.label,
          model: c.model,
          ok: false,
          latencyMs,
          error: `Invalid JSON (${rawPreview || 'no output'})`,
        };
      } catch (err) {
        const status = parseStatusCode(err);
        setCooldown(c.id, status, err?.message || 'error');
        return {
          id: c.id,
          slotId: c.slotId,
          label: c.label,
          model: c.model,
          ok: false,
          latencyMs: 0,
          error: err?.name === 'AbortError' ? 'Timed out (10s)' : (err?.message || 'Failed'),
        };
      }
    })
  );
}
