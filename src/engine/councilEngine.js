import { COUNCIL_SEATS } from '../db/schema';
import { cosineSimilarity, extractKeywords, findRelatedNotes } from './cognitive';

/**
 * Generates deeply vault-aware Small Council prompts by colliding the session's
 * question and focus notes against real TF-IDF neighbors, contradictions, and
 * distant cross-domain notes from the user's Red Keep archive.
 */
export function buildCouncilPrompts(session, notes, index, domains) {
  const focusNotes = (session.focusNoteIds || [])
    .map((id) => index.noteMap.get(id))
    .filter(Boolean);

  const primary = focusNotes[0] || null;
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  // Find contradictions touching any focus note
  const activeContradictions = [];
  for (const fn of focusNotes) {
    for (const e of index.edges) {
      if ((e.type === 'contradicts' || e.type === 'questions') && (e.sourceId === fn.id || e.targetId === fn.id)) {
        const otherId = e.sourceId === fn.id ? e.targetId : e.sourceId;
        const other = index.noteMap.get(otherId);
        if (other) {
          activeContradictions.push({ a: fn, b: other, edge: e });
        }
      }
    }
  }

  // Find a genuinely distant cross-domain note for lateral collision
  let distantNote = null;
  if (primary) {
    const candidates = notes
      .filter((n) => n.id !== primary.id && !focusNotes.some((f) => f.id === n.id) && n.domainId !== primary.domainId)
      .map((n) => ({ note: n, sim: cosineSimilarity(primary.id, n.id, index) }))
      .sort((a, b) => a.sim - b.sim);
    if (candidates.length) {
      // Pick near the lower-middle so it's surprising yet potentially bridgeable
      const idx = Math.min(candidates.length - 1, Math.floor(candidates.length * 0.28));
      distantNote = candidates[idx].note;
    }
  } else if (notes.length > 0) {
    distantNote = notes[Math.floor(notes.length / 2)];
  }

  // Find strongest related note outside focus set
  const relatedOutside = primary
    ? findRelatedNotes(primary.id, notes, index, 6).find((r) => !focusNotes.some((f) => f.id === r.note.id))?.note
    : null;

  const focusKeywords = primary ? extractKeywords(primary, index, 3) : [];
  const questionLabel = session.question?.trim() || (primary ? primary.title : 'this subject');

  const promptsBySeat = {};
  for (const seat of COUNCIL_SEATS) {
    const basePrompt = seat.prompts[(session.promptSeed || 0) % seat.prompts.length];
    let contextual = basePrompt;

    if (seat.id === 'creative' && distantNote) {
      const domName = domainMap.get(distantNote.domainId)?.name || 'a distant chamber';
      contextual = `Cross-Domain Collision: How does «${distantNote.title}» (from ${domName}) unexpectedly mirror or unlock "${questionLabel}"? ${basePrompt}`;
    } else if (seat.id === 'systems' && primary) {
      const degree = index.undirMap.get(primary.id)?.size || 0;
      contextual = `«${primary.title}» currently touches ${degree} linked concept${degree === 1 ? '' : 's'}. If you amplify this thesis tenfold across those loops, what breaks first? ${basePrompt}`;
    } else if (seat.id === 'analytical' && relatedOutside) {
      contextual = `Compare against «${relatedOutside.title}» (your closest neighboring scroll). Where do their underlying mechanisms diverge—and what observation would falsify your favored view?`;
    } else if (seat.id === 'critical' && activeContradictions.length > 0) {
      const c = activeContradictions[0];
      contextual = `Active Vault Tension: «${c.a.title}» is flagged against «${c.b.title}»${c.edge.rationale ? ` ("${c.edge.rationale}")` : ''}. Steelman the side you are currently resisting most.`;
    } else if (seat.id === 'first_principles' && focusKeywords.length > 0) {
      contextual = `Strip away the vocabulary (${focusKeywords.join(', ')}). State the irreducible constraint underneath "${questionLabel}" using plain physical or logical terms.`;
    } else if (seat.id === 'synthesis' && focusNotes.length >= 2) {
      contextual = `You are colliding ${focusNotes.map((n) => `«${n.title}»`).join(' × ')}. Compress their synthesis into one memorable, actionable Decree under 25 words.`;
    }

    promptsBySeat[seat.id] = {
      prompt: contextual,
      distantNote,
      relatedNote: relatedOutside,
      contradiction: activeContradictions[0] || null,
    };
  }

  return promptsBySeat;
}

/**
 * Generates an instant offline dialectical synthesis draft combining all filled Council entries.
 */
export function compileLocalSynthesis(session, focusNotes) {
  const filled = COUNCIL_SEATS.filter((s) => (session.entries?.[s.id] || '').trim().length > 0);
  if (!filled.length) {
    return 'Fill at least one Council seat to distill a synthesis draft.';
  }
  const refs = focusNotes.map((n) => `[[${n.title}]]`).join(', ');
  const parts = [];
  parts.push(`**Core Question:** ${session.question || session.title}`);
  if (refs) parts.push(`**Source Scrolls:** ${refs}`);
  parts.push('');
  parts.push('**Distilled Position:**');
  for (const s of filled) {
    const firstSentence = session.entries[s.id].trim().split(/(?<=[.!?])\s+/)[0].slice(0, 220);
    parts.push(`- *${s.title} (${s.lens}):* ${firstSentence}`);
  }
  return parts.join('\n');
}

/**
 * Optional BYO-LLM caller (user configures their own key in Settings; stored ONLY in localStorage).
 * Supports OpenAI-compatible chat completions endpoint (OpenAI, OpenRouter, Groq, local Ollama, etc.)
 * and Google Gemini REST API.
 */
export function loadAIConfig() {
  const fallback = {
    provider: 'openai_compat',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-20b',
    apiKey: '',
    autoSortEnabled: true,
  };
  try {
    const raw = localStorage.getItem('rk_ai_config');
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function saveAIConfig(cfg) {
  localStorage.setItem('rk_ai_config', JSON.stringify(cfg));
}

export async function invokeCouncilAI({ config, seat, session, focusNotes, promptText }) {
  if (!config?.apiKey && config?.provider !== 'ollama') {
    throw new Error('No API key configured. Open Settings → AI Bridge to add your own key, or use the offline Council prompts.');
  }

  const contextBlock = focusNotes
    .map((n) => `### Note: ${n.title}\n${(n.content || '').slice(0, 900)}`)
    .join('\n\n');

  const systemPrompt = `You are the ${seat.title} (${seat.lens}) on the user's Small Council inside their personal second brain. ${seat.summary} Be sharp, concise, original, and intellectually fearless (3-5 crisp sentences, zero fluff or roleplay theatrics).`;
  const userPrompt = `Council Question: ${session.question || session.title}\n\nGuiding Lens Prompt: ${promptText}\n\nRelevant Notes from Vault:\n${contextBlock || '(No focus notes attached)'}`;

  if (config.provider === 'gemini') {
    const model = config.model || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.75, maxOutputTokens: 450 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error (${res.status}): ${(await res.text()).slice(0, 180)}`);
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Empty response from Gemini.';
  }

  const isLocalOllama =
    config.provider === 'ollama' ||
    /^https?:\/\/(localhost|127\.0\.0\.1):11434/i.test(config.endpoint || '');

  if (isLocalOllama) {
    const base = (config.endpoint || 'http://localhost:11434')
      .replace(/\/v1\/chat\/completions\/?$/i, '')
      .replace(/\/api\/chat\/?$/i, '')
      .replace(/\/+$/, '');
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model || 'qwen2.5:3b',
        stream: false,
        keep_alive: '30m',
        options: { temperature: 0.6, num_predict: 420, num_ctx: 3072 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama error (${res.status}): ${(await res.text()).slice(0, 180)}`);
    const data = await res.json();
    return data?.message?.content?.trim() || 'Empty response from Ollama.';
  }

  // OpenAI-compatible (Groq, OpenRouter, Ollama Cloud, OpenAI, etc.)
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  if ((config.endpoint || '').includes('openrouter.ai')) {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'The Red Keep';
  }
  const res = await fetch(config.endpoint || 'https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: config.model || 'openai/gpt-oss-20b',
      temperature: 0.7,
      max_tokens: 450,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI API error (${res.status}): ${(await res.text()).slice(0, 180)}`);
  const data = await res.json();
  return data?.choices?.[0]?.message?.content?.trim() || 'Empty response from model.';
}
