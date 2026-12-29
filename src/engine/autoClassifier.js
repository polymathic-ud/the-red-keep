/**
 * Offline Intelligent Classification Engine:
 *  1. Auto-sorts uploaded files into the best matching Sector & sub-Area using
 *     sector metadata + TF-IDF profiles of ALL existing note allocations.
 *     Flags low-confidence uploads so the UI can prompt creating a new Sector.
 *  2. Auto-assigns meaningful maturity stage (whisper/scroll/tome/decree ->
 *     Idea / Note / Brief / Final) based on real document structure & substance.
 *  3. Computes live Stage Readiness hints so the 4-stage system guides workflow.
 *  4. Blazing-fast retroactive tag matcher for newly created tags across 1000s of notes.
 */

import { sanitizeTag } from './wikilinkParser';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'been', 'will',
  'were', 'what', 'when', 'where', 'which', 'their', 'there', 'about', 'would',
  'could', 'should', 'other', 'into', 'than', 'then', 'them', 'these', 'those',
  'some', 'such', 'only', 'also', 'more', 'most', 'very', 'just', 'over', 'after',
  'before', 'between', 'under', 'above', 'below', 'while', 'does', 'done', 'being',
  'because', 'through', 'during', 'without', 'within', 'against', 'among', 'upon',
  'page', 'section', 'article', 'chapter', 'table', 'figure', 'shall', 'must',
  'may', 'can', 'not', 'are', 'was', 'but', 'all', 'any', 'each', 'both', 'few',
  'who', 'whom', 'whose', 'why', 'how', 'our', 'your', 'its', 'his', 'her', 'one',
  'two', 'three', 'new', 'use', 'used', 'using', 'make', 'like', 'even', 'well',
  'source', 'file', 'document', 'pdf', 'docx', 'note', 'notes', 'imported',
]);

// Cache lowercased searchable blobs per note object to make repeated tag scans instant (<10ms)
const lowerCache = new WeakMap();

function getNoteSearchBlob(note) {
  const cached = lowerCache.get(note);
  const stamp = note.updatedAt || 0;
  if (cached && cached.stamp === stamp) return cached;
  const titleLower = String(note.title || '').toLowerCase();
  const sourceLower = String(note.source || '').toLowerCase();
  const bodyLower = String(note.content || '').slice(0, 32000).toLowerCase();
  const blob = { stamp, titleLower, sourceLower, bodyLower, combined: `${titleLower}\n${sourceLower}\n${bodyLower}` };
  lowerCache.set(note, blob);
  return blob;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[`*_#[\]()|{}.,;:!?"'“”‘’/\\—–-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function buildTF(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function suggestNewSectorName(doc) {
  const titleTokens = tokenize(doc.title || '');
  const bodyTokens = tokenize((doc.content || '').slice(0, 12000));
  const counts = buildTF([...titleTokens, ...titleTokens, ...titleTokens, ...bodyTokens]);
  const top = Array.from(counts.entries())
    .filter(([w]) => w.length >= 4 && !/^(page|http|www|file|docx|excerpt|truncated|original|attached)$/.test(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));

  if (top.length >= 2) return `${top[0]} & ${top[1]}`;
  if (top.length === 1) return `${top[0]} Studies`;
  return 'New Sector';
}

function cosineMap(aVec, aNorm, bVec, bNorm) {
  if (!aNorm || !bNorm) return 0;
  let dot = 0;
  const [small, big] = aVec.size < bVec.size ? [aVec, bVec] : [bVec, aVec];
  for (const [k, v] of small.entries()) {
    const bv = big.get(k);
    if (bv) dot += v * bv;
  }
  return dot / (aNorm * bNorm);
}

function toIdfVec(tf, docFreq, totalDocs) {
  const vec = new Map();
  let normSq = 0;
  for (const [term, raw] of tf.entries()) {
    const df = docFreq.get(term) || 1;
    const idf = Math.log(1 + totalDocs / df);
    const w = (1 + Math.log(raw)) * idf;
    vec.set(term, w);
    normSq += w * w;
  }
  return { vec, norm: Math.sqrt(normSq) || 0 };
}

/**
 * Scores an uploaded document against every existing Sector (chamber/domain)
 * AND every sub-Area inside it, using BOTH sector metadata AND existing note allocations.
 */
export function classifySectorAndArea(doc, domains, existingNotes = []) {
  if (!domains?.length) {
    return { bestDomainId: null, bestArea: '', confidence: 0, ranked: [], needsNewSector: true, suggestedSectorName: suggestNewSectorName(doc) };
  }

  const docTitleLower = String(doc.title || '').toLowerCase();
  const docBody = String(doc.content || '').slice(0, 24000);
  const docFullLower = `${docTitleLower}\n${docBody.toLowerCase()}`;
  const docTokens = [...tokenize(doc.title), ...tokenize(doc.title), ...tokenize(doc.title), ...tokenize(docBody)];
  const docTF = buildTF(docTokens);

  // Build document frequency across existing notes + domain descriptors
  const docFreq = new Map();
  const domainRawTF = new Map();
  const domainAreaTF = new Map(); // domainId -> Map(areaName -> Map(term -> weight))

  for (const dom of domains) {
    const metaTokens = tokenize(`${dom.name || ''} ${dom.subtitle || ''} ${dom.description || ''} ${(dom.areas || []).join(' ')}`);
    const tf = buildTF(metaTokens);
    // Boost explicit sector metadata strongly
    for (const [t, c] of tf.entries()) tf.set(t, c * 4);
    domainRawTF.set(dom.id, tf);
    const aMap = new Map();
    for (const area of dom.areas || []) {
      const atf = buildTF(tokenize(area));
      for (const [t, c] of atf.entries()) atf.set(t, c * 5);
      aMap.set(area, atf);
    }
    domainAreaTF.set(dom.id, aMap);
  }

  const totalDocs = Math.max(1, existingNotes.length + domains.length);
  for (const note of existingNotes) {
    const nTitleTok = tokenize(note.title || '');
    const nBodyTok = tokenize((note.content || '').slice(0, 8000));
    const unique = new Set([...nTitleTok, ...nBodyTok]);
    for (const tok of unique) docFreq.set(tok, (docFreq.get(tok) || 0) + 1);

    const dtf = domainRawTF.get(note.domainId);
    if (dtf) {
      for (const t of nTitleTok) dtf.set(t, (dtf.get(t) || 0) + 2.5);
      for (const t of nBodyTok) dtf.set(t, (dtf.get(t) || 0) + 1);
    }
    if (note.area && domainAreaTF.has(note.domainId)) {
      const aMap = domainAreaTF.get(note.domainId);
      if (!aMap.has(note.area)) aMap.set(note.area, new Map());
      const atf = aMap.get(note.area);
      for (const t of nTitleTok) atf.set(t, (atf.get(t) || 0) + 2.5);
      for (const t of nBodyTok) atf.set(t, (atf.get(t) || 0) + 1);
    }
  }
  for (const dom of domains) {
    for (const tok of domainRawTF.get(dom.id).keys()) {
      docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
    }
  }

  const docVecInfo = toIdfVec(docTF, docFreq, totalDocs);

  const ranked = domains.map((dom) => {
    const dtf = domainRawTF.get(dom.id);
    const dVecInfo = toIdfVec(dtf, docFreq, totalDocs);
    let score = cosineMap(docVecInfo.vec, docVecInfo.norm, dVecInfo.vec, dVecInfo.norm);

    // Direct lexical boost if Sector name tokens appear clearly in title/body
    const nameToks = tokenize(`${dom.name || ''} ${dom.subtitle || ''}`);
    for (const nt of nameToks) {
      const re = new RegExp(`\\b${escapeRe(nt)}\\b`, 'i');
      if (re.test(docTitleLower)) score += 0.16;
      else if (re.test(docFullLower)) score += 0.045;
    }

    // Best matching sub-Area inside this Sector
    let bestArea = '';
    let bestAreaScore = 0;
    const aMap = domainAreaTF.get(dom.id);
    if (aMap) {
      for (const [areaName, atf] of aMap.entries()) {
        const aVec = toIdfVec(atf, docFreq, totalDocs);
        let aScore = cosineMap(docVecInfo.vec, docVecInfo.norm, aVec.vec, aVec.norm);
        const areaLower = areaName.toLowerCase();
        if (areaLower.length >= 3 && docFullLower.includes(areaLower)) aScore += 0.22;
        if (aScore > bestAreaScore) {
          bestAreaScore = aScore;
          bestArea = areaName;
        }
      }
    }

    return {
      domainId: dom.id,
      domainName: dom.name,
      score: Math.min(1, Number(score.toFixed(4))),
      bestArea: bestAreaScore >= 0.14 ? bestArea : '',
      bestAreaScore: Number(bestAreaScore.toFixed(4)),
    };
  }).sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const confidence = top ? top.score : 0;
  // If best match is weak (< 0.135), prompt user to create a new Sector!
  const needsNewSector = confidence < 0.135;

  return {
    bestDomainId: top?.domainId || domains[0].id,
    bestArea: top?.bestArea || '',
    confidence,
    ranked,
    needsNewSector,
    suggestedSectorName: suggestNewSectorName(doc),
  };
}

/**
 * Assigns an actually meaningful maturity stage (`whisper` | `scroll` | `tome` | `decree`)
 * on upload based on document substance, structure, and genre cues.
 */
export function classifyStageOnUpload(doc) {
  const text = String(doc.content || '');
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const headingCount = (text.match(/^#{1,3}\s+/gm) || []).length;
  const wikiLinks = (text.match(/\[\[[^\]]+\]\]/g) || []).length;
  const lower = `${doc.title || ''}\n${text.slice(0, 12000)}`.toLowerCase();
  const hasCitation = Boolean((doc.source || '').trim()) || /\b(v\.|article\s+\d|section\s+\d|§\s*\d|icj|unclos|iccpr|charter|convention|treaty)\b/i.test(lower);

  const isFinalDoc =
    (headingCount >= 3 && /\b(prayer for relief|conclusion|judgment|verdict|final submission|memorial|thesis|held that|summary of argument|table of authorities)\b/.test(lower)) ||
    (words >= 1800 && headingCount >= 4 && hasCitation);

  if (isFinalDoc) {
    return { stage: 'decree', reason: 'Finished memorial / judgment / thesis structure' };
  }

  const isBriefDoc =
    (headingCount >= 2 && /\b(issue|rule|application|ratio|holding|facts|claim|warrant|impact|rebuttal|weighing|constructive|framework|burden|analysis)\b/.test(lower) && words < 2600) ||
    (wikiLinks >= 2 && headingCount >= 2 && words >= 100 && words < 1800);

  if (isBriefDoc) {
    return { stage: 'tome', reason: 'Structured brief / IRAC / argument outline' };
  }

  if (words < 95 && !hasCitation && headingCount <= 1) {
    return { stage: 'whisper', reason: 'Short raw fragment or idea' };
  }

  return { stage: 'scroll', reason: 'Primary source / uploaded reading / reference note' };
}

/**
 * Evaluates live progression readiness so Idea -> Note -> Brief -> Final has real workflow utility.
 */
export function computeStageReadiness(note, linkCount = 0, stageMap = null) {
  const lbl = (id, fallback) => stageMap?.[id]?.label || fallback;
  const text = String(note?.content || '');
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const headings = (text.match(/^#{1,3}\s+/gm) || []).length;
  const hasSource = Boolean((note?.source || '').trim());
  const stage = note?.maturity || 'whisper';

  if (stage === 'whisper') {
    const cur = lbl('whisper', 'Idea');
    const nxt = lbl('scroll', 'Note');
    const ready = words >= 80 || hasSource || linkCount >= 1;
    const pct = Math.min(100, Math.round(((words >= 80 ? 1 : words / 80) + (hasSource || linkCount >= 1 ? 1 : 0)) * 50));
    return {
      current: cur,
      nextStage: 'scroll',
      nextLabel: nxt,
      ready,
      progressPct: pct,
      hint: ready ? `Ready to promote → ${nxt}` : `Add ~80 words or a citation/link → ${nxt}`,
    };
  }
  if (stage === 'scroll') {
    const cur = lbl('scroll', 'Note');
    const nxt = lbl('tome', 'Brief');
    const ready = (headings >= 2 || words >= 180) && linkCount >= 1;
    const score = (headings >= 2 || words >= 180 ? 50 : 20) + (linkCount >= 1 ? 50 : 0);
    return {
      current: cur,
      nextStage: 'tome',
      nextLabel: nxt,
      ready,
      progressPct: Math.min(100, score),
      hint: ready ? `Ready to promote → ${nxt}` : `Add headings/distillation + 1 link → ${nxt}`,
    };
  }
  if (stage === 'tome') {
    const cur = lbl('tome', 'Brief');
    const nxt = lbl('decree', 'Final');
    const ready = linkCount >= 2 && (hasSource || headings >= 3) && words >= 150;
    const pts = (linkCount >= 2 ? 35 : linkCount * 15) + (hasSource || headings >= 3 ? 35 : 10) + (words >= 150 ? 30 : Math.round(words / 5));
    return {
      current: cur,
      nextStage: 'decree',
      nextLabel: nxt,
      ready,
      progressPct: Math.min(100, pts),
      hint: ready ? `Ready to promote → ${nxt}` : `Needs 2+ links, source/structure & synthesis → ${nxt}`,
    };
  }
  return {
    current: lbl('decree', 'Final'),
    nextStage: null,
    nextLabel: null,
    ready: true,
    progressPct: 100,
    hint: `Finished ${lbl('decree', 'Final').toLowerCase()} / authority`,
  };
}

/**
 * Blazing-fast retroactive scanner when a brand-new tag is added.
 * Uses cached lowercased blobs + fast substring pre-filter + word-boundary scoring
 * so thousands of notes assess in milliseconds with high precision.
 */
export function findNotesMatchingNewTag(rawTag, allNotes = [], excludeNoteId = null) {
  const cleanTag = sanitizeTag(rawTag);
  if (!cleanTag || cleanTag.length < 2) return [];

  const phrase = cleanTag.replace(/[-_]+/g, ' ').trim();
  const parts = cleanTag.split(/[-_]+/).filter((p) => p.length >= 3 && !STOPWORDS.has(p));
  if (!phrase && !parts.length) return [];

  const phraseRe = new RegExp(`\\b${escapeRe(phrase)}\\b`, 'i');
  const partRes = parts.map((p) => ({
    tok: p,
    re: new RegExp(`\\b${escapeRe(p)}\\w*`, 'i'),
  }));

  const matchedIds = [];

  for (const note of allNotes) {
    if (!note || note.id === excludeNoteId) continue;
    const existing = Array.isArray(note.tags) ? note.tags.map((t) => sanitizeTag(t)) : [];
    if (existing.includes(cleanTag)) continue;

    // Microsecond substring short-circuit skips irrelevant notes immediately
    const blob = getNoteSearchBlob(note);
    const hasQuickHit =
      blob.combined.includes(phrase) ||
      (parts.length > 0 && parts.some((p) => blob.combined.includes(p)));
    if (!hasQuickHit) continue;

    let score = 0;

    // Strong signal: exact phrase match
    if (phraseRe.test(blob.titleLower)) score += 6.0;
    else if (phraseRe.test(blob.sourceLower)) score += 4.5;
    else if (phraseRe.test(blob.bodyLower)) {
      const m = blob.bodyLower.match(new RegExp(`\\b${escapeRe(phrase)}\\b`, 'gi'));
      score += Math.min(4.5, (m ? m.length : 1) * 1.6);
    }

    // Secondary signal: multi-part token matches (for hyphenated tags)
    if (partRes.length > 1) {
      let partHits = 0;
      for (const pr of partRes) {
        if (pr.re.test(blob.titleLower)) { score += 2.2; partHits += 1; }
        else if (pr.re.test(blob.combined)) { score += 0.9; partHits += 1; }
      }
      if (partHits === partRes.length) score += 2.0;
    }

    // High-precision cutoff prevents spamming unrelated notes
    if (score >= 3.0) {
      matchedIds.push(note.id);
    }
  }

  return matchedIds;
}

/**
 * Periodic Sort Audit: evaluates every note against all existing Sectors
 * (using Sector metadata + existing allocations, excluding the note itself
 * so it never biases its own current Sector). Flags only clear, high-confidence
 * misplacements and respects previously dismissed decisions.
 */
export function auditMisplacedNotes(notes = [], domains = [], dismissedMap = {}, maxItems = 12) {
  if (!Array.isArray(notes) || !Array.isArray(domains)) return [];
  if (domains.length < 2 || notes.length < 3) return [];

  const domainById = new Map(domains.map((d) => [d.id, d]));

  // Pre-build token caches & TF per domain/area once for blazing speed across 1000s of notes
  const docFreq = new Map();
  const noteTFMap = new Map();
  const domainRawTF = new Map();
  const domainAreaTF = new Map();

  for (const dom of domains) {
    const metaTokens = tokenize(`${dom.name || ''} ${dom.subtitle || ''} ${dom.description || ''} ${(dom.areas || []).join(' ')}`);
    const tf = buildTF(metaTokens);
    for (const [t, c] of tf.entries()) tf.set(t, c * 4);
    domainRawTF.set(dom.id, tf);
    const aMap = new Map();
    for (const area of dom.areas || []) {
      const atf = buildTF(tokenize(area));
      for (const [t, c] of atf.entries()) atf.set(t, c * 5);
      aMap.set(area, atf);
    }
    domainAreaTF.set(dom.id, aMap);
  }

  for (const note of notes) {
    if (!note) continue;
    const nTitleTok = tokenize(note.title || '');
    const nBodyTok = tokenize((note.content || '').slice(0, 8000));
    const tf = new Map();
    for (const t of nTitleTok) tf.set(t, (tf.get(t) || 0) + 2.5);
    for (const t of nBodyTok) tf.set(t, (tf.get(t) || 0) + 1);
    noteTFMap.set(note.id, tf);
    for (const tok of tf.keys()) docFreq.set(tok, (docFreq.get(tok) || 0) + 1);

    const dtf = domainRawTF.get(note.domainId);
    if (dtf) {
      for (const [t, w] of tf.entries()) dtf.set(t, (dtf.get(t) || 0) + w);
    }
    if (note.area && domainAreaTF.has(note.domainId)) {
      const aMap = domainAreaTF.get(note.domainId);
      if (!aMap.has(note.area)) aMap.set(note.area, new Map());
      const atf = aMap.get(note.area);
      for (const [t, w] of tf.entries()) atf.set(t, (atf.get(t) || 0) + w);
    }
  }
  for (const dom of domains) {
    for (const tok of domainRawTF.get(dom.id).keys()) {
      docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
    }
  }

  const totalDocs = Math.max(1, notes.length + domains.length);
  const flagged = [];

  for (const note of notes) {
    if (!note || !domainById.has(note.domainId)) continue;
    const rawContent = String(note.content || '');
    const wordCount = rawContent.trim() ? rawContent.trim().split(/\s+/).length : 0;
    if (wordCount < 12) continue; // skip empty stubs

    const nTF = noteTFMap.get(note.id);
    if (!nTF || nTF.size < 3) continue;
    const nVec = toIdfVec(nTF, docFreq, totalDocs);
    const nTitleLower = String(note.title || '').toLowerCase();
    const nFullLower = `${nTitleLower}\n${rawContent.slice(0, 12000).toLowerCase()}`;

    const scores = domains.map((dom) => {
      const dtf = domainRawTF.get(dom.id);
      let effectiveTF = dtf;
      // Exclude the note's own contribution from its current Sector so it cannot bias itself
      if (dom.id === note.domainId) {
        effectiveTF = new Map(dtf);
        for (const [t, w] of nTF.entries()) {
          const rem = (effectiveTF.get(t) || 0) - w;
          if (rem <= 0) effectiveTF.delete(t);
          else effectiveTF.set(t, rem);
        }
      }
      const dVec = toIdfVec(effectiveTF, docFreq, totalDocs);
      let score = cosineMap(nVec.vec, nVec.norm, dVec.vec, dVec.norm);

      const nameToks = tokenize(`${dom.name || ''} ${dom.subtitle || ''}`);
      for (const nt of nameToks) {
        const re = new RegExp(`\\b${escapeRe(nt)}\\b`, 'i');
        if (re.test(nTitleLower)) score += 0.16;
        else if (re.test(nFullLower)) score += 0.045;
      }

      let bestArea = '';
      let bestAreaScore = 0;
      const aMap = domainAreaTF.get(dom.id);
      if (aMap) {
        for (const [areaName, atf] of aMap.entries()) {
          let effAtf = atf;
          if (dom.id === note.domainId && note.area === areaName) {
            effAtf = new Map(atf);
            for (const [t, w] of nTF.entries()) {
              const rem = (effAtf.get(t) || 0) - w;
              if (rem <= 0) effAtf.delete(t);
              else effAtf.set(t, rem);
            }
          }
          const aVec = toIdfVec(effAtf, docFreq, totalDocs);
          let aScore = cosineMap(nVec.vec, nVec.norm, aVec.vec, aVec.norm);
          const areaLower = areaName.toLowerCase();
          if (areaLower.length >= 3 && nFullLower.includes(areaLower)) aScore += 0.22;
          if (aScore > bestAreaScore) {
            bestAreaScore = aScore;
            bestArea = areaName;
          }
        }
      }

      return {
        domainId: dom.id,
        domainName: dom.name,
        score: Math.min(1, score),
        bestArea: bestAreaScore >= 0.15 ? bestArea : '',
      };
    }).sort((a, b) => b.score - a.score);

    const best = scores[0];
    const curr = scores.find((s) => s.domainId === note.domainId);
    if (!best || !curr || best.domainId === note.domainId) continue;

    const margin = best.score - curr.score;
    const isConfident = best.score >= 0.22 && margin >= 0.11 && best.score >= curr.score * 1.45;
    if (!isConfident) continue;

    const sig = `${note.domainId}->${best.domainId}`;
    if (dismissedMap && dismissedMap[note.id] === sig) continue;

    const excerpt = rawContent
      .replace(/^#+\s.*$/gm, '')
      .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, t, a) => a || t)
      .replace(/[*_`~>]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);

    flagged.push({
      noteId: note.id,
      title: note.title || 'Untitled Note',
      currentDomainId: note.domainId,
      currentDomainName: curr.domainName,
      suggestedDomainId: best.domainId,
      suggestedDomainName: best.domainName,
      suggestedArea: best.bestArea || '',
      currentScore: Number(curr.score.toFixed(3)),
      suggestedScore: Number(best.score.toFixed(3)),
      margin: Number(margin.toFixed(3)),
      maturity: note.maturity || 'whisper',
      wordCount,
      excerpt,
      source: note.source || '',
      tags: Array.isArray(note.tags) ? note.tags.slice(0, 4) : [],
      updatedAt: note.updatedAt || 0,
    });
  }

  return flagged.sort((a, b) => b.margin - a.margin).slice(0, maxItems);
}
