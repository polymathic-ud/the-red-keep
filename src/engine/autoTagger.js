import { stem } from './cognitive';
import { sanitizeTag } from './wikilinkParser';

const AUTOTAG_STORAGE_KEY = 'rk_autotag_config';

export const DEFAULT_AUTOTAG_CONFIG = {
  enabled: true,
  maxTags: 5,
  minScore: 0.16,
  allowNewTags: true,
  maxNewTags: 2,
  blocklist: [],
};

// Generic format/system tags that should never be blindly propagated by content matching
const IGNORED_AUTO_TAGS = new Set([
  'pdf', 'source', 'document', 'docx', 'doc', 'csv', 'tsv', 'html', 'image',
  'audio', 'media', 'imported', 'import', 'daily', 'chronicle', 'oracle',
  'synthesis', 'note', 'notes', 'whisper', 'draft', 'untitled',
]);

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
]);

export function loadAutoTagConfig() {
  try {
    const raw = localStorage.getItem(AUTOTAG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUTOTAG_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_AUTOTAG_CONFIG.enabled,
      maxTags: Math.max(1, Math.min(10, Number(parsed.maxTags) || DEFAULT_AUTOTAG_CONFIG.maxTags)),
      minScore: Math.max(0.08, Math.min(0.6, Number(parsed.minScore) || DEFAULT_AUTOTAG_CONFIG.minScore)),
      allowNewTags: typeof parsed.allowNewTags === 'boolean' ? parsed.allowNewTags : DEFAULT_AUTOTAG_CONFIG.allowNewTags,
      maxNewTags: Math.max(0, Math.min(4, Number(parsed.maxNewTags ?? DEFAULT_AUTOTAG_CONFIG.maxNewTags))),
      blocklist: Array.isArray(parsed.blocklist)
        ? parsed.blocklist.map((b) => sanitizeTag(b)).filter(Boolean)
        : [],
    };
  } catch {
    return { ...DEFAULT_AUTOTAG_CONFIG };
  }
}

export function saveAutoTagConfig(cfg) {
  const next = {
    enabled: Boolean(cfg.enabled),
    maxTags: Math.max(1, Math.min(10, Number(cfg.maxTags) || DEFAULT_AUTOTAG_CONFIG.maxTags)),
    minScore: Math.max(0.08, Math.min(0.6, Number(cfg.minScore) || DEFAULT_AUTOTAG_CONFIG.minScore)),
    allowNewTags: typeof cfg.allowNewTags === 'boolean' ? cfg.allowNewTags : DEFAULT_AUTOTAG_CONFIG.allowNewTags,
    maxNewTags: Math.max(0, Math.min(4, Number(cfg.maxNewTags ?? DEFAULT_AUTOTAG_CONFIG.maxNewTags))),
    blocklist: Array.isArray(cfg.blocklist)
      ? Array.from(new Set(cfg.blocklist.map((b) => sanitizeTag(b)).filter(Boolean)))
      : [],
  };
  try {
    localStorage.setItem(AUTOTAG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[`*_#[\]()|{}.,;:!?"'“”‘’/\\—–-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .map((w) => stem(w));
}

function buildTermFreq(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countPhraseOccurrences(haystack, phrase) {
  if (!phrase || phrase.length < 2) return 0;
  const re = new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'gi');
  const matches = haystack.match(re);
  return matches ? matches.length : 0;
}

/**
 * Builds topical profiles strictly for EXISTING tags already used in the vault.
 * Never invents new tags.
 */
export function buildExistingTagProfiles(existingNotes) {
  const tagMap = new Map(); // tag -> { tag, count, tf: Map }
  const docFreq = new Map();
  const totalDocs = Math.max(1, existingNotes.length);

  for (const note of existingNotes) {
    const rawTags = Array.isArray(note.tags) ? note.tags : [];
    const cleanTags = Array.from(
      new Set(rawTags.map((t) => sanitizeTag(t)).filter((t) => t && !IGNORED_AUTO_TAGS.has(t)))
    );
    if (!cleanTags.length) continue;

    // Weight title tokens higher than body tokens
    const titleTokens = tokenize(note.title || '');
    const bodyTokens = tokenize((note.content || '').slice(0, 12000));
    const uniqueInDoc = new Set([...titleTokens, ...bodyTokens]);
    for (const tok of uniqueInDoc) {
      docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
    }

    const noteTf = buildTermFreq(bodyTokens);
    for (const t of titleTokens) {
      noteTf.set(t, (noteTf.get(t) || 0) + 3);
    }

    for (const tag of cleanTags) {
      if (!tagMap.has(tag)) {
        tagMap.set(tag, { tag, count: 0, tf: new Map() });
      }
      const entry = tagMap.get(tag);
      entry.count += 1;
      for (const [term, weight] of noteTf.entries()) {
        entry.tf.set(term, (entry.tf.get(term) || 0) + weight);
      }
    }
  }

  // Convert raw TF into normalized TF-IDF vectors per existing tag
  const profiles = [];
  for (const entry of tagMap.values()) {
    const vec = new Map();
    let normSq = 0;
    for (const [term, raw] of entry.tf.entries()) {
      const df = docFreq.get(term) || 1;
      const idf = Math.log(1 + totalDocs / df);
      const val = (1 + Math.log(raw)) * idf;
      vec.set(term, val);
      normSq += val * val;
    }
    profiles.push({
      tag: entry.tag,
      count: entry.count,
      vec,
      norm: Math.sqrt(normSq) || 1,
      phrase: entry.tag.replace(/[-_]+/g, ' '),
      parts: entry.tag.split(/[-_]+/).filter((p) => p.length >= 3 && !STOPWORDS.has(p)),
    });
  }

  return { profiles, docFreq, totalDocs };
}

/**
 * Suggests matching EXISTING vault tags for a newly uploaded Scroll/document.
 * Guaranteed to ONLY return tags that already exist in `existingNotes`.
 */
export function matchExistingTagsForUpload(newNote, existingNotes, cfg = DEFAULT_AUTOTAG_CONFIG) {
  if (!cfg?.enabled || !existingNotes?.length) return [];

  const existingOnNote = new Set((newNote.tags || []).map((t) => sanitizeTag(t)).filter(Boolean));
  const { profiles, docFreq, totalDocs } = buildExistingTagProfiles(existingNotes);
  if (!profiles.length) return [];

  const titleLower = String(newNote.title || '').toLowerCase();
  // Cap inspected text so giant treaties remain instant in the browser
  const bodySample = String(newNote.content || '').slice(0, 24000);
  const fullLower = `${titleLower}\n${bodySample.toLowerCase()}`;

  const noteTokens = [...tokenize(newNote.title), ...tokenize(bodySample)];
  const noteTf = buildTermFreq(noteTokens);
  for (const tok of tokenize(newNote.title)) {
    noteTf.set(tok, (noteTf.get(tok) || 0) + 3);
  }

  const noteVec = new Map();
  let noteNormSq = 0;
  for (const [term, raw] of noteTf.entries()) {
    const df = docFreq.get(term) || 1;
    const idf = Math.log(1 + totalDocs / df);
    const val = (1 + Math.log(raw)) * idf;
    noteVec.set(term, val);
    noteNormSq += val * val;
  }
  const noteNorm = Math.sqrt(noteNormSq) || 1;

  const scored = [];
  for (const prof of profiles) {
    if (existingOnNote.has(prof.tag)) continue;

    // 1. Direct lexical match against the tag phrase itself
    let lexical = 0;
    const titleHits = countPhraseOccurrences(titleLower, prof.phrase);
    const bodyHits = countPhraseOccurrences(fullLower, prof.phrase);
    if (titleHits > 0) lexical += 0.42;
    if (bodyHits > 0) lexical += Math.min(0.32, 0.14 + Math.log1p(bodyHits) * 0.08);
    if (prof.parts.length > 1) {
      const matchedParts = prof.parts.filter((p) => countPhraseOccurrences(fullLower, p) > 0).length;
      if (matchedParts === prof.parts.length) lexical += 0.22;
      else if (matchedParts > 0) lexical += 0.06 * (matchedParts / prof.parts.length);
    }

    // 2. Semantic TF-IDF cosine similarity to existing notes wearing this tag
    let dot = 0;
    const [small, big] = noteVec.size < prof.vec.size ? [noteVec, prof.vec] : [prof.vec, noteVec];
    for (const [term, v] of small.entries()) {
      const bv = big.get(term);
      if (bv) dot += v * bv;
    }
    const cosine = dot / (noteNorm * prof.norm);

    const score = lexical + cosine * 0.85;
    if (score >= (cfg.minScore ?? DEFAULT_AUTOTAG_CONFIG.minScore)) {
      scored.push({ tag: prof.tag, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, cfg.maxTags ?? DEFAULT_AUTOTAG_CONFIG.maxTags).map((s) => s.tag);
}
