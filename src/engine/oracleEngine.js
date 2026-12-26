/**
 * The Oracle — Collective Repository Hybrid RAG & Conversational Engine.
 * Lets you converse directly with your ENTIRE vault (every Scroll, PDF page,
 * DOCX, CSV, tag, and typed relationship edge).
 *
 * Works 100% offline with zero API key via BM25 + TF-IDF passage retrieval,
 * 1-hop graph tension expansion, and structured cited synthesis.
 * Seamlessly upgrades to live LLM answers when a BYO key is configured in Settings.
 */

import { EDGE_TYPE_MAP } from '../db/schema';
import { stem, tokenize } from './cognitive';
import { loadAIConfig } from './councilEngine';

/**
 * Splits every note into crisp retrievable chunks, preserving `## Page N` PDF sections.
 */
export function buildPassageChunks(notes) {
  const chunks = [];
  for (const note of notes) {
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
        chunks.push({ noteId: note.id, noteTitle: note.title, domainId: note.domainId, tags: note.tags || [], section, text });
      } else {
        for (let i = 0; i < text.length; i += 680) {
          const slice = text.slice(i, i + 780).trim();
          if (slice.length >= 40) {
            chunks.push({ noteId: note.id, noteTitle: note.title, domainId: note.domainId, tags: note.tags || [], section, text: slice });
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
        noteTitle: note.title,
        domainId: note.domainId,
        tags: note.tags || [],
        section: 'Title',
        text: raw.slice(0, 600).trim() || note.title,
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

  // Document frequency across chunks
  const df = new Map();
  const chunkTokensList = chunks.map((ch) => {
    const toks = tokenize(`${ch.noteTitle} ${ch.tags.join(' ')} ${ch.section} ${ch.text}`);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { tf, len: toks.length || 1 };
  });

  const avgLen = chunkTokensList.reduce((acc, x) => acc + x.len, 0) / N;
  const k1 = 1.4;
  const b = 0.72;

  const scored = [];
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    const { tf, len } = chunkTokensList[i];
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
      // Title match bonus
      if (tokenize(ch.noteTitle).includes(qt)) score += 1.65;
      if (ch.tags.some((t) => stem(t) === qt)) score += 0.9;
    }

    // Exact phrase match bonus
    if (qClean.length >= 4 && ch.text.toLowerCase().includes(qClean)) score += 2.8;
    if (qClean.length >= 4 && ch.noteTitle.toLowerCase().includes(qClean)) score += 3.5;

    if (score > 0.15) {
      scored.push({ ...ch, score, matchedTerms, matchRatio: qTokens.length ? matchedTerms / qTokens.length : 1 });
    }
  }

  // Fallback for broad overview questions ("summarize my vault", "what do I have")
  const isOverview = /\b(overview|summarize|summary|all\s+scrolls?|all\s+files?|what\s+(is|are)\s+in|everything|collective|inventory|list\s+my)\b/i.test(qClean);
  if ((!scored.length || isOverview) && scopedNotes.length) {
    const topHubs = index.hubs
      .filter((h) => !domainFilter || h.note.domainId === domainFilter)
      .slice(0, limit);
    const fallbackPassages = topHubs.map((h) => {
      const ch = chunks.find((c) => c.noteId === h.note.id) || {
        noteId: h.note.id,
        noteTitle: h.note.title,
        domainId: h.note.domainId,
        section: 'Overview',
        text: (h.note.content || '').slice(0, 400),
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
function buildLocalOracleAnswer(query, retrieval, index, domains) {
  const { passages, relatedEdges, isOverview } = retrieval;
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  if (!passages.length) {
    return `I searched every Scroll and extracted PDF page in your vault, but found no passages matching **"${query}"**.\n\nTry:\n- Using broader keywords or a Scroll title\n- Asking **"Summarize everything in my vault"** for a collective overview\n- Importing relevant PDFs or notes via **Settings → Vault I/O**`;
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
    lines.push(`### Collective Repository Snapshot`);
    lines.push(`Your Keep holds **${index.noteMap.size} Scrolls** across ${domSummary || 'your Chambers'}, connected by **${index.edges.length} relationships** (${index.contradictions.length} tension${index.contradictions.length === 1 ? '' : 's'}).`);
    lines.push('');
    lines.push('**Key Scrolls & Passages:**');
  } else {
    lines.push(`Across your collective vault, **${uniqueNotes.length} Scroll${uniqueNotes.length === 1 ? '' : 's'}** speak directly to **"${query}"**:`);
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
    lines.push('**Active Tensions & Contradictions in Graph:**');
    for (const e of tensions.slice(0, 4)) {
      const a = index.noteMap.get(e.sourceId);
      const b = index.noteMap.get(e.targetId);
      if (!a || !b) continue;
      lines.push(`- [[${a.title}]] *${EDGE_TYPE_MAP[e.type]?.verb || e.type}* [[${b.title}]]${e.rationale ? ` — ${e.rationale}` : ''}`);
    }
  } else if (otherEdges.length > 0) {
    lines.push('');
    lines.push('**Connected Thread Inside Your Graph:**');
    for (const e of otherEdges) {
      const a = index.noteMap.get(e.sourceId);
      const b = index.noteMap.get(e.targetId);
      if (!a || !b) continue;
      lines.push(`- [[${a.title}]] *${EDGE_TYPE_MAP[e.type]?.verb || e.type}* [[${b.title}]]`);
    }
  }

  lines.push('');
  lines.push('*Running in local offline synthesis mode. Add your own API key in **Settings → AI Bridge** to switch The Oracle to full generative LLM conversation over these exact cited passages.*');
  return lines.join('\n');
}

/**
 * Main entry point: answers a conversational turn over the collective repo.
 * Automatically uses live BYO-LLM if configured, otherwise crisp local cited synthesis.
 */
export async function askOracle({ query, history = [], notes, index, domains, domainFilter = null }) {
  const retrieval = retrievePassages(query, notes, index, { limit: 8, domainFilter });
  const cfg = loadAIConfig();
  const hasAI = Boolean(cfg?.apiKey || cfg?.provider === 'ollama');

  if (!hasAI) {
    return {
      text: buildLocalOracleAnswer(query, retrieval, index, domains),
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
      return a && b ? `- [[${a}]] ${EDGE_TYPE_MAP[e.type]?.verb || e.type} [[${b}]]${e.rationale ? ` (${e.rationale})` : ''}` : null;
    })
    .filter(Boolean)
    .join('\n');

  const systemPrompt = `You are The Oracle, the collective intelligence of the user's personal knowledge repository ("The Red Keep").
Answer using ONLY the retrieved Scrolls, PDF pages, and graph relationships below.
Always cite sources inline using exact [[Scroll Title]] wikilink syntax (e.g., [[${retrieval.passages[0]?.noteTitle || 'Scroll Title'}]]) and include page references when given.
Be incisive, structured, analytical, and honest whenever the vault lacks evidence to answer something.`;

  const recentTurns = history.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content.slice(0, 1000),
  }));

  const augmentedUserMsg = `Question: ${query}\n\n--- RETRIEVED REPOSITORY PASSAGES ---\n${contextText || '(No matching passages found)'}\n\n--- GRAPH RELATIONSHIPS ---\n${edgeText || '(None)'}`;

  if (cfg.provider === 'gemini') {
    const model = cfg.model || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const contents = [
      ...recentTurns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
      { role: 'user', parts: [{ text: augmentedUserMsg }] },
    ];
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.45, maxOutputTokens: 900 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error (${res.status}): ${(await res.text()).slice(0, 160)}`);
    const data = await res.json();
    return {
      text: data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Empty response from Gemini.',
      mode: 'ai',
      model,
      citations: retrieval.passages,
      relatedEdges: retrieval.relatedEdges,
    };
  }

  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  const res = await fetch(cfg.endpoint || 'https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model || 'gpt-4o-mini',
      temperature: 0.45,
      max_tokens: 900,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentTurns,
        { role: 'user', content: augmentedUserMsg },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI API error (${res.status}): ${(await res.text()).slice(0, 160)}`);
  const data = await res.json();
  return {
    text: data?.choices?.[0]?.message?.content?.trim() || 'Empty response from model.',
    mode: 'ai',
    model: cfg.model || 'gpt-4o-mini',
    citations: retrieval.passages,
    relatedEdges: retrieval.relatedEdges,
  };
}
