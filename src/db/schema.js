/**
 * Canonical schema constants for The Red Keep Second Brain.
 * Zero magic strings scattered across UI components.
 */

export const MATURITY_STAGES = [
  {
    id: 'whisper',
    label: 'Idea',
    sublabel: 'Quick',
    rank: 1,
    description: 'Raw sparks, questions, and quick fragments captured on the fly.',
    color: '#9c8f81',
  },
  {
    id: 'scroll',
    label: 'Note',
    sublabel: 'Source',
    rank: 2,
    description: 'Distilled readings, case notes, uploaded PDFs, quotes, and citations.',
    color: '#b89460',
  },
  {
    id: 'tome',
    label: 'Brief',
    sublabel: 'Evergreen',
    rank: 3,
    description: 'Structured, linked arguments, legal rules, and reusable core concepts.',
    color: '#c97e57',
  },
  {
    id: 'decree',
    label: 'Final',
    sublabel: 'Thesis',
    rank: 4,
    description: 'Finished memorials, essays, doctrines, and firm conclusions.',
    color: '#c4453d',
  },
];

export const MATURITY_MAP = Object.fromEntries(MATURITY_STAGES.map((m) => [m.id, m]));

export const EDGE_TYPES = [
  {
    id: 'links',
    label: 'Links',
    verb: 'references',
    inverseVerb: 'referenced by',
    color: '#8f8478',
    dash: [],
    directed: true,
  },
  {
    id: 'supports',
    label: 'Supports',
    verb: 'supports',
    inverseVerb: 'supported by',
    color: '#6b9a7b',
    dash: [],
    directed: true,
  },
  {
    id: 'contradicts',
    label: 'Contradicts',
    verb: 'contradicts',
    inverseVerb: 'contradicted by',
    color: '#c94c44',
    dash: [6, 4],
    directed: false,
  },
  {
    id: 'inspires',
    label: 'Inspires',
    verb: 'inspires',
    inverseVerb: 'inspired by',
    color: '#d4a359',
    dash: [3, 4],
    directed: true,
  },
  {
    id: 'derives_from',
    label: 'Derives From',
    verb: 'derives from',
    inverseVerb: 'gives rise to',
    color: '#7c96b0',
    dash: [],
    directed: true,
  },
  {
    id: 'analogizes',
    label: 'Analogizes',
    verb: 'mirrors / analogizes',
    inverseVerb: 'mirrored by',
    color: '#b8845c',
    dash: [2, 3],
    directed: false,
  },
  {
    id: 'questions',
    label: 'Questions',
    verb: 'calls into question',
    inverseVerb: 'questioned by',
    color: '#c26c5a',
    dash: [8, 3, 2, 3],
    directed: true,
  },
];

export const EDGE_TYPE_MAP = Object.fromEntries(EDGE_TYPES.map((e) => [e.id, e]));

export const LEGACY_GOT_DOMAIN_RENAMES = {
  'Tower of the Hand': { name: 'Strategy & Policy', subtitle: 'Policy & Institutional Design', description: 'Leverage points, feedback loops, decision theory, and institutional design.' },
  'Citadel of Inquiry': { name: 'Analysis & Logic', subtitle: 'Argumentation & Reasoning', description: 'First principles, falsification, probability, mental models, and rigorous critique.' },
  "Alchemists' Guild": { name: 'Debate & Rhetoric', subtitle: 'Framing, Rebuttal & Craft', description: 'Constructives, steelmanning, rebuttal, weighing, narrative framing, and persuasion.' },
  "Baelor's Archive": { name: 'Law & Precedent', subtitle: 'Cases, Statutes & Treaties', description: 'Case law, ratios, constitutional doctrine, statutes, international treaties, and citations.' },
  "Maesters' Observatory": { name: 'Empirical Research', subtitle: 'Evidence, Data & Science', description: 'Studies, empirical papers, economics, technology, cognitive science, and verification.' },
  'Shadow Court': { name: 'Philosophy & Ethics', subtitle: 'Jurisprudence & Theory', description: 'Legal theory, ethics, incentives, political philosophy, psychology, and human nature.' },
};

export const DEFAULT_DOMAINS = [
  {
    id: 'strategy',
    name: 'Strategy & Policy',
    subtitle: 'Policy & Institutional Design',
    color: '#c89b5a',
    angle: -90, // degrees for radial throne hall
    description: 'Leverage points, feedback loops, decision theory, and institutional design.',
  },
  {
    id: 'analytics',
    name: 'Analysis & Logic',
    subtitle: 'Argumentation & Reasoning',
    color: '#7b97ab',
    angle: -30,
    description: 'First principles, falsification, probability, mental models, and rigorous critique.',
  },
  {
    id: 'creative',
    name: 'Debate & Rhetoric',
    subtitle: 'Framing, Rebuttal & Craft',
    color: '#c95c48',
    angle: 30,
    description: 'Constructives, steelmanning, rebuttal, weighing, narrative framing, and persuasion.',
  },
  {
    id: 'history',
    name: 'Law & Precedent',
    subtitle: 'Cases, Statutes & Treaties',
    color: '#b8845e',
    angle: 90,
    description: 'Case law, ratios, constitutional doctrine, statutes, international treaties, and citations.',
  },
  {
    id: 'science',
    name: 'Empirical Research',
    subtitle: 'Evidence, Data & Science',
    color: '#6e9a82',
    angle: 150,
    description: 'Studies, empirical papers, economics, technology, cognitive science, and verification.',
  },
  {
    id: 'philosophy',
    name: 'Philosophy & Ethics',
    subtitle: 'Ethics, Justice & Theory',
    color: '#a38976',
    angle: 210,
    description: 'Moral philosophy, justice, normative ethics, social contract, incentives, psychology, and human nature.',
  },
];

export const COUNCIL_SEATS = [
  {
    id: 'creative',
    title: 'Lateral / Framing',
    lens: 'Creative & Reframing',
    color: '#c95c48',
    summary: 'Seeks hidden analogies, inversions, fresh framings, and unexpected cross-sector links.',
    prompts: [
      'Invert the core premise completely: what would be true if the exact opposite assumption governed?',
      'Draw an analogy from an unrelated sector in your library. What structural resemblance surprises you?',
      'If this argument were stripped of every field convention, what core mechanism remains?',
      'What concrete illustration or tension makes this idea immediately persuasive?',
    ],
  },
  {
    id: 'systems',
    title: 'Strategist',
    lens: 'Systems & Second-Order',
    color: '#c89b5a',
    summary: 'Maps feedback loops, second- and third-order effects, bottlenecks, and asymmetric leverage.',
    prompts: [
      'Trace the second- and third-order consequences: if this succeeds completely, what new problem does it create?',
      'Where is the single highest-leverage node—the small hinge that moves the entire system?',
      'What reinforcing or balancing feedback loop governs this over five years instead of five days?',
      'Who holds the incentives, and how does every actor adapt when they pursue self-interest?',
    ],
  },
  {
    id: 'analytical',
    title: 'Researcher',
    lens: 'Evidence & Base Rates',
    color: '#7b97ab',
    summary: 'Checks variables, base rates, empirical mechanisms, and falsifiability.',
    prompts: [
      'What single observable piece of evidence would decisively falsify your current thesis?',
      'What is the base rate here—are you treating an outlier exception as the default rule?',
      'Break this issue into three mutually exclusive sub-questions. Which one holds the most uncertainty?',
      'Which claim in your current notes rests on borrowed authority rather than first-hand mechanism?',
    ],
  },
  {
    id: 'critical',
    title: 'Red Team / Critic',
    lens: 'Steelman & Pre-Mortem',
    color: '#c4453d',
    summary: 'Steelmans the strongest opposing case, spots blind spots, and runs a tough pre-mortem.',
    prompts: [
      'Write the strongest, most intellectually honest case *against* this position—the version a top rival would run.',
      'Pre-mortem: imagine this completely lost twelve months from now. Name the three most likely causes.',
      'Which cherished assumption are you protecting out of habit rather than merit?',
      'Where is the edge case, jurisdiction, or scale threshold where this rule quietly breaks down?',
    ],
  },
  {
    id: 'first_principles',
    title: 'Legal Analyst',
    lens: 'Definitions & Axioms',
    color: '#a38976',
    summary: 'Strips jargon down to precise definitions, rules, exceptions, and bedrock constraints.',
    prompts: [
      'Define the central term without circular synonyms. What is the exact legal or logical threshold?',
      'Which constraints here are binding rules vs. discretionary norms or conventions?',
      'Rebuild the argument from the ground up using only two axioms that both sides must concede.',
      'What distinction are two different authorities conflating under the same label?',
    ],
  },
  {
    id: 'synthesis',
    title: 'Impact & Weighing',
    lens: 'Trade-offs & Verdict',
    color: '#6e9a82',
    summary: 'Balances trade-offs, weighs competing impacts, and distills the strongest conclusion.',
    prompts: [
      'What trade-off are you refusing to price? What must be conceded to keep the core thesis airtight?',
      'Compress the entire clash into a single falsifiable, memorable claim under 25 words.',
      'What is the strongest comparative weighing metric (magnitude, probability, reversibility, exclusivity)?',
      'Which existing notes in your library deserve to be merged, updated, or linked into this conclusion?',
    ],
  },
];

export const COUNCIL_SEAT_MAP = Object.fromEntries(COUNCIL_SEATS.map((s) => [s.id, s]));

export function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function slugify(text) {
  return String(text || 'untitled')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'untitled';
}

export function countWords(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function readingMinutes(text) {
  const words = countWords(text);
  return Math.max(1, Math.ceil(words / 220));
}

export function formatRelativeTime(timestamp) {
  if (!timestamp) return 'Unknown';
  const diff = Date.now() - timestamp;
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function todayChronicleTitle() {
  const d = new Date();
  return `Chronicle ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function stripMarkdownExcerpt(text, maxLen = 100) {
  return String(text || '')
    .replace(/^#+\s.*$/gm, '')
    .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, t, a) => a || t)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`~>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
