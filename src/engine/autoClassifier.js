/**
 * Unified Local Cognitive Classifier v2 (100% offline, <5 ms, $0 forever):
 *  - Reuses canonical stemmer from cognitive.js (eliminates unstemmed duplicates)
 *  - Bigram + RAKE-style keyphrase extraction (stops polysemy collisions)
 *  - Complement-style IDF + per-note k-NN voting (eliminates gravity wells)
 *  - Multi-signal fusion: title, headings, tags, source/citation patterns,
 *    structural genre cues, graph neighbors' Sectors, Sector descriptions,
 *    custom editable keywords[], AND closed-loop user feedback weights
 *  - Smart 5-gate new-tag creator (zero boilerplate / junk tags)
 *  - Title -> Main Focus -> Auto Subtitle/Description/Keywords generator
 *  - Upgraded periodic sort auditor with human-readable "Why" reasons
 */

import { stem } from './cognitive';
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
  'two', 'three', 'four', 'five', 'new', 'use', 'used', 'using', 'make', 'like',
  'even', 'well', 'source', 'file', 'document', 'pdf', 'docx', 'note', 'notes',
  'imported', 'however', 'therefore', 'thus', 'moreover', 'furthermore', 'whereas',
  'thereof', 'hereby', 'herein', 'wherein', 'ibid', 'supra', 'infra', 'para',
  'volume', 'part', 'excerpt', 'truncated', 'original', 'attached', 'untitled',
  'thing', 'things', 'time', 'times', 'way', 'ways', 'often', 'really', 'still',
  'good', 'best', 'high', 'low', 'first', 'second', 'third', 'last', 'next',
  'many', 'much', 'every', 'same', 'different', 'given', 'based', 'whether',
  'show', 'shows', 'shown', 'make', 'makes', 'made', 'take', 'takes', 'taken',
  'give', 'gives', 'need', 'needs', 'work', 'works', 'case', 'cases', 'point',
  'state', 'states', 'year', 'years', 'said', 'held', 'view', 'fact', 'facts',
]);

// Extra words blocked strictly from auto-created NEW tags so junk never appears
const JUNK_NEW_TAG_WORDS = new Set([
  ...STOPWORDS,
  'appellant', 'respondent', 'petitioner', 'plaintiff', 'defendant', 'claimant',
  'court', 'honble', 'learned', 'counsel', 'submission', 'submissions', 'argument',
  'introduction', 'conclusion', 'summary', 'background', 'overview', 'appendix',
  'footnote', 'footnotes', 'reference', 'references', 'bibliography', 'index',
  'draft', 'final', 'copy', 'version', 'update', 'review', 'study', 'paper',
  'report', 'book', 'essay', 'blog', 'post', 'chapter', 'guide', 'manual',
  'http', 'https', 'www', 'com', 'org', 'edu', 'gov', 'pdf', 'html', 'csv',
  'text', 'data', 'info', 'details', 'example', 'examples', 'model', 'models',
  'system', 'systems', 'issue', 'issues', 'question', 'questions', 'answer',
  'general', 'common', 'public', 'human', 'world', 'life', 'true', 'false',
  'india', 'indian', 'kerala', 'united', 'kingdom', 'american', 'modern',
  'great', 'large', 'small', 'right', 'left', 'long', 'short', 'real', 'true',
  'thbt', 'thw', 'thr', 'ths', 'house', 'believes', 'regrets', 'prefers',
  'prioritize', 'versus', 'towards', 'through', 'against', 'within', 'without',
  'study', 'notes', 'using', 'based', 'approach', 'method', 'methods', 'effect',
  'effects', 'theory', 'role', 'impact', 'case', 'analysis', 'overview',
]);

/**
 * Curated offline discipline lexicons (auto-activated ONLY when a Sector's
 * name/subtitle/description matches that discipline — never overrides custom Sectors!).
 */
const DISCIPLINE_PROFILES = [
  {
    id: 'legal_scholarship',
    match: /\b(law\s*journal\w*|law\s*review\w*|legal\s*scholarship|academic\s*law|journal\w*|periodical\w*|law\s*article\w*|commentar\w*|scholar\w*|doctrinal\s*essay\w*|working\s*paper\w*)\b/i,
    subtitle: 'Journal Articles, Reviews & Commentary',
    description: 'Academic law review articles, peer-reviewed law journals, SSRN working papers, case comments, symposium essays, and doctrinal commentary.',
    keywords: [
      'law review', 'law journal', 'journal of', 'abstract', 'keywords', 'issn', 'doi', 'ssrn',
      'heinonline', 'jstor', 'peer reviewed', 'symposium', 'case comment', 'book review',
      'commentary', 'scholarship', 'working paper', 'faculty of law', 'school of law',
      'professor of law', 'university press', 'footnotes', 'bibliography', 'electronic copy',
      'volume', 'issue', 'editorial', 'critique', 'literature review', 'thesis',
    ],
    genreRx: /\b(law review|law journal|journal of|l\.?\s?rev\.?|l\.?\s?j\.?|ssrn|heinonline|jstor|issn|doi:|10\.\d{4}\/|peer[- ]reviewed|symposium|case comment|book review|electronic copy available|all rights reserved|vol\.?\s*\d+\s*[,;]?\s*(?:no\.?|issue)\s*\d+)\b/gi,
  },
  {
    id: 'primary_law',
    match: /\b(law|legal|precedent|statut\w*|treaty|treaties|jurisprud\w*|constitution\w*|moot|court|case\s*law|international\s*law|criminal|tort|contract)\b/i,
    subtitle: 'Cases, Statutes & Doctrine',
    description: 'Primary legal authorities: case law, judgments, ratios, constitutional doctrine, statutes, treaties, and binding citations.',
    keywords: [
      'jurisdiction', 'precedent', 'statute', 'constitution', 'constitutional', 'treaty', 'convention',
      'charter', 'ratio decidendi', 'obiter', 'holding', 'judicial review', 'basic structure',
      'fundamental rights', 'proportionality', 'unclos', 'icj', 'iccpr', 'echr', 'sovereignty',
      'delimitation', 'continental shelf', 'arbitration', 'tribunal', 'injunction', 'remedy',
      'doctrine', 'amendment', 'plaintiff', 'defendant', 'appellant', 'respondent', 'verdict',
      'judgment', 'supreme court', 'high court', 'parliament', 'liability', 'negligence',
      'mens rea', 'actus reus', 'estoppel', 'equity', 'customary international', 'jus cogens',
      'breach', 'indemnity', 'damages', 'fiduciary', 'ultra vires', 'natural justice', 'writ',
    ],
    genreRx: /\b(v\.|vs\.|article\s+\d+|section\s+\d+|§\s*\d+|\bair\s+\d{4}|\bscc\b|\bu\.s\.\s+\d+|\bicj\b|\bunclos\b|\biccpr\b|held that|ratio decidendi|prayer for relief|memorial|dissenting opinion)\b/gi,
  },
  {
    match: /\b(debate|rhetoric\w*|persuas\w*|speech\w*|oratory|advocacy|argument\s*craft)\b/i,
    subtitle: 'Framing, Rebuttal & Clash',
    description: 'Motions, constructive cases, framing, burdens of proof, rebuttal, steelmanning, and comparative weighing.',
    keywords: [
      'motion', 'thbt', 'thw', 'thr', 'ths', 'proposition', 'opposition', 'opening government',
      'closing government', 'constructive', 'rebuttal', 'weighing', 'burden of proof', 'framing',
      'clash', 'impact', 'comparative', 'exclusivity', 'reversibility', 'probability', 'magnitude',
      'steelman', 'steelmanning', 'point of information', 'poi', 'reply speech', 'rhetoric',
      'persuasion', 'narrative', 'irony', 'audience', 'credibility', 'adjudication', 'speaker',
      'counterfactual', 'status quo', 'fiat', 'extension', 'whip', 'engagement', 'dialectic',
    ],
    genreRx: /\b(this house (believes|would|regrets|supports|prefers)|thbt|thw|thr|leader of opposition|opening government|closing opposition|burden of proof|comparative weighing|point of information|\bpoi\b|rebuttal)\b/gi,
  },
  {
    match: /\b(strateg\w*|policy|policies|govern\w*|institution\w*|decision\w*|geopolit\w*|diplomac\w*)\b/i,
    subtitle: 'Policy & Institutional Design',
    description: 'Leverage points, feedback loops, institutional design, governance trade-offs, and strategic decision-making.',
    keywords: [
      'leverage', 'feedback loop', 'second order', 'institutional', 'institution', 'governance',
      'policy', 'regulation', 'regulatory', 'incentive', 'principal agent', 'moral hazard',
      'goodhart', 'chesterton', 'constraint', 'bottleneck', 'irreversible', 'optionality',
      'asymmetric', 'game theory', 'equilibrium', 'deterrence', 'cooperation', 'public choice',
      'subsidy', 'taxation', 'bureaucracy', 'accountability', 'legacy', 'reform', 'execution',
      'tradeoff', 'moat', 'competition', 'allocation', 'externalities', 'coordination',
    ],
    genreRx: /\b(second-order|feedback loop|leverage point|chesterton'?s fence|principal-agent|policy brief|cost-benefit|institutional design|regulatory capture)\b/gi,
  },
  {
    match: /\b(analys\w*|logic\w*|reason\w*|critical|epistem\w*|probabil\w*|bayesian|mental\s*model\w*)\b/i,
    subtitle: 'Argumentation & Reasoning',
    description: 'First principles, falsification, probability, Bayesian updating, cognitive biases, and rigorous critique.',
    keywords: [
      'falsifiable', 'falsifiability', 'bayesian', 'prior', 'posterior', 'likelihood', 'base rate',
      'calibration', 'probability', 'survivorship bias', 'selection bias', 'confirmation bias',
      'narrative fallacy', 'map territory', 'first principles', 'syllogism', 'deduction',
      'induction', 'abduction', 'validity', 'soundness', 'fallacy', 'cognitive bias', 'heuristic',
      'hypothesis', 'crux', 'pre mortem', 'uncertainty', 'epistemology', 'decomposition',
      'steelman', 'contradiction', 'counterexample', 'necessary', 'sufficient', 'causation',
    ],
    genreRx: /\b(bayes|base rate|likelihood ratio|falsifiab|survivorship bias|cognitive bias|first principles|fallacy|necessary and sufficient|pre-mortem)\b/gi,
  },
  {
    match: /\b(empiric\w*|research\w*|scien\w*|data|statistic\w*|experiment\w*|econ\w*|psych\w*|neuro\w*|bio\w*|tech\w*|\bai\b|\bml\b)\b/i,
    subtitle: 'Evidence, Data & Science',
    description: 'Empirical papers, randomized trials, statistical analysis, methodology, datasets, and scientific mechanisms.',
    keywords: [
      'randomized', 'rct', 'control group', 'treatment', 'regression', 'p value', 'confidence interval',
      'statistical', 'significance', 'correlation', 'causal inference', 'dataset', 'sample size',
      'attrition', 'confounder', 'meta analysis', 'experiment', 'replication', 'empirical',
      'methodology', 'incidence', 'variance', 'distribution', 'algorithm', 'neural', 'optimization',
      'simulated annealing', 'adjacent possible', 'evolution', 'entropy', 'mechanism', 'benchmark',
      'cohort', 'longitudinal', 'survey', 'measurement', 'error rate', 'robustness', 'econometric',
    ],
    genreRx: /\b(\brct\b|p\s*[<=>]\s*0?\.\d+|confidence interval|regression|sample size|n\s*=\s*\d+|statistically significant|meta-analysis|doi:|arxiv:|\bstudy\b|\bcohort\b)\b/gi,
  },
  {
    match: /\b(philosoph\w*|ethic\w*|moral\w*|normativ\w*|political\s*theory|justice|metaphys\w*|existential\w*)\b/i,
    subtitle: 'Ethics, Justice & Theory',
    description: 'Moral philosophy, justice, normative ethics, social contract, human nature, and theoretical foundations.',
    keywords: [
      'justice', 'rawls', 'rawlsian', 'veil of ignorance', 'difference principle', 'deontology',
      'deontological', 'kant', 'kantian', 'utilitarian', 'utilitarianism', 'consequentialism',
      'virtue ethics', 'social contract', 'liberty', 'autonomy', 'equality', 'distributive',
      'normative', 'moral', 'ethics', 'ethical', 'rights', 'duty', 'obligation', 'dignity',
      'freedom', 'determinism', 'free will', 'consciousness', 'phenomenology', 'nihilism',
      'mimetic', 'desire', 'status game', 'human nature', 'aristotle', 'plato', 'hobbes', 'locke',
      'mill', 'nozik', 'sen', 'hart', 'dworkin', 'positivism', 'natural law', 'flourishing',
    ],
    genreRx: /\b(veil of ignorance|deontolog|utilitarian|social contract|justice as fairness|normative ethics|virtue ethics|categorical imperative|natural law|legal positivism)\b/gi,
  },
  {
    match: /\b(medicin\w*|health\w*|clinic\w*|patient\w*|biolog\w*|pharmac\w*|anatom\w*)\b/i,
    subtitle: 'Clinical & Health Science',
    description: 'Medical literature, diagnostics, clinical trials, pharmacology, and health outcomes.',
    keywords: ['clinical', 'patient', 'diagnosis', 'therapy', 'treatment', 'symptom', 'disease', 'pathology', 'pharmacology', 'dosage', 'biomarker', 'protocol', 'efficacy', 'prognosis'],
    genreRx: /\b(clinical trial|diagnosis|mg\/kg|prognosis|pathology|dosage)\b/gi,
  },
  {
    match: /\b(financ\w*|account\w*|tax\w*|invest\w*|market\w*|macro\w*|micro\w*|trade|corporate|m&a)\b/i,
    subtitle: 'Markets, Valuation & Capital',
    description: 'Financial analysis, valuation, corporate finance, taxation, capital allocation, and market dynamics.',
    keywords: ['valuation', 'ebitda', 'cash flow', 'balance sheet', 'equity', 'debt', 'dividend', 'capital', 'inflation', 'interest rate', 'monetary', 'fiscal', 'portfolio', 'derivative', 'hedge', 'liquidity', 'margin', 'revenue'],
    genreRx: /\b(ebitda|cash flow|balance sheet|basis points|yield curve|valuation|dcf)\b/gi,
  },
  {
    match: /\b(comput\w*|software|cod\w*|program\w*|engineer\w*|network\w*|cyber\w*|database\w*|machine\s*learning)\b/i,
    subtitle: 'Engineering & Computing',
    description: 'Software architecture, algorithms, distributed systems, databases, security, and machine learning.',
    keywords: ['algorithm', 'architecture', 'database', 'latency', 'throughput', 'api', 'protocol', 'encryption', 'security', 'compiler', 'runtime', 'distributed', 'kubernetes', 'docker', 'neural', 'transformer', 'gradient', 'inference'],
    genreRx: /\b(o\([n1log\s]+\)|api endpoint|tcp\/ip|sql query|runtime|gradient descent|transformer)\b/gi,
  },
  {
    match: /\b(histor\w*|archiv\w*|civiliz\w*|empire\w*|war\b|ancient|medieval|biograph\w*)\b/i,
    subtitle: 'Historical Context & Events',
    description: 'Historical events, primary chronicles, institutional memory, biographies, and long-term patterns.',
    keywords: ['century', 'empire', 'revolution', 'dynasty', 'colonial', 'treaty', 'archive', 'chronicle', 'war', 'regime', 'tradition', 'legacy', 'industrial', 'era', 'movement', 'primary source'],
    genreRx: /\b(\d{1,2}(st|nd|rd|th)\s+century|imperial|revolution|dynasty|colonial|chronicl)\b/gi,
  },
  {
    match: /\b(food|cook\w*|bak\w*|culinar\w*|recipe\w*|ferment\w*|gastronom\w*|kitchen|sourdough)\b/i,
    subtitle: 'Culinary Craft & Technique',
    description: 'Recipes, baking ratios, fermentation, flavor pairing, techniques, and kitchen experiments.',
    keywords: ['recipe', 'flour', 'hydration', 'fermentation', 'yeast', 'levain', 'starter', 'dough', 'baking', 'oven', 'crumb', 'salt', 'flavor', 'roast', 'simmer', 'spice', 'texture'],
    genreRx: /\b(hydration|fermentation|levain|bulk ferment|oven spring|recipe|tablespoon|teaspoon|preheat)\b/gi,
  },
];

// --- Closed-Loop Feedback Store ---
const FEEDBACK_KEY = 'rk_classifier_feedback';

function loadFeedback() {
  try {
    const parsed = JSON.parse(localStorage.getItem(FEEDBACK_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveFeedback(fb) {
  try {
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(fb));
  } catch {
    // ignore quota errors
  }
}

/**
 * Records a user correction (`Move to X` / manual Sector change / `Keep Here`)
 * so the local classifier continuously adapts to the user's personal taxonomy.
 */
export function recordClassifierFeedback(note, chosenDomainId, rejectedDomainId = null) {
  if (!note || !chosenDomainId) return;
  const fb = loadFeedback();
  const toks = Array.from(new Set(tokenizeStemmed(`${note.title || ''} ${(note.tags || []).join(' ')} ${(note.content || '').slice(0, 800)}`))).slice(0, 20);
  if (!toks.length) return;

  if (!fb[chosenDomainId]) fb[chosenDomainId] = {};
  for (const t of toks) {
    fb[chosenDomainId][t] = Math.min(8, (fb[chosenDomainId][t] || 0) + 1.2);
  }
  if (rejectedDomainId && rejectedDomainId !== chosenDomainId) {
    if (!fb[rejectedDomainId]) fb[rejectedDomainId] = {};
    for (const t of toks) {
      fb[rejectedDomainId][t] = Math.max(-5, (fb[rejectedDomainId][t] || 0) - 0.8);
    }
  }
  saveFeedback(fb);
}

// --- Shared Tokenization (reuses stem() from cognitive.js!) ---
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

function rawWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, target, alias) => `${target} ${alias || ''}`)
    .replace(/[`*_#[\]()|{}.,;:!?"'“”‘’/\\—–-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

export function tokenizeStemmed(text) {
  return rawWords(text).map((w) => stem(w));
}

function extractBigrams(text) {
  const words = rawWords(text);
  const out = [];
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i];
    const b = words[i + 1];
    if (a.length >= 3 && b.length >= 3) {
      out.push(`${stem(a)} ${stem(b)}`);
    }
  }
  return out;
}

function extractHeadings(content) {
  const matches = String(content || '').match(/^#{1,3}\s+(.+)$/gm) || [];
  return matches.map((m) => m.replace(/^#{1,3}\s+/, '').trim()).join(' ');
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMatchingDiscipline(dom) {
  const name = String(dom.name || '');
  const sub = `${dom.subtitle || ''} ${dom.description || ''}`;
  let best = null;
  let bestScore = 0;
  for (const p of DISCIPLINE_PROFILES) {
    let sc = 0;
    if (p.match.test(name)) sc += 3;
    if (p.match.test(sub)) sc += 1;
    if (sc > bestScore) {
      bestScore = sc;
      best = p;
    }
  }
  return bestScore > 0 ? best : null;
}

/**
 * Generates a clean Subtitle, Description, and Signal Keywords straight from
 * a Sector's title (plus optional uploaded doc context). 100% offline & editable.
 */
export function inferSectorProfileFromTitle(title, sampleDoc = null) {
  const cleanTitle = String(title || '').trim();
  const disc = DISCIPLINE_PROFILES.find((p) => p.match.test(cleanTitle));

  const titleWords = rawWords(cleanTitle).filter((w) => !JUNK_NEW_TAG_WORDS.has(w));
  const titleLabel = titleWords.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const docPhrases = sampleDoc ? extractKeyphrases(sampleDoc, 8).map((p) => p.replace(/-/g, ' ')) : [];

  if (disc) {
    const mergedKw = Array.from(new Set([...titleWords, ...disc.keywords.slice(0, 14), ...docPhrases])).slice(0, 18);
    return {
      subtitle: disc.subtitle,
      description: disc.description,
      keywords: mergedKw,
    };
  }

  const mergedKw = Array.from(new Set([...titleWords, ...docPhrases])).slice(0, 14);
  return {
    subtitle: titleLabel ? `${titleLabel} Notes & Sources` : 'Custom Sector',
    description: titleLabel
      ? `Notes, sources, arguments, and references focused on ${titleLabel.toLowerCase()}${docPhrases.length ? ` — including ${docPhrases.slice(0, 3).join(', ')}` : ''}.`
      : 'Custom topic sector for related notes and sources.',
    keywords: mergedKw,
  };
}

/**
 * Builds a smart new-Sector name from an uploaded document using keyphrases
 * instead of randomly picking the top 2 raw words.
 */
function suggestNewSectorName(doc) {
  const phrases = extractKeyphrases(doc, 3);
  if (phrases.length) {
    const pretty = phrases[0]
      .split('-')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    if (pretty.length >= 4) return pretty;
  }
  const tWords = rawWords(doc.title || '').filter((w) => w.length >= 4 && !JUNK_NEW_TAG_WORDS.has(w));
  if (tWords.length >= 2) {
    return `${tWords[0].charAt(0).toUpperCase() + tWords[0].slice(1)} & ${tWords[1].charAt(0).toUpperCase() + tWords[1].slice(1)}`;
  }
  if (tWords.length === 1) return `${tWords[0].charAt(0).toUpperCase() + tWords[0].slice(1)} Studies`;
  return 'New Sector';
}

/**
 * Builds a weighted TF map combining stemmed unigrams, bigrams, title, headings,
 * tags, and source metadata.
 */
function buildDocFeatures(doc) {
  const title = String(doc.title || '');
  const content = String(doc.content || '').slice(0, 20000);
  const headings = extractHeadings(content);
  const tags = Array.isArray(doc.tags) ? doc.tags.join(' ') : '';
  const source = String(doc.source || '');

  const tf = new Map();
  const addTokens = (list, w) => {
    for (const t of list) tf.set(t, (tf.get(t) || 0) + w);
  };

  addTokens(tokenizeStemmed(title), 3.5);
  addTokens(extractBigrams(title), 4.5);
  addTokens(tokenizeStemmed(tags), 3.0);
  addTokens(tokenizeStemmed(headings), 2.0);
  addTokens(extractBigrams(headings), 2.5);
  addTokens(tokenizeStemmed(source), 2.0);
  addTokens(tokenizeStemmed(content), 1.0);
  addTokens(extractBigrams(content.slice(0, 8000)), 1.4);

  return {
    tf,
    lowerFull: `${title}\n${source}\n${headings}\n${content.slice(0, 14000)}`.toLowerCase(),
    lowerTitle: title.toLowerCase(),
  };
}

function buildTF(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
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
    if (raw <= 0) continue;
    const df = docFreq.get(term) || 1;
    // Skip super-generic terms present in >75% of all notes
    if (totalDocs >= 8 && df / totalDocs > 0.78) continue;
    const idf = Math.log(1 + totalDocs / df);
    const w = (1 + Math.log(raw)) * idf;
    vec.set(term, w);
    normSq += w * w;
  }
  return { vec, norm: Math.sqrt(normSq) || 0 };
}

/**
 * Builds reusable corpus statistics & per-Sector models once for fast classification
 * and periodic auditing across 1000s of notes.
 */
function buildCorpusContext(domains, notes) {
  const feedback = loadFeedback();
  const docFreq = new Map();
  const noteFeats = new Map();
  const noteVecs = new Map();

  for (const n of notes) {
    if (!n) continue;
    const feat = buildDocFeatures(n);
    noteFeats.set(n.id, feat);
    for (const term of feat.tf.keys()) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const totalDocs = Math.max(2, notes.length + domains.length);
  for (const n of notes) {
    if (!n) continue;
    noteVecs.set(n.id, toIdfVec(noteFeats.get(n.id).tf, docFreq, totalDocs));
  }

  const sectorMeta = new Map();
  for (const dom of domains) {
    const disc = findMatchingDiscipline(dom);
    const customKw = Array.isArray(dom.keywords) ? dom.keywords : [];
    const baseKw = Array.from(new Set([
      ...customKw.map((k) => String(k || '').toLowerCase().trim()).filter(Boolean),
      ...(disc?.keywords || []),
    ]));
    const metaText = `${dom.name || ''} ${dom.subtitle || ''} ${dom.description || ''} ${(dom.areas || []).join(' ')} ${baseKw.join(' ')}`;
    const metaTF = new Map();
    for (const t of tokenizeStemmed(metaText)) metaTF.set(t, (metaTF.get(t) || 0) + 3.0);
    for (const t of extractBigrams(metaText)) metaTF.set(t, (metaTF.get(t) || 0) + 4.0);
    for (const term of metaTF.keys()) docFreq.set(term, (docFreq.get(term) || 0) + 1);

    sectorMeta.set(dom.id, {
      dom,
      disc,
      keywords: baseKw,
      metaVec: toIdfVec(metaTF, docFreq, totalDocs),
      feedback: feedback[dom.id] || {},
      areaKeywords: new Map(
        (dom.areas || []).map((area) => {
          const atf = buildTF([...tokenizeStemmed(area), ...extractBigrams(area)]);
          return [area, { area, atf }];
        })
      ),
    });
  }

  return { docFreq, totalDocs, noteFeats, noteVecs, sectorMeta };
}

const JOURNAL_SECTOR_RX = /\b(law\s*journal\w*|law\s*review\w*|legal\s*scholarship|journal\w*|scholarship|commentar\w*|periodical\w*|academic|article\w*|essay\w*|working\s*paper\w*|research|secondary)\b/i;
const PRIMARY_LAW_SECTOR_RX = /\b(precedent|case\s*law|judgment\w*|statut\w*|treaty|treaties|primary\s*law|law\s*&\s*precedent)\b/i;
const JOURNAL_AREA_RX = /\b(journal\w*|review\w*|article\w*|scholarship|commentar\w*|essay\w*|paper\w*|secondary|academic|doctrine)\b/i;
const CASE_AREA_RX = /\b(case\s*law|cases|precedent\w*|judgment\w*|decision\w*|holding\w*)\b/i;
const STATUTE_AREA_RX = /\b(statut\w*|legislation|acts|treaty|treaties|charter\w*|convention\w*|code\w*|regulation\w*)\b/i;

/**
 * Classifies a legal document as secondary scholarship ('journal'),
 * primary court decision ('case'), legislation/treaty ('statute'), or 'other'.
 * Prevents law journal articles (which heavily cite cases & statutes) from being
 * routed into primary precedent/case-law Sectors or sub-Areas.
 */
export function detectLegalDocKind(lowerFull = '', lowerTitle = '') {
  const full = String(lowerFull || '');
  const title = String(lowerTitle || '');

  const journalTitleStrong = [
    /\blaw\s+review\b/i,
    /\blaw\s+journal\b/i,
    /\bjournal\s+of\b/i,
    /\bl\.?\s*rev\.?\b/i,
    /\bl\.?\s*j\.?\b/i,
    /\bcase\s+comment\b/i,
    /\bbook\s+review\b/i,
    /\bsymposium\b/i,
    /\bworking\s+paper\b/i,
    /\bliterature\s+review\b/i,
    /\bcommentary\b/i,
    /\beditorial\b/i,
  ];
  const journalStrongRx = /\b(law\s+review|law\s+journal|journal\s+of|l\.?\s*rev\.?|l\.?\s*j\.?|ssrn|heinonline|jstor|issn\s*[:#]?\s*\d{4}|doi\s*:|10\.\d{4}\/|electronic\s+copy\s+available|peer[- ]reviewed|symposium|case\s+comment|book\s+review|working\s+paper|professor\s+of\s+law|faculty\s+of\s+law|school\s+of\s+law|university\s+press|all\s+rights\s+reserved|vol\.?\s*\d+\s*[,;:]?\s*(?:no\.?|issue)\s*\d+)\b/gi;
  const journalWeakRx = /(?:^|[\n\r.:])\s*(?:abstract|keywords?|author(?:'s)?\s+note|bibliography|acknowledg?ments|introduction)\s*(?:[:\n\r—–-]|$)|\b(footnotes?|literature\s+review|scholarship|doctrinal\s+essay|working\s+draft|unpublished\s+manuscript)\b/gi;

  const caseTitleRx = /\b(v\.|vs\.|versus)\b|\bin\s+re\b|\bex\s+parte\b/i;
  const caseStrongRx = /\b(in\s+the\s+(?:supreme|high|district|appellate|federal|constitutional)\s+court|coram\b|before\s+the\s+hon'?ble|per\s+curiam|delivering\s+the\s+judgment|judgment\s+reserved|date\s+of\s+(?:judgment|decision)|decided\s+on|neutral\s+citation|writ\s+petition|appeal\s+(?:dismissed|allowed)|dissenting\s+opinion|concurring\s+opinion|prayer\s+for\s+relief|order\s+and\s+judgment)\b/gi;
  const casePartyRx = /\b(petitioner|appellant|plaintiff|respondent|defendant|held\s+that|ratio\s+decidendi)\b/gi;

  const statuteTitleRx = /\b(act,?\s*\d{4}|act\s+of\s+\d{4}|constitution\s+of|treaty\s+(?:on|of|between)|convention\s+on|charter\s+of|code\s+of|bill,?\s*\d{4}|ordinance,?\s*\d{4}|regulations?,?\s*\d{4}|rules,?\s*\d{4})\b/i;
  const statuteStrongRx = /\b(be\s+it\s+enacted|enacted\s+by\s+parliament|short\s+title\s+and\s+commencement|in\s+exercise\s+of\s+the\s+powers\s+conferred|whereas\s+the\s+states\s+parties|the\s+states\s+parties\s+to\s+this|done\s+at\s+\w+,?\s+this)\b/gi;
  const statuteClauseRx = /\b(?:section|article)\s+\d+[a-z]?\s*[.—–-]/gi;

  const uniqCount = (rx, text) => {
    rx.lastIndex = 0;
    const hits = text.match(rx) || [];
    return new Set(hits.map((h) => h.toLowerCase().replace(/\s+/g, ' ').trim())).size;
  };

  let journalTitleHits = 0;
  for (const rx of journalTitleStrong) {
    if (rx.test(title)) journalTitleHits += 1;
  }
  const journalStrong = uniqCount(journalStrongRx, full);
  const journalWeak = uniqCount(journalWeakRx, full);
  const journalHits = journalTitleHits * 2 + journalStrong * 1.5 + Math.min(2, journalWeak * 0.6);

  const caseTitleHit = caseTitleRx.test(title) && journalTitleHits === 0 ? 1 : 0;
  const caseStrong = uniqCount(caseStrongRx, full);
  const caseParty = uniqCount(casePartyRx, full);
  const caseHits = caseTitleHit * 2.2 + caseStrong * 1.6 + Math.min(2, caseParty * 0.5);

  const statuteTitleHit = statuteTitleRx.test(title) && journalTitleHits === 0 ? 1 : 0;
  const statuteStrong = uniqCount(statuteStrongRx, full);
  const statuteClauses = Math.min(4, uniqCount(statuteClauseRx, full));
  const statuteHits = statuteTitleHit * 2.2 + statuteStrong * 1.8 + (statuteClauses >= 3 ? 1.5 : 0);

  let kind = 'other';
  // Secondary scholarship wins whenever explicit publication/journal metadata is present,
  // even if the article heavily cites cases and statutes.
  if (journalTitleHits >= 1 || journalStrong >= 2 || (journalStrong >= 1 && journalWeak >= 1)) {
    if (caseStrong >= 3 && journalTitleHits === 0 && journalStrong === 1) {
      kind = 'case';
    } else {
      kind = 'journal';
    }
  } else if (caseHits >= 2.0 && caseHits >= statuteHits) {
    kind = 'case';
  } else if (statuteHits >= 2.2) {
    kind = 'statute';
  } else if (journalHits >= 1.5 && caseStrong === 0 && statuteStrong === 0) {
    kind = 'journal';
  }

  return {
    kind,
    journalHits: Number(journalHits.toFixed(2)),
    caseHits: Number(caseHits.toFixed(2)),
    statuteHits: Number(statuteHits.toFixed(2)),
  };
}

function scoreDocAgainstSectors(docFeat, docVec, docId, domains, notes, ctx, vaultIndex = null) {
  const neighborCounts = new Map();
  if (docId && vaultIndex?.undirMap) {
    const nbrs = vaultIndex.undirMap.get(docId);
    if (nbrs) {
      for (const nid of nbrs) {
        const nbr = vaultIndex.noteMap?.get(nid);
        if (nbr?.domainId) neighborCounts.set(nbr.domainId, (neighborCounts.get(nbr.domainId) || 0) + 1);
      }
    }
  }

  const docKind = detectLegalDocKind(docFeat.lowerFull, docFeat.lowerTitle);
  const hasJournalSector = domains.some((d) =>
    JOURNAL_SECTOR_RX.test(`${d.name || ''} ${d.subtitle || ''} ${d.description || ''}`)
  );

  // Precompute top-12 nearest individual notes (k-NN voting — immune to poisoned centroids!)
  const knnHits = [];
  for (const other of notes) {
    if (!other || other.id === docId) continue;
    const oVec = ctx.noteVecs.get(other.id);
    if (!oVec) continue;
    const sim = cosineMap(docVec.vec, docVec.norm, oVec.vec, oVec.norm);
    if (sim >= 0.08) knnHits.push({ domainId: other.domainId, area: other.area || '', sim });
  }
  knnHits.sort((a, b) => b.sim - a.sim);
  const topK = knnHits.slice(0, 7);
  const knnSum = topK.reduce((acc, h) => acc + h.sim, 0) || 1;
  const knnByDomain = new Map();
  const knnByArea = new Map();
  for (const h of topK) {
    knnByDomain.set(h.domainId, (knnByDomain.get(h.domainId) || 0) + h.sim);
    if (h.area) {
      const k = `${h.domainId}::${h.area}`;
      knnByArea.set(k, (knnByArea.get(k) || 0) + h.sim);
    }
  }

  const ranked = domains.map((dom) => {
    const meta = ctx.sectorMeta.get(dom.id);
    const reasons = [];
    const domLabel = `${dom.name || ''} ${dom.subtitle || ''} ${dom.description || ''}`;
    const isJournalSector = JOURNAL_SECTOR_RX.test(domLabel);
    const isPrimaryLawSector = PRIMARY_LAW_SECTOR_RX.test(domLabel) && !isJournalSector;
    const hasJournalArea = (dom.areas || []).some((a) => JOURNAL_AREA_RX.test(a));

    // 1. Sector metadata + curated discipline/custom keyword cosine (strong cold-start!)
    const metaCos = cosineMap(docVec.vec, docVec.norm, meta.metaVec.vec, meta.metaVec.norm);

    // 2. Direct keyword/phrase hits (high precision, zero polysemy collisions on phrases!)
    let kwScore = 0;
    const matchedKw = [];
    for (const kw of meta.keywords) {
      if (!kw || kw.length < 3) continue;
      const isPhrase = kw.includes(' ');
      if (isPhrase) {
        if (docFeat.lowerTitle.includes(kw)) { kwScore += 0.24; matchedKw.push(kw); }
        else if (docFeat.lowerFull.includes(kw)) { kwScore += 0.14; matchedKw.push(kw); }
      } else {
        const re = new RegExp(`\\b${escapeRe(kw)}\\b`, 'i');
        if (re.test(docFeat.lowerTitle)) { kwScore += 0.16; matchedKw.push(kw); }
        else if (re.test(docFeat.lowerFull)) { kwScore += 0.055; if (matchedKw.length < 5) matchedKw.push(kw); }
      }
    }
    kwScore = Math.min(0.62, kwScore);
    if (matchedKw.length) reasons.push(`Keywords: ${matchedKw.slice(0, 3).join(', ')}`);

    // 3. Structural / genre citation detector
    let genreScore = 0;
    if (meta.disc?.genreRx) {
      meta.disc.genreRx.lastIndex = 0;
      const hits = docFeat.lowerFull.match(meta.disc.genreRx) || [];
      const uniq = new Set(hits.map((h) => h.toLowerCase().trim()));
      if (uniq.size) {
        genreScore = Math.min(0.32, uniq.size * 0.11);
        reasons.push(`Pattern: ${Array.from(uniq).slice(0, 2).join(', ')}`);
      }
    }

    // 4. k-NN voting from top similar individual notes (never poisoned by one outlier!)
    const rawKnn = knnByDomain.get(dom.id) || 0;
    const knnVote = topK.length ? (rawKnn / knnSum) * Math.min(1, topK[0].sim * 2.4) * 0.34 : 0;
    if (rawKnn > 0.16) reasons.push('Similar notes');

    // 5. Graph-neighbor Sector prior (connected [[wikilinks]] & typed edges)
    const nbrCount = neighborCounts.get(dom.id) || 0;
    const graphScore = nbrCount > 0 ? Math.min(0.24, nbrCount * 0.085) : 0;
    if (nbrCount > 0) reasons.push(`${nbrCount} linked note${nbrCount === 1 ? '' : 's'}`);

    // 6. Closed-loop user feedback adjustment
    let fbScore = 0;
    for (const term of docFeat.tf.keys()) {
      if (meta.feedback[term]) fbScore += meta.feedback[term] * 0.015;
    }
    fbScore = Math.max(-0.12, Math.min(0.18, fbScore));

    // Exact Sector name boost in title
    let titleBoost = 0;
    for (const nt of rawWords(`${dom.name || ''}`)) {
      if (nt.length >= 4 && new RegExp(`\\b${escapeRe(nt)}\\b`, 'i').test(docFeat.lowerTitle)) {
        titleBoost += 0.14;
      }
    }

    // 7. Primary-vs-secondary legal document routing adjustment
    let docKindAdj = 0;
    if (docKind.kind === 'journal') {
      if (isJournalSector) {
        docKindAdj = 0.28;
        reasons.unshift('Pattern: law journal / article');
      } else if (isPrimaryLawSector) {
        if (hasJournalSector) docKindAdj = -0.24;
        else if (!hasJournalArea) docKindAdj = -0.16;
      }
    } else if (docKind.kind === 'case' || docKind.kind === 'statute') {
      if (isPrimaryLawSector) {
        docKindAdj = 0.16;
        reasons.unshift(`Pattern: primary ${docKind.kind}`);
      } else if (isJournalSector) {
        docKindAdj = -0.2;
      }
    }

    const total = Math.max(0, Math.min(1, metaCos * 0.55 + kwScore + genreScore + knnVote + graphScore + fbScore + titleBoost + docKindAdj));

    // Best matching sub-Area inside this Sector
    let bestArea = '';
    let bestAreaScore = 0;
    for (const [areaName, info] of meta.areaKeywords.entries()) {
      const areaLower = areaName.toLowerCase();
      let aScore = 0;
      if (areaLower.length >= 3 && docFeat.lowerFull.includes(areaLower)) aScore += 0.35;
      const aVec = toIdfVec(info.atf, ctx.docFreq, ctx.totalDocs);
      aScore += cosineMap(docVec.vec, docVec.norm, aVec.vec, aVec.norm) * 0.4;
      const knnArea = knnByArea.get(`${dom.id}::${areaName}`) || 0;
      aScore += (knnArea / knnSum) * 0.35;

      if (docKind.kind === 'journal') {
        if (JOURNAL_AREA_RX.test(areaName)) aScore += 0.45;
        else if (CASE_AREA_RX.test(areaName) || STATUTE_AREA_RX.test(areaName)) aScore -= 0.25;
      } else if (docKind.kind === 'case') {
        if (CASE_AREA_RX.test(areaName)) aScore += 0.35;
        else if (JOURNAL_AREA_RX.test(areaName)) aScore -= 0.25;
      } else if (docKind.kind === 'statute') {
        if (STATUTE_AREA_RX.test(areaName)) aScore += 0.35;
        else if (JOURNAL_AREA_RX.test(areaName)) aScore -= 0.25;
      }

      if (aScore > bestAreaScore) {
        bestAreaScore = aScore;
        bestArea = areaName;
      }
    }

    return {
      domainId: dom.id,
      domainName: dom.name,
      score: Number(total.toFixed(4)),
      bestArea: bestAreaScore >= 0.16 ? bestArea : '',
      bestAreaScore: Number(bestAreaScore.toFixed(4)),
      reasons: reasons.slice(0, 3),
    };
  }).sort((a, b) => b.score - a.score);

  return ranked;
}

/**
 * Classifies an uploaded document into the best Sector & sub-Area.
 * Flags genuinely low-confidence uploads so the UI can prompt creating a new Sector
 * (with auto-inferred Subtitle, Description, and Signal Keywords!).
 */
export function classifySectorAndArea(doc, domains, existingNotes = [], vaultIndex = null) {
  if (!domains?.length) {
    const inferred = inferSectorProfileFromTitle(suggestNewSectorName(doc), doc);
    return {
      bestDomainId: null,
      bestArea: '',
      confidence: 0,
      margin: 0,
      reasons: [],
      ranked: [],
      needsNewSector: true,
      suggestedSectorName: suggestNewSectorName(doc),
      suggestedSectorProfile: inferred,
    };
  }

  const ctx = buildCorpusContext(domains, existingNotes);
  const docFeat = buildDocFeatures(doc);
  const docVec = toIdfVec(docFeat.tf, ctx.docFreq, ctx.totalDocs);
  const ranked = scoreDocAgainstSectors(docFeat, docVec, doc.id || null, domains, existingNotes, ctx, vaultIndex);

  const top = ranked[0];
  const second = ranked[1];
  const confidence = top ? top.score : 0;
  const margin = top && second ? Number((top.score - second.score).toFixed(4)) : confidence;
  const needsNewSector = confidence < 0.14;
  const suggestedSectorName = suggestNewSectorName(doc);

  return {
    bestDomainId: top?.domainId || domains[0].id,
    bestArea: top?.bestArea || '',
    confidence,
    margin,
    reasons: top?.reasons || [],
    ranked,
    needsNewSector,
    suggestedSectorName,
    suggestedSectorProfile: inferSectorProfileFromTitle(suggestedSectorName, doc),
  };
}

/**
 * Smart 5-Gate Keyphrase Extractor (RAKE-style) — returns crisp 1-2 word domain
 * concepts from the document's main focus, never junk filler words.
 */
export function extractKeyphrases(doc, maxCount = 5, blocklist = []) {
  const blocked = new Set([...JUNK_NEW_TAG_WORDS, ...(blocklist || []).map((b) => sanitizeTag(b)).filter(Boolean)]);
  const title = String(doc.title || '');
  const headings = extractHeadings(doc.content || '');
  const body = String(doc.content || '').slice(0, 14000);

  const phraseScores = new Map();
  const scoreChunk = (text, multiplier) => {
    const cleaned = String(text || '')
      .toLowerCase()
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[^a-z0-9\s-]/g, ' | ');
    const segments = cleaned.split('|');
    for (const seg of segments) {
      const tokens = seg.trim().split(/\s+/).filter((t) => t.length >= 3 && !/^\d+$/.test(t));
      // Build 2-word meaningful phrases (preferred!) and strong single nouns
      for (let i = 0; i < tokens.length; i++) {
        const w1 = tokens[i];
        if (blocked.has(w1) || w1.length < 4 || w1.length > 22) continue;
        // Single-word candidate (only strong if title/heading or repeated)
        phraseScores.set(w1, (phraseScores.get(w1) || 0) + multiplier * 0.75);

        if (i + 1 < tokens.length) {
          const w2 = tokens[i + 1];
          if (!blocked.has(w2) && w2.length >= 3 && w2.length <= 20 && w1 !== w2) {
            const bg = `${w1}-${w2}`;
            if (!blocked.has(bg)) {
              phraseScores.set(bg, (phraseScores.get(bg) || 0) + multiplier * 1.9);
            }
          }
        }
      }
    }
  };

  scoreChunk(title, 4.0);
  scoreChunk(headings, 2.2);
  scoreChunk(body, 0.45);

  // Filter out weak one-off body words that didn't appear in title/headings or repeat strongly
  const candidates = Array.from(phraseScores.entries())
    .filter(([phrase, score]) => score >= 2.2 && !blocked.has(sanitizeTag(phrase)))
    .sort((a, b) => b[1] - a[1]);

  const picked = [];
  const pickedStems = new Set();
  const usedWordStems = new Set();
  for (const [phrase] of candidates) {
    const parts = phrase.split('-').map((w) => stem(w));
    const pStems = parts.join('-');
    if (pickedStems.has(pStems)) continue;
    // Skip overlapping word stems so we never emit BOTH randomized-controlled AND controlled-trial
    if (parts.some((ps) => usedWordStems.has(ps))) continue;
    picked.push(sanitizeTag(phrase));
    pickedStems.add(pStems);
    for (const ps of parts) usedWordStems.add(ps);
    if (picked.length >= maxCount) break;
  }

  return picked.filter(Boolean);
}

/**
 * 5-Gate Safe New-Tag Creator:
 *  1) RAKE-style 1-2 word keyphrase extraction
 *  2) Title & heading weighted main focus
 *  3) Strict stopword/boilerplate/blocklist killer
 *  4) Stem & substring deduplication against existing tags
 *  5) Hard cap (default 2 new tags per upload)
 */
export function proposeSmartNewTags(doc, existingNotes = [], maxNewTags = 2, blocklist = []) {
  if (!maxNewTags || maxNewTags <= 0) return [];
  const blockSet = new Set((blocklist || []).map((b) => sanitizeTag(b)).filter(Boolean));
  const existingTags = new Set();
  const existingStems = new Set();
  for (const n of existingNotes) {
    for (const t of n.tags || []) {
      const clean = sanitizeTag(t);
      if (!clean) continue;
      existingTags.add(clean);
      existingStems.add(clean.split('-').map((p) => stem(p)).join('-'));
    }
  }
  const onDoc = new Set((doc.tags || []).map((t) => sanitizeTag(t)));
  const candidates = extractKeyphrases(doc, maxNewTags * 4, blocklist);

  const approved = [];
  for (const cand of candidates) {
    if (!cand || cand.length < 4 || cand.length > 32) continue;
    if (blockSet.has(cand) || existingTags.has(cand) || onDoc.has(cand)) continue;
    const cStem = cand.split('-').map((p) => stem(p)).join('-');
    if (existingStems.has(cStem)) continue;
    // Avoid near-duplicate single word when existing tag already covers that exact stem
    if (!cand.includes('-') && Array.from(existingStems).some((es) => es.split('-').includes(cStem))) continue;
    approved.push(cand);
    existingStems.add(cStem);
    if (approved.length >= maxNewTags) break;
  }
  return approved;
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

    const blob = getNoteSearchBlob(note);
    const hasQuickHit =
      blob.combined.includes(phrase) ||
      (parts.length > 0 && parts.some((p) => blob.combined.includes(p)));
    if (!hasQuickHit) continue;

    let score = 0;
    if (phraseRe.test(blob.titleLower)) score += 6.0;
    else if (phraseRe.test(blob.sourceLower)) score += 4.5;
    else if (phraseRe.test(blob.bodyLower)) {
      const m = blob.bodyLower.match(new RegExp(`\\b${escapeRe(phrase)}\\b`, 'gi'));
      score += Math.min(4.5, (m ? m.length : 1) * 1.6);
    }

    if (partRes.length > 1) {
      let partHits = 0;
      for (const pr of partRes) {
        if (pr.re.test(blob.titleLower)) { score += 2.2; partHits += 1; }
        else if (pr.re.test(blob.combined)) { score += 0.9; partHits += 1; }
      }
      if (partHits === partRes.length) score += 2.0;
    }

    if (score >= 3.0) matchedIds.push(note.id);
  }
  return matchedIds;
}

/**
 * Periodic Sort Audit v2: uses the exact Unified Local Engine v2 (k-NN + keywords +
 * genre + graph neighbors + feedback, excluding each note from itself) and returns
 * crisp human-readable "Why" reasons for every flagged note.
 */
export function auditMisplacedNotes(notes = [], domains = [], dismissedMap = {}, maxItems = 12, vaultIndex = null) {
  if (!Array.isArray(notes) || !Array.isArray(domains)) return [];
  if (domains.length < 2 || notes.length < 3) return [];

  const domainById = new Map(domains.map((d) => [d.id, d]));
  const ctx = buildCorpusContext(domains, notes);
  const flagged = [];

  for (const note of notes) {
    if (!note || !domainById.has(note.domainId)) continue;
    const rawContent = String(note.content || '');
    const wordCount = rawContent.trim() ? rawContent.trim().split(/\s+/).length : 0;
    if (wordCount < 14) continue;

    const feat = ctx.noteFeats.get(note.id);
    const vec = ctx.noteVecs.get(note.id);
    if (!feat || !vec || feat.tf.size < 3) continue;

    const ranked = scoreDocAgainstSectors(feat, vec, note.id, domains, notes, ctx, vaultIndex);
    const best = ranked[0];
    const curr = ranked.find((s) => s.domainId === note.domainId);
    if (!best || !curr || best.domainId === note.domainId) continue;

    const margin = best.score - curr.score;
    const isConfident = best.score >= 0.24 && margin >= 0.12 && best.score >= curr.score * 1.4;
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
      reasons: best.reasons || [],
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
