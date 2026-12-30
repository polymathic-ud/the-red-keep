/**
 * Ultra-Fast LLM Router for The Red Keep.
 * Supports FREE API-key providers (zero Mac install!) AND optimized Local Ollama:
 *  - Groq Free Tier (sub-second LPU, no credit card, openai/gpt-oss-20b)
 *  - Google Gemini Free Tier
 *  - OpenRouter (:free open models)
 *  - Local Ollama (keep_alive: "30m", format: "json", num_ctx: 1536, temperature: 0)
 *  - Ollama Cloud (Pay-as-you-go API key)
 *
 * Includes persistent hash caching, strict 8s AbortController timeout,
 * tiny compact JSON payloads, and silent fallback to Unified Local Engine v2.
 */

export const AI_PRESETS = [
  {
    id: 'groq',
    label: 'Groq (Free API)',
    provider: 'openai_compat',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-20b',
    keyHint: 'gsk_… (free at console.groq.com — no card)',
    note: 'Fastest free cloud API (~300–600 ms). No local install needed.',
  },
  {
    id: 'gemini',
    label: 'Gemini (Free API)',
    provider: 'gemini',
    endpoint: '',
    model: 'gemini-2.0-flash',
    keyHint: 'AIza… (free at aistudio.google.com)',
    note: 'Generous free tier & great legal/debate nuance. No local install.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (:free)',
    provider: 'openai_compat',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    keyHint: 'sk-or-… (free models at openrouter.ai)',
    note: 'Zero-cost gateway to rotating :free open models.',
  },
  {
    id: 'ollama_local',
    label: 'Local Ollama',
    provider: 'ollama',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    model: 'qwen2.5:3b',
    keyHint: '',
    note: 'Unlimited $0 offline on your Mac (uses keep_alive + compact ctx for max speed).',
  },
  {
    id: 'ollama_cloud',
    label: 'Ollama Cloud',
    provider: 'openai_compat',
    endpoint: 'https://ollama.com/v1/chat/completions',
    model: 'qwen3:8b',
    keyHint: 'Ollama Cloud API key (ollama.com/settings/keys)',
    note: 'No local install; requires Ollama Cloud credits.',
  },
];

const CACHE_KEY = 'rk_llm_cls_cache';
const MAX_CACHE = 250;

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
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

export function isAIConfigured(cfg) {
  if (!cfg) return false;
  if (cfg.provider === 'ollama') return Boolean((cfg.endpoint || 'http://localhost:11434').trim());
  return Boolean(cfg.apiKey && String(cfg.apiKey).trim().length >= 8);
}

export function shouldUseAIForSorting(cfg) {
  return Boolean(isAIConfigured(cfg) && cfg.autoSortEnabled !== false);
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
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

/**
 * Fires a minimal, ultra-fast JSON-mode completion request to whichever provider
 * the user configured (Groq / Gemini / OpenRouter / Local Ollama / Ollama Cloud).
 */
async function callFastJSON({ config, systemPrompt, userPrompt, maxTokens = 180, timeoutMs = 8000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();

  try {
    if (config.provider === 'gemini') {
      const model = config.model || 'gemini-2.0-flash';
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
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return { parsed: extractJsonObject(text), latencyMs: Math.round(performance.now() - t0) };
    }

    const isLocalOllama =
      config.provider === 'ollama' ||
      /^https?:\/\/(localhost|127\.0\.0\.1):11434/i.test(config.endpoint || '');

    // Use native Ollama /api/chat when talking to localhost Ollama for keep_alive + num_ctx speed flags!
    if (isLocalOllama) {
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
            num_ctx: 1536,
          },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = await res.json();
      return {
        parsed: extractJsonObject(data?.message?.content || ''),
        latencyMs: Math.round(performance.now() - t0),
      };
    }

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

    if (!res.ok) throw new Error(`AI API HTTP ${res.status}`);
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return { parsed: extractJsonObject(text), latencyMs: Math.round(performance.now() - t0) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Classifies a note into the best Sector (+ optional new Sector profile & clean tags)
 * using the configured fast LLM. Returns null cleanly on timeout/error/offline.
 */
export async function classifyWithLLM(doc, domains, existingTags = [], config, allowNewTags = true) {
  if (!shouldUseAIForSorting(config) || !domains?.length) return null;

  const sectorList = domains.map((d) => ({
    id: d.id,
    name: d.name,
    focus: d.subtitle || '',
    kw: Array.isArray(d.keywords) ? d.keywords.slice(0, 8) : [],
    areas: Array.isArray(d.areas) ? d.areas.slice(0, 6) : [],
  }));

  const snippet = String(doc.content || '').slice(0, 900);
  const cacheSig = fnv1a(JSON.stringify({
    t: doc.title,
    s: doc.source || '',
    c: snippet,
    d: sectorList.map((s) => `${s.id}:${s.name}:${s.kw.join(',')}`),
    ant: allowNewTags,
  }));

  const cache = readCache();
  if (cache[cacheSig]) return { ...cache[cacheSig], fromCache: true };

  const systemPrompt =
    'You classify knowledge-vault notes into the single best Sector. Respond ONLY with strict JSON. ' +
    'Schema: {"domainId":"<existing id or NEW>","area":"<matching area or empty>","confidence":0.0-1.0,' +
    '"reason":"<short 6-12 word reason>",' +
    '"newSector":{"name":"","subtitle":"","description":"","keywords":[""]},' +
    '"tags":["max 3 concise lowercase hyphenated topic tags, NEVER generic words like pdf/note/page/section/document/article/2024"]}. ' +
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
    const { parsed, latencyMs } = await callFastJSON({
      config,
      systemPrompt,
      userPrompt,
      maxTokens: 200,
      timeoutMs: 8500,
    });
    if (!parsed || typeof parsed !== 'object') return null;

    const validIds = new Set(domains.map((d) => d.id));
    const isNew = parsed.domainId === 'NEW' || (parsed.domainId && !validIds.has(parsed.domainId));
    const result = {
      domainId: isNew ? null : parsed.domainId,
      needsNewSector: isNew,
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
      fromLLM: true,
    };

    cache[cacheSig] = result;
    writeCache(cache);
    return result;
  } catch {
    return null;
  }
}

/**
 * Generates a crisp Subtitle, Description, and Signal Keywords for a Sector
 * inferred straight from its title (plus optional sample context).
 */
export async function generateSectorProfileWithLLM(title, sampleContext = '', config) {
  if (!isAIConfigured(config) || !title?.trim()) return null;
  const systemPrompt =
    'Given a knowledge-vault Sector title, infer its main focus and return ONLY strict JSON: ' +
    '{"subtitle":"<3-5 word focus>","description":"<1 concise sentence describing what notes belong here>",' +
    '"keywords":["8-12 lowercase high-signal terms/phrases for auto-sorting"]}.';
  const userPrompt = JSON.stringify({ title: title.trim(), sample: String(sampleContext || '').slice(0, 500) });

  try {
    const { parsed, latencyMs } = await callFastJSON({
      config,
      systemPrompt,
      userPrompt,
      maxTokens: 160,
      timeoutMs: 7000,
    });
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      subtitle: String(parsed.subtitle || '').trim(),
      description: String(parsed.description || '').trim(),
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean).slice(0, 14)
        : [],
      latencyMs,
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
  if (!isAIConfigured(config)) {
    return { ok: false, latencyMs: 0, error: 'Add an API key first (or choose Local Ollama).' };
  }
  try {
    const { parsed, latencyMs } = await callFastJSON({
      config,
      systemPrompt: 'Return ONLY {"ok":true}',
      userPrompt: 'ping',
      maxTokens: 120,
      timeoutMs: 8000,
    });
    return { ok: Boolean(parsed), latencyMs, error: parsed ? '' : 'Invalid JSON reply' };
  } catch (err) {
    return {
      ok: false,
      latencyMs: 0,
      error: err?.name === 'AbortError' ? 'Timed out (8s)' : (err?.message || 'Connection failed'),
    };
  }
}
