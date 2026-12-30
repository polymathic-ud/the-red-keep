/**
 * The Oracle — Collective Repository Hybrid RAG & Conversational Engine.
 * Lets you converse directly with your ENTIRE vault (every Scroll, PDF page,
 * DOCX, CSV, tag, and typed relationship edge).
 *
 * Works 100% offline with zero API key via BM25 + TF-IDF passage retrieval,
 * 1-hop graph tension expansion, and structured cited synthesis.
 * Seamlessly upgrades to live LLM answers when a BYO key is configured in Settings.
 */

import { EDGE_TYPE_MAP as DEFAULT_EDGE_TYPE_MAP } from '../db/schema';
import { stem, tokenize } from './cognitive';
import { loadAIConfig } from './councilEngine';
import { isAIConfigured } from './llmRouter';

/**
 * Splits every note into crisp retrievable chunks, preserving `## Page N` PDF sections.
 */
export function buildPassageChunks(notes) {
  const chunks = [];
  for (const note of notes) {
    const safeTitle = String(note.title || 'Untitled');
    const safeTags = Array.isArray(note.tags) ? note.tags.map((t) => String(t || '')) : [];
    const raw = String(note.content || '').replace(/\r\n/g, '\n');
    const lines = raw.split('\n');
    let section = 'Overview';
    let buffer = [];

    const flush = () => {
      const text = buffer.join(' ').replace(/\s+/g, ' ').trim();
      buffer = [];
      if (text.length < 30) return;
      // Sub-chunk very long sections (~750 chars each)
      if (text.length <= 820) {
        chunks.push({ noteId: note.id, noteTitle: safeTitle, domainId: note.domainId, tags: safeTags, section, text });
      } else {
        for (let i = 0; i < text.length; i += 680) {
          const slice = text.slice(i, i + 780).trim();
          if (slice.length >= 40) {
            chunks.push({ noteId: note.id, noteTitle: safeTitle, domainId: note.domainId, tags: safeTags, section, text: slice });
          }
        }
      }
    };

    for (const line of lines) {
      const hMatch = line.match(/^#{1,3}\s+(.+)$/);
      if (hMatch) {
        flush();
        section = hMatch[1].trim();
        continue;
      }
      if (!line.trim()) {
        if (buffer.join(' ').length > 260) flush();
        continue;
      }
      if (/^---+$/.test(line.trim())) {
        flush();
        continue;
      }
      buffer.push(line.replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, t, a) => a || t).trim());
    }
    flush();

    if (!chunks.some((c) => c.noteId === note.id)) {
      chunks.push({
        noteId: note.id,
        noteTitle: safeTitle,
        domainId: note.domainId,
        tags: safeTags,
        section: 'Title',
        text: raw.slice(0, 600).trim() || safeTitle,
      });
    }
  }
  return chunks;
}

/**
 * Hybrid BM25-inspired + title/tag + graph-expansion retriever over the entire vault.
 */
export function retrievePassages(query, notes, index, opts = {}) {
  const limit = opts.limit ?? 8;
  const domainFilter = opts.domainFilter || null;
  const qClean = String(query || '').trim().toLowerCase();
  const qTokens = Array.from(new Set(tokenize(query)));
  if (!qTokens.length && !qClean) return { passages: [], relatedEdges: [] };

  const scopedNotes = domainFilter ? notes.filter((n) => n.domainId === domainFilter) : notes;
  const chunks = buildPassageChunks(scopedNotes);
  const N = chunks.length || 1;

  // Document frequency across chunks (precompute title tokens once per chunk)
  const df = new Map();
  const chunkTokensList = chunks.map((ch) => {
    const titleToks = new Set(tokenize(ch.noteTitle));
    const tagStems = new Set(ch.tags.map((t) => stem(t)));
    const toks = tokenize(`${ch.noteTitle} ${ch.tags.join(' ')} ${ch.section} ${ch.text}`);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { tf, len: toks.length || 1, titleToks, tagStems };
  });

  const avgLen = chunkTokensList.reduce((acc, x) => acc + x.len, 0) / N;
  const k1 = 1.4;
  const b = 0.72;

  const scored = [];
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    const { tf, len, titleToks, tagStems } = chunkTokensList[i];
    let score = 0;
    let matchedTerms = 0;

    for (const qt of qTokens) {
      const freq = tf.get(qt) || 0;
      if (freq > 0) {
        matchedTerms++;
        const idf = Math.log(1 + (N - (df.get(qt) || 0) + 0.5) / ((df.get(qt) || 0) + 0.5));
        const bm25 = idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (len / avgLen))));
        score += bm25;
      }
      if (titleToks.has(qt)) score += 1.65;
      if (tagStems.has(qt)) score += 0.9;
    }

    // Exact phrase match bonus
    if (qClean.length >= 4 && ch.text.toLowerCase().includes(qClean)) score += 2.8;
    if (qClean.length >= 4 && ch.noteTitle.toLowerCase().includes(qClean)) score += 3.5;

    if (score > 0.15) {
      scored.push({ ...ch, score, matchedTerms, matchRatio: qTokens.length ? matchedTerms / qTokens.length : 1 });
    }
  }

  // Fallback for broad overview questions ("summarize my vault", "what do I have")
  const isOverview = /\b(overview|summarize|summary|all\s+notes?|all\s+scrolls?|all\s+files?|what\s+(is|are)\s+in|everything|collective|inventory|list\s+my)\b/i.test(qClean);
  if ((!scored.length || isOverview) && scopedNotes.length) {
    const topHubs = index.hubs
      .filter((h) => !domainFilter || h.note.domainId === domainFilter)
      .slice(0, limit);
    const fallbackPassages = topHubs.map((h) => {
      const ch = chunks.find((c) => c.noteId === h.note.id) || {
        noteId: h.note.id,
        noteTitle: String(h.note.title || 'Untitled'),
        domainId: h.note.domainId,
        section: 'Overview',
        text: String(h.note.content || '').slice(0, 400),
      };
      return { ...ch, score: 1 + h.centrality, matchedTerms: 1, matchRatio: 1 };
    });
    const usedIds = new Set(fallbackPassages.map((p) => p.noteId));
    const relatedEdges = index.edges.filter((e) => usedIds.has(e.sourceId) || usedIds.has(e.targetId)).slice(0, 10);
    return { passages: fallbackPassages, relatedEdges, isOverview: true };
  }

  // Keep diverse chunks (at most 2 per note so the whole repo speaks!)
  scored.sort((a, b) => b.score - a.score);
  const perNoteCount = new Map();
  const selected = [];
  for (const ch of scored) {
    const c = perNoteCount.get(ch.noteId) || 0;
    if (c >= 2) continue;
    perNoteCount.set(ch.noteId, c + 1);
    selected.push(ch);
    if (selected.length >= limit) break;
  }

  const maxScore = selected[0]?.score || 1;
  const normalized = selected.map((p) => ({
    ...p,
    pct: Math.min(99, Math.max(12, Math.round((p.score / maxScore) * 95))),
  }));

  const hitIds = new Set(normalized.map((p) => p.noteId));
  const relatedEdges = index.edges
    .filter((e) => hitIds.has(e.sourceId) || hitIds.has(e.targetId))
    .slice(0, 12);

  return { passages: normalized, relatedEdges, isOverview: false };
}

/**
 * Generates an insightful, cleanly cited offline answer grounded strictly in retrieved passages & graph edges.
 */
function buildLocalOracleAnswer(query, retrieval, index, domains, edgeTypeMap = DEFAULT_EDGE_TYPE_MAP) {
  const { passages, relatedEdges, isOverview } = retrieval;
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  if (!passages.length) {
    return `I searched every note and extracted PDF page in your vault, but found no passages matching **"${query}"**.\n\nTry:\n- Using broader keywords or a note title\n- Asking **"Summarize everything in my vault"** for a collective overview\n- Importing relevant PDFs or notes via **Settings → Uploads & Backups**`;
  }

  const uniqueNotes = [];
  const seen = new Set();
  for (const p of passages) {
    if (!seen.has(p.noteId)) {
      seen.add(p.noteId);
      uniqueNotes.push(index.noteMap.get(p.noteId));
    }
  }

  const lines = [];
  if (isOverview) {
    const domSummary = domains
      .map((d) => {
        const count = Array.from(index.noteMap.values()).filter((n) => n.domainId === d.id).length;
        return count > 0 ? `**${d.name}** (${count})` : null;
      })
      .filter(Boolean)
      .join(' · ');
    lines.push(`### Library Snapshot`);
    lines.push(`Your vault holds **${index.noteMap.size} notes** across ${domSummary || 'your sectors'}, connected by **${index.edges.length} links** (${index.contradictions.length} conflict${index.contradictions.length === 1 ? '' : 's'}).`);
    lines.push('');
    lines.push('**Key Notes & Passages:**');
  } else {
    lines.push(`Across your vault, **${uniqueNotes.length} note${uniqueNotes.length === 1 ? '' : 's'}** speak directly to **"${query}"**:`);
    lines.push('');
  }

  for (const p of passages.slice(0, 6)) {
    const note = index.noteMap.get(p.noteId);
    const domName = domainMap.get(note?.domainId)?.name;
    const excerpt = p.text.slice(0, 290).trim() + (p.text.length > 290 ? '…' : '');
    const secLabel = p.section && p.section !== 'Overview' ? ` *(${p.section})*` : '';
    lines.push(`- **[[${p.noteTitle}]]**${secLabel}${domName ? ` · *${domName}*` : ''}\n  > ${excerpt}`);
  }

  const tensions = relatedEdges.filter((e) => e.type === 'contradicts' || e.type === 'questions');
  const otherEdges = relatedEdges.filter((e) => e.type !== 'contradicts' && e.type !== 'questions').slice(0, 4);

  if (tensions.length > 0) {
    lines.push('');
    lines.push('**Active Tensions & Contradictions:**');
    for (const e of tensions.slice(0, 4)) {
      const a = index.noteMap.get(e.sourceId);
      const b = index.noteMap.get(e.targetId);
      if (!a || !b) continue;
      lines.push(`- [[${a.title}]] *${edgeTypeMap[e.type]?.verb || e.type}* [[${b.title}]]${e.rationale ? ` — ${e.rationale}` : ''}`);
    }
  } else if (otherEdges.length > 0) {
    lines.push('');
    lines.push('**Connected Graph Thread:**');
    for (const e of otherEdges) {
      const a = index.noteMap.get(e.sourceId);
      const b = index.noteMap.get(e.targetId);
      if (!a || !b) continue;
      lines.push(`- [[${a.title}]] *${edgeTypeMap[e.type]?.verb || e.type}* [[${b.title}]]`);
    }
  }

  lines.push('');
  lines.push('*Running in local offline search mode. Add a free API key (Groq / Gemini / OpenRouter) or choose Local Ollama in **Settings → AI Bridge** to enable full generative Q&A over these cited passages.*');
  return lines.join('\n');
}

/**
 * Main entry point: answers a conversational turn over the collective repo.
 * Automatically uses live BYO-LLM if configured, otherwise crisp local cited synthesis.
 */
export async function askOracle({
  query,
  history = [],
  notes,
  index,
  domains,
  domainFilter = null,
  edgeTypeMap = DEFAULT_EDGE_TYPE_MAP,
}) {
  const retrieval = retrievePassages(query, notes, index, { limit: 8, domainFilter });
  const cfg = loadAIConfig();
  const hasAI = isAIConfigured(cfg);

  if (!hasAI) {
    return {
      text: buildLocalOracleAnswer(query, retrieval, index, domains, edgeTypeMap),
      mode: 'local',
      citations: retrieval.passages,
      relatedEdges: retrieval.relatedEdges,
    };
  }

  // Build strict RAG prompt grounded in the user's collective repo
  const contextText = retrieval.passages
    .map((p, i) => `[Source ${i + 1}] [[${p.noteTitle}]] (${p.section}):\n${p.text}`)
    .join('\n\n');

  const edgeText = retrieval.relatedEdges
    .slice(0, 10)
    .map((e) => {
      const a = index.noteMap.get(e.sourceId)?.title;
      const b = index.noteMap.get(e.targetId)?.title;
      return a && b ? `- [[${a}]] ${edgeTypeMap[e.type]?.verb || e.type} [[${b}]]${e.rationale ? ` (${e.rationale})` : ''}` : null;
    })
    .filter(Boolean)
    .join('\n');

  const systemPrompt = `You are the collective library assistant inside the user's personal knowledge repository ("The Red Keep").
Answer using ONLY the retrieved notes, PDF pages, and graph relationships below.
Always cite sources inline using exact [[Note Title]] wikilink syntax (e.g., [[${retrieval.passages[0]?.noteTitle || 'Note Title'}]]) and include page references when given.
Be incisive, structured, analytical, and honest whenever the vault lacks evidence to answer something.`;

  const recentTurns = history.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 1000),
  }));

  const augmentedUserMsg = `Question: ${query}\n\n--- RETRIEVED REPOSITORY PASSAGES ---\n${contextText || '(No matching passages found)'}\n\n--- GRAPH RELATIONSHIPS ---\n${edgeText || '(None)'}`;

  const invokeCandidate = async (cand) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      if (cand.provider === 'gemini') {
        const model = cand.model || 'gemini-3.5-flash-lite';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cand.apiKey)}`;
        const contents = [
          ...recentTurns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
          { role: 'user', parts: [{ text: augmentedUserMsg }] },
        ];
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: { temperature: 0.45, maxOutputTokens: 900 },
          }),
        });
        if (!res.ok) {
          const err = new Error(`Gemini error (${res.status}): ${(await res.text()).slice(0, 160)}`);
          err.status = res.status;
          throw err;
        }
        const data = await res.json();
        return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Empty response from Gemini.';
      }

      const isLocalOllama =
        cand.provider === 'ollama' ||
        /^https?:\/\/(localhost|127\.0\.0\.1):11434/i.test(cand.endpoint || '');

      if (isLocalOllama) {
        const base = (cand.endpoint || 'http://localhost:11434')
          .replace(/\/v1\/chat\/completions\/?$/i, '')
          .replace(/\/api\/chat\/?$/i, '')
          .replace(/\/+$/, '');
        const res = await fetch(`${base}/api/chat`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: cand.model || 'qwen2.5:3b',
            stream: false,
            keep_alive: '30m',
            options: { temperature: 0.4, num_predict: 900, num_ctx: 4096 },
            messages: [
              { role: 'system', content: systemPrompt },
              ...recentTurns,
              { role: 'user', content: augmentedUserMsg },
            ],
          }),
        });
        if (!res.ok) {
          const err = new Error(`Ollama error (${res.status}): ${(await res.text()).slice(0, 160)}`);
          err.status = res.status;
          throw err;
        }
        const data = await res.json();
        return data?.message?.content?.trim() || 'Empty response from Ollama.';
      }

      const endpoint = cand.endpoint || 'https://api.groq.com/openai/v1/chat/completions';
      const model = cand.model || 'openai/gpt-oss-20b';
      const headers = { 'Content-Type': 'application/json' };
      if (cand.apiKey) headers.Authorization = `Bearer ${cand.apiKey}`;
      if (endpoint.includes('openrouter.ai') && typeof window !== 'undefined') {
        headers['HTTP-Referer'] = window.location.origin;
        headers['X-Title'] = 'The Red Keep';
      }
      const payload = {
        model,
        temperature: 0.45,
        max_tokens: 900,
        messages: [
          { role: 'system', content: systemPrompt },
          ...recentTurns,
          { role: 'user', content: augmentedUserMsg },
        ],
      };
      if (endpoint.includes('api.groq.com') && /gpt-oss/i.test(model)) {
        payload.reasoning_effort = 'low';
        payload.max_tokens = 1200;
      }

      let res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers,
        body: JSON.stringify(payload),
      });
      if (res.status === 400 && payload.reasoning_effort) {
        delete payload.reasoning_effort;
        res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify(payload),
        });
      }
      if (!res.ok) {
        const err = new Error(`AI API error (${res.status}): ${(await res.text()).slice(0, 160)}`);
        err.status = res.status;
        throw err;
      }
      const data = await res.json();
      return data?.choices?.[0]?.message?.content?.trim() || 'Empty response from model.';
    } finally {
      clearTimeout(timer);
    }
  };

  const { value: text, candidate } = await callWithRotation(cfg, invokeCandidate);
  return {
    text,
    mode: 'ai',
    model: candidate.model,
    citations: retrieval.passages,
    relatedEdges: retrieval.relatedEdges,
  };
}
