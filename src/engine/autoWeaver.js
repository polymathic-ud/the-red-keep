/**
 * Auto-Weave Relationship Intelligence Engine for The Red Keep.
 * Automatically discovers and synthesizes typed semantic relationships between
 * new or existing Scrolls using local vector math & discourse heuristics:
 *  - TF-IDF cosine similarity (stemmed + weighted title/tag/alias terms)
 *  - Shared tag affinity & direct title/alias mentions
 *  - Discourse marker analysis (contradiction / derivation / support / analogy)
 *  - Cross-domain bridge promotion (inspires / analogizes)
 * Runs 100% offline in the browser with zero API key needed.
 */

import { createId } from '../db/schema';
import { cosineSimilarity } from './cognitive';

const DEFAULT_CONFIG = {
  enabled: true,       // Automatically weave new/imported Scrolls
  threshold: 0.13,     // Minimum hybrid score (0.05..0.55)
  maxPerNote: 4,       // Cap auto-edges per note so the graph stays crisp
};

const STORAGE_KEY = 'rk_autoweave_config';

export function loadAutoWeaveConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed.enabled !== false,
      threshold: typeof parsed.threshold === 'number' ? Math.max(0.05, Math.min(0.6, parsed.threshold)) : DEFAULT_CONFIG.threshold,
      maxPerNote: typeof parsed.maxPerNote === 'number' ? Math.max(1, Math.min(10, Math.round(parsed.maxPerNote))) : DEFAULT_CONFIG.maxPerNote,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveAutoWeaveConfig(cfg) {
  const next = {
    enabled: cfg.enabled !== false,
    threshold: Math.max(0.05, Math.min(0.6, Number(cfg.threshold) || DEFAULT_CONFIG.threshold)),
    maxPerNote: Math.max(1, Math.min(10, Math.round(Number(cfg.maxPerNote) || DEFAULT_CONFIG.maxPerNote))),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

const CONTRAST_WORDS = /\b(however|contradict|contrary|tension|oppose|versus|vs\.?|conflict|unlike|whereas|paradox|instead|against|refute|challenge|disagree)\b/i;
const DERIVE_WORDS = /\b(therefore|thus|consequently|derives?|builds?\s+on|stems?\s+from|originat|root\s+cause|amend|protocol|supplement|follow-?up|extension|based\s+on|implements?)\b/i;
const QUESTION_WORDS = /\b(unclear|unresolved|whether|open\s+question|doubt|uncertain|fails?\s+when|caveat|limitation|exception|edge\s+case)\b/i;
const ANALOGY_WORDS = /\b(analog|mirror|metaphor|similar\s+to|resembles?|parallel|isomorph|like\s+a|echoes?)\b/i;

function getSharedTerms(idA, idB, index, limit = 3) {
  const vecA = index.vectors.get(idA);
  const vecB = index.vectors.get(idB);
  if (!vecA || !vecB) return [];
  const shared = [];
  const [small, large] = vecA.size < vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [term, wA] of small) {
    const wB = large.get(term);
    if (wB) {
      shared.push({ term, score: wA * wB });
    }
  }
  return shared
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => index.stemDisplay?.get(s.term) || s.term);
}

function classifyRelationType(srcNote, dstNote, sharedTerms, semScore) {
  const srcTitle = String(srcNote?.title || '');
  const dstTitle = String(dstNote?.title || '');
  const srcText = `${srcTitle} ${(srcNote?.content || '').slice(0, 1200)}`;
  const dstText = `${dstTitle} ${(dstNote?.content || '').slice(0, 1200)}`;
  const combined = `${srcText} ${dstText}`;
  const crossDomain = srcNote.domainId !== dstNote.domainId;

  // Check if source explicitly mentions target title near contrast/derivation cues
  const dstPrefix = dstTitle.toLowerCase().slice(0, Math.min(18, dstTitle.length));
  const mentionsDst = dstPrefix.length > 0 && srcText.toLowerCase().includes(dstPrefix);
  if (mentionsDst) {
    const lower = srcText.toLowerCase();
    const idx = lower.indexOf(dstPrefix);
    const windowText = srcText.slice(Math.max(0, idx - 90), idx + 120);
    if (CONTRAST_WORDS.test(windowText)) return 'contradicts';
    if (DERIVE_WORDS.test(windowText)) return 'derives_from';
    if (QUESTION_WORDS.test(windowText)) return 'questions';
    if (ANALOGY_WORDS.test(windowText)) return 'analogizes';
    return 'supports';
  }

  // Chronological protocol / treaty / series heuristic (e.g., Geneva Convention I/II/III/IV/Protocol)
  if (/protocol|amendment|part\s+\d|volume\s+\d|chapter\s+\d/i.test(srcTitle) && semScore > 0.2) {
    return 'derives_from';
  }

  if (crossDomain) {
    if (ANALOGY_WORDS.test(combined) || semScore >= 0.22) return 'analogizes';
    return 'inspires';
  }

  if (CONTRAST_WORDS.test(srcNote.content?.slice(0, 800) || '') && sharedTerms.length >= 2 && semScore < 0.30) {
    return 'questions';
  }

  if (DERIVE_WORDS.test(srcNote.content?.slice(0, 600) || '') && semScore >= 0.25) {
    return 'derives_from';
  }

  return 'supports';
}

function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Generates new auto-woven typed edges connecting `targetNote` to the best matching Scrolls.
 * Skips any pair that already has a manual or auto edge in either direction.
 */
export function computeAutoEdgesForNote(targetNote, notes, index, existingEdges = [], options = {}) {
  const threshold = options.threshold ?? DEFAULT_CONFIG.threshold;
  const maxPerNote = options.maxPerNote ?? DEFAULT_CONFIG.maxPerNote;
  if (!targetNote || !notes.length) return [];

  const existingPairs = new Set();
  for (const e of existingEdges) {
    existingPairs.add(pairKey(e.sourceId, e.targetId));
  }
  // Respect existing implicit [[wikilinks]] too so we don't duplicate them needlessly
  for (const e of index.edges || []) {
    existingPairs.add(pairKey(e.sourceId, e.targetId));
  }

  const targetTitle = String(targetNote.title || '');
  const targetTags = new Set((targetNote.tags || []).map((t) => String(t || '').toLowerCase()).filter(Boolean));
  const candidates = [];

  for (const other of notes) {
    if (other.id === targetNote.id) continue;
    if (existingPairs.has(pairKey(targetNote.id, other.id))) continue;

    const sem = cosineSimilarity(targetNote.id, other.id, index);
    const otherTitle = String(other.title || '');
    const otherTags = new Set((other.tags || []).map((t) => String(t || '').toLowerCase()).filter(Boolean));
    const sharedTagList = [];
    for (const t of targetTags) {
      if (otherTags.has(t) && t !== 'pdf' && t !== 'source' && t !== 'whisper' && t !== 'scroll') {
        sharedTagList.push(t);
      }
    }
    const tagScore = targetTags.size + otherTags.size > 0
      ? Math.min(1, sharedTagList.length * 0.24)
      : 0;

    // Bonus for explicit title mention in either direction
    const aMentionsB = otherTitle.length >= 5 && (targetNote.content || '').toLowerCase().includes(otherTitle.toLowerCase());
    const bMentionsA = targetTitle.length >= 5 && (other.content || '').toLowerCase().includes(targetTitle.toLowerCase());
    const mentionBonus = aMentionsB || bMentionsA ? 0.28 : 0;

    const score = sem * 0.72 + tagScore * 0.28 + mentionBonus;
    if (score < threshold) continue;

    const sharedTerms = getSharedTerms(targetNote.id, other.id, index, 3);
    const type = classifyRelationType(targetNote, other, sharedTerms, sem);
    const parts = [];
    if (mentionBonus > 0) parts.push('direct title reference');
    if (sharedTerms.length) parts.push(`shared: ${sharedTerms.join(', ')}`);
    if (sharedTagList.length) parts.push(`#${sharedTagList.slice(0, 2).join(' #')}`);
    const pct = Math.min(99, Math.round(score * 100));
    const rationale = parts.length
      ? `Auto-woven (${pct}%) — ${parts.join(' · ')}`
      : `Auto-woven (${pct}% semantic overlap)`;

    candidates.push({
      id: createId('ea'),
      sourceId: targetNote.id,
      targetId: other.id,
      type,
      rationale,
      confidence: Math.min(1, score),
      auto: true,
    });
  }

  return candidates
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, maxPerNote);
}

/**
 * Weaves the entire vault cleanly, finding high-signal relationships between
 * all Scrolls while keeping the graph readable and skipping existing pairs.
 */
export function computeAutoEdgesForVault(notes, index, existingEdges = [], options = {}) {
  const threshold = options.threshold ?? DEFAULT_CONFIG.threshold;
  const maxPerNote = options.maxPerNote ?? DEFAULT_CONFIG.maxPerNote;
  const created = [];
  const workingEdges = [...existingEdges];
  const degreeCount = new Map();

  for (const e of workingEdges) {
    degreeCount.set(e.sourceId, (degreeCount.get(e.sourceId) || 0) + 1);
    degreeCount.set(e.targetId, (degreeCount.get(e.targetId) || 0) + 1);
  }

  // Order by fewest existing connections first so isolated Scrolls always get linked
  const ordered = [...notes].sort(
    (a, b) => (degreeCount.get(a.id) || 0) - (degreeCount.get(b.id) || 0)
  );

  for (const note of ordered) {
    const existingForNote = created.filter((e) => e.sourceId === note.id || e.targetId === note.id).length;
    const budget = Math.max(0, maxPerNote - existingForNote);
    if (budget <= 0) continue;

    const batch = computeAutoEdgesForNote(note, notes, index, workingEdges, {
      threshold,
      maxPerNote: budget,
    });
    for (const edge of batch) {
      created.push(edge);
      workingEdges.push(edge);
    }
  }

  return created;
}
