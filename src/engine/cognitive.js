/**
 * Local Cognitive Engine for The Red Keep.
 * Implements real client-side information retrieval & graph theory:
 *  - Stopword removal + lightweight Porter-inspired suffix stemming
 *  - TF-IDF sparse vectorization & cosine similarity
 *  - Hybrid similarity (TF-IDF semantic overlap + 2-hop graph adjacency + tag overlap)
 *  - Power-iteration PageRank centrality (Crown Hub ranking)
 *  - BFS shortest conceptual path ("Hidden Bridge" discovery)
 *  - Unlinked mention detection across titles & aliases
 *  - Orphan, broken-link, and contradiction diagnostics
 */

import { extractWikilinks, resolveNoteByTitleOrAlias } from './wikilinkParser';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by', 'can', 'could',
  'did', 'do', 'does', 'doing', 'done', 'down', 'during', 'each', 'even', 'every', 'few',
  'for', 'from', 'further', 'get', 'got', 'had', 'has', 'have', 'having', 'he', 'her',
  'here', 'hers', 'herself', 'him', 'himself', 'his', 'how', 'if', 'in', 'into', 'is',
  'it', 'its', 'itself', 'just', 'like', 'make', 'many', 'may', 'me', 'might', 'more',
  'most', 'much', 'must', 'my', 'myself', 'no', 'nor', 'not', 'now', 'of', 'off', 'on',
  'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same',
  'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their', 'theirs', 'them',
  'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too',
  'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which',
  'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your', 'yours', 'yourself',
  'also', 'often', 'one', 'two', 'three', 'thing', 'things', 'way', 'ways', 'really', 'still',
  'well', 'use', 'used', 'using', 'without', 'within', 'between', 'because', 'before', 'after',
]);

export function stem(word) {
  let w = word.toLowerCase();
  if (w.length <= 3) return w;
  if (w.endsWith('ization')) return w.slice(0, -5) + 'e';
  if (w.endsWith('ational')) return w.slice(0, -5) + 'e';
  if (w.endsWith('tional') && w.length > 7) return w.slice(0, -2).slice(0, -3) + 't';
  if (w.endsWith('fulness')) return w.slice(0, -4);
  if (w.endsWith('ousness')) return w.slice(0, -4);
  if (w.endsWith('iveness')) return w.slice(0, -4);
  if (w.endsWith('ement') && w.length > 6) return w.slice(0, -5);
  if (w.endsWith('ment') && w.length > 6) return w.slice(0, -4);
  if (w.endsWith('ness') && w.length > 6) return w.slice(0, -4);
  if (w.endsWith('tion') && w.length > 5) return w.slice(0, -3) + 't';
  if (w.endsWith('sion') && w.length > 5) return w.slice(0, -3) + 's';
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ers') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('ly') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 4) return w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  const cleaned = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, target, alias) => `${target} ${alias || ''}`)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ');
  const parts = cleaned.split(/\s+/);
  const tokens = [];
  for (const part of parts) {
    if (part.length < 3 || STOPWORDS.has(part)) continue;
    tokens.push(stem(part));
  }
  return tokens;
}

/**
 * Builds combined edge graph from:
 *  1) Explicit typed edges stored in IndexedDB (`explicitEdges`)
 *  2) Implicit [[wikilinks]] parsed dynamically from note bodies
 */
export function buildVaultIndex(notes, explicitEdges = []) {
  const noteMap = new Map(notes.map((n) => [n.id, n]));
  const combinedEdges = [];
  const edgeKeyMap = new Map();
  const brokenLinks = [];

  // 1. Add explicit typed edges first (higher semantic priority)
  for (const edge of explicitEdges) {
    if (!noteMap.has(edge.sourceId) || !noteMap.has(edge.targetId)) continue;
    if (edge.sourceId === edge.targetId) continue;
    const key = `${edge.sourceId}->${edge.targetId}`;
    const entry = { ...edge, implicit: false };
    combinedEdges.push(entry);
    edgeKeyMap.set(key, entry);
  }

  // 2. Parse [[wikilinks]] from every note body
  for (const note of notes) {
    const wikilinks = extractWikilinks(note.content);
    for (const wl of wikilinks) {
      const target = resolveNoteByTitleOrAlias(wl.target, notes);
      if (!target) {
        brokenLinks.push({
          sourceId: note.id,
          sourceTitle: note.title,
          targetTitle: wl.target,
        });
        continue;
      }
      if (target.id === note.id) continue;
      const forwardKey = `${note.id}->${target.id}`;
      const reverseKey = `${target.id}->${note.id}`;
      if (!edgeKeyMap.has(forwardKey)) {
        // Don't double-add an undirected edge if explicit inverse exists as contradicts/analogizes
        const rev = edgeKeyMap.get(reverseKey);
        if (rev && (rev.type === 'contradicts' || rev.type === 'analogizes')) continue;
        const entry = {
          id: `imp_${note.id}_${target.id}`,
          sourceId: note.id,
          targetId: target.id,
          type: 'links',
          rationale: '',
          implicit: true,
        };
        combinedEdges.push(entry);
        edgeKeyMap.set(forwardKey, entry);
      }
    }
  }

  // Adjacency lists (directed + undirected)
  const outMap = new Map();
  const inMap = new Map();
  const undirMap = new Map();
  for (const n of notes) {
    outMap.set(n.id, new Set());
    inMap.set(n.id, new Set());
    undirMap.set(n.id, new Set());
  }
  for (const e of combinedEdges) {
    outMap.get(e.sourceId)?.add(e.targetId);
    inMap.get(e.targetId)?.add(e.sourceId);
    undirMap.get(e.sourceId)?.add(e.targetId);
    undirMap.get(e.targetId)?.add(e.sourceId);
  }

  // PageRank centrality (20 iterations, damping 0.85)
  const N = notes.length || 1;
  const pageRank = new Map(notes.map((n) => [n.id, 1 / N]));
  const damping = 0.85;
  for (let iter = 0; iter < 20; iter++) {
    const next = new Map();
    let danglingSum = 0;
    for (const n of notes) {
      if ((outMap.get(n.id)?.size || 0) === 0) {
        danglingSum += pageRank.get(n.id) || 0;
      }
    }
    for (const n of notes) {
      let sum = danglingSum / N;
      for (const srcId of inMap.get(n.id) || []) {
        const outDeg = outMap.get(srcId)?.size || 1;
        sum += (pageRank.get(srcId) || 0) / outDeg;
      }
      next.set(n.id, (1 - damping) / N + damping * sum);
    }
    for (const [k, v] of next) pageRank.set(k, v);
  }

  // Normalize PageRank 0..1
  let maxPR = 0.0001;
  for (const v of pageRank.values()) if (v > maxPR) maxPR = v;
  const centrality = new Map();
  for (const [k, v] of pageRank) {
    centrality.set(k, v / maxPR);
  }

  // TF-IDF vectors + clean readable surface words for keyword display
  const docTokens = new Map();
  const df = new Map();
  const stemDisplay = new Map();
  const rawTokenize = (txt) =>
    String(txt || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, target, alias) => `${target} ${alias || ''}`)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((p) => p.length >= 4 && !STOPWORDS.has(p));

  const addWeighted = (tf, rawWords, weight) => {
    for (const raw of rawWords) {
      const s = stem(raw);
      tf.set(s, (tf.get(s) || 0) + weight);
      const prev = stemDisplay.get(s);
      if (!prev || raw.length < prev.length) stemDisplay.set(s, raw);
    }
  };

  for (const n of notes) {
    // Title terms weighted 3x, tags 2.5x, aliases 2x, body 1x
    const tf = new Map();
    addWeighted(tf, rawTokenize(n.title), 3);
    addWeighted(tf, rawTokenize((n.tags || []).join(' ')), 2.5);
    addWeighted(tf, rawTokenize((n.aliases || []).join(' ')), 2);
    addWeighted(tf, rawTokenize(n.content), 1);
    docTokens.set(n.id, tf);
    for (const term of tf.keys()) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const vectors = new Map();
  const norms = new Map();
  for (const n of notes) {
    const tf = docTokens.get(n.id);
    const vec = new Map();
    let normSq = 0;
    for (const [term, freq] of tf) {
      const idf = Math.log(1 + N / (1 + (df.get(term) || 0)));
      const weight = (1 + Math.log(freq)) * idf;
      vec.set(term, weight);
      normSq += weight * weight;
    }
    vectors.set(n.id, vec);
    norms.set(n.id, Math.sqrt(normSq) || 1);
  }

  // Orphans & diagnostics
  const orphans = notes.filter((n) => (undirMap.get(n.id)?.size || 0) === 0);
  const contradictions = combinedEdges.filter((e) => e.type === 'contradicts' || e.type === 'questions');

  // Deduplicate broken links
  const brokenDedupMap = new Map();
  for (const bl of brokenLinks) {
    const key = bl.targetTitle.toLowerCase();
    if (!brokenDedupMap.has(key)) {
      brokenDedupMap.set(key, { targetTitle: bl.targetTitle, sources: [] });
    }
    const item = brokenDedupMap.get(key);
    if (!item.sources.some((s) => s.id === bl.sourceId)) {
      item.sources.push({ id: bl.sourceId, title: bl.sourceTitle });
    }
  }

  // Crown hubs: ranked strictly by normalized PageRank centrality (ties broken by degree)
  const hubs = notes
    .map((n) => {
      const degree = undirMap.get(n.id)?.size || 0;
      const inDeg = inMap.get(n.id)?.size || 0;
      const pr = centrality.get(n.id) || 0;
      return { note: n, degree, inDegree: inDeg, outDegree: outMap.get(n.id)?.size || 0, centrality: pr, score: pr };
    })
    .sort((a, b) => b.centrality - a.centrality || b.degree - a.degree);

  return {
    noteMap,
    edges: combinedEdges,
    outMap,
    inMap,
    undirMap,
    centrality,
    vectors,
    norms,
    stemDisplay,
    orphans,
    contradictions,
    brokenLinks: Array.from(brokenDedupMap.values()),
    hubs,
  };
}

export function cosineSimilarity(idA, idB, index) {
  const vecA = index.vectors.get(idA);
  const vecB = index.vectors.get(idB);
  if (!vecA || !vecB) return 0;
  let dot = 0;
  const [small, large] = vecA.size < vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [term, w] of small) {
    const other = large.get(term);
    if (other) dot += w * other;
  }
  return dot / ((index.norms.get(idA) || 1) * (index.norms.get(idB) || 1));
}

export function findRelatedNotes(noteId, notes, index, limit = 6) {
  const target = index.noteMap.get(noteId);
  if (!target) return [];
  const connected = index.undirMap.get(noteId) || new Set();
  const targetTags = new Set((Array.isArray(target.tags) ? target.tags : []).map((t) => String(t || '').toLowerCase()).filter(Boolean));

  const scored = [];
  for (const other of notes) {
    if (!other || other.id === noteId) continue;
    const sem = cosineSimilarity(noteId, other.id, index);
    const otherTags = new Set((Array.isArray(other.tags) ? other.tags : []).map((t) => String(t || '').toLowerCase()).filter(Boolean));
    let sharedTags = 0;
    for (const t of targetTags) if (otherTags.has(t)) sharedTags++;
    const tagScore = targetTags.size + otherTags.size > 0
      ? sharedTags / Math.sqrt(Math.max(1, targetTags.size * otherTags.size))
      : 0;

    // 2-hop common neighbors
    const otherNeighbors = index.undirMap.get(other.id) || new Set();
    let sharedNeighbors = 0;
    for (const nb of connected) if (otherNeighbors.has(nb)) sharedNeighbors++;
    const graphScore = Math.min(1, sharedNeighbors * 0.28);

    const score = sem * 0.62 + tagScore * 0.2 + graphScore * 0.18;
    if (score < 0.04) continue;
    scored.push({
      note: other,
      score,
      semantic: sem,
      sharedTags,
      sharedNeighbors,
      isLinked: connected.has(other.id),
      crossDomain: other.domainId !== target.domainId,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Finds the shortest undirected conceptual bridge between two notes (BFS).
 * Returns array of noteIds [startId, ..., endId] or null if disconnected.
 */
export function findShortestPath(startId, endId, index) {
  if (!startId || !endId || startId === endId) return null;
  if (!index.undirMap.has(startId) || !index.undirMap.has(endId)) return null;
  const visited = new Set([startId]);
  const queue = [[startId]];

  while (queue.length > 0) {
    const path = queue.shift();
    const last = path[path.length - 1];
    for (const neighbor of index.undirMap.get(last) || []) {
      if (visited.has(neighbor)) continue;
      const nextPath = [...path, neighbor];
      if (neighbor === endId) return nextPath;
      visited.add(neighbor);
      queue.push(nextPath);
    }
  }
  return null;
}

/**
 * Finds plain-text unlinked mentions of the target note's title or aliases inside other notes.
 */
export function findUnlinkedMentions(targetNote, notes, index) {
  if (!targetNote) return [];
  const terms = [targetNote.title, ...(targetNote.aliases || [])]
    .map((t) => String(t || '').trim())
    .filter((t) => t.length >= 4);
  if (!terms.length) return [];

  const linkedIds = index.outMap.get(targetNote.id) || new Set();
  const backlinkedIds = index.inMap.get(targetNote.id) || new Set();
  const results = [];

  for (const note of notes) {
    if (note.id === targetNote.id) continue;
    // Skip notes that already link to targetNote
    if (backlinkedIds.has(note.id)) continue;
    const raw = note.content || '';
    const lower = raw.toLowerCase();

    for (const term of terms) {
      const idx = lower.indexOf(term.toLowerCase());
      if (idx === -1) continue;
      // Avoid matching inside [[...]]
      const before = raw.slice(Math.max(0, idx - 2), idx);
      if (before.endsWith('[[') || before.endsWith('|')) continue;
      // Word boundary check
      const charBefore = idx > 0 ? lower[idx - 1] : ' ';
      const charAfter = idx + term.length < lower.length ? lower[idx + term.length] : ' ';
      if (/[a-z0-9]/.test(charBefore) || /[a-z0-9]/.test(charAfter)) continue;

      const snippetStart = Math.max(0, idx - 46);
      const snippetEnd = Math.min(raw.length, idx + term.length + 64);
      results.push({
        note,
        term,
        snippet: (snippetStart > 0 ? '…' : '') + raw.slice(snippetStart, snippetEnd).replace(/\n/g, ' ') + (snippetEnd < raw.length ? '…' : ''),
        hasReverseLink: linkedIds.has(note.id),
      });
      break;
    }
  }
  return results.slice(0, 8);
}

/**
 * Extracts crisp top keywords from a note for Council prompts & search tags.
 */
export function extractKeywords(note, index, count = 5) {
  const vec = index.vectors.get(note.id);
  if (!vec) return [];
  return Array.from(vec.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([term]) => index.stemDisplay?.get(term) || term);
}
