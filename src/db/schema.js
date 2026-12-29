/**
 * Canonical schema constants for The Red Keep Second Brain.
 * Zero magic strings scattered across UI components.
 */

export const MATURITY_STAGES = [
  {
    id: 'whisper',
    label: 'Whisper',
    sublabel: 'Fleeting',
    rank: 1,
    description: 'Raw sparks, half-formed intuitions, fragments captured in flight.',
    color: '#9c8f81',
  },
  {
    id: 'scroll',
    label: 'Scroll',
    sublabel: 'Literature',
    rank: 2,
    description: 'Distilled readings, quotes, observations, and external sources.',
    color: '#b89460',
  },
  {
    id: 'tome',
    label: 'Tome',
    sublabel: 'Evergreen',
    rank: 3,
    description: 'Atomic, original, heavily linked principles and enduring models.',
    color: '#c97e57',
  },
  {
    id: 'decree',
    label: 'Decree',
    sublabel: 'Thesis',
    rank: 4,
    description: 'Synthesized doctrines, creative manifestos, essays, and firm convictions.',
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
    subtitle: 'Jurisprudence & Theory',
    color: '#a38976',
    angle: 210,
    description: 'Legal theory, ethics, incentives, political philosophy, psychology, and human nature.',
  },
];

export const COUNCIL_SEATS = [
  {
    id: 'creative',
    title: 'Master of Whispers',
    lens: 'Creative & Lateral',
    color: '#c95c48',
    summary: 'Seeks hidden analogies, inversions, poetic reframings, and unexpected cross-domain collisions.',
    prompts: [
      'Invert the core premise completely: what would be true in a mirror world where the opposite law governs?',
      'Force a metaphor from an unrelated chamber in your vault. What structural resemblance surprises you?',
      'If this idea were stripped of every convention in its field, what weird, memorable artifact remains?',
      'What story, myth, or tension makes this concept immediately felt rather than merely understood?',
    ],
  },
  {
    id: 'systems',
    title: 'Hand of the King',
    lens: 'Systems & Strategy',
    color: '#c89b5a',
    summary: 'Maps feedback loops, second- and third-order effects, bottlenecks, and asymmetric leverage.',
    prompts: [
      'Trace the second- and third-order consequences: if this succeeds wildly, what new problem does it manufacture?',
      'Where is the single highest-leverage node—the small hinge that swings the entire heavy door?',
      'What reinforcing or balancing feedback loop governs this system over five years instead of five days?',
      'Who holds the incentives, and how does the system behave when every actor pursues self-interest?',
    ],
  },
  {
    id: 'analytical',
    title: 'Grand Maester',
    lens: 'Analytical & Evidence',
    color: '#7b97ab',
    summary: 'Decomposes variables, checks base rates, separates correlation from mechanism, and tests falsifiability.',
    prompts: [
      'What single observable piece of evidence would decisively falsify your current thesis?',
      'What is the base rate here—are you treating an extraordinary exception as the default rule?',
      'Decompose this problem into three mutually exclusive sub-questions. Which one carries the most uncertainty?',
      'Which claim in your current notes rests on borrowed authority rather than first-hand mechanism?',
    ],
  },
  {
    id: 'critical',
    title: 'Lord Commander',
    lens: 'Critical & Skeptic',
    color: '#c4453d',
    summary: 'Steelmans the sharpest rival view, audits blind spots, and runs an unflinching pre-mortem.',
    prompts: [
      'Write the strongest, most intellectually honest case *against* this position—the version a brilliant rival would publish.',
      'Pre-mortem: imagine this completely failed twelve months from now. Name the three most likely causes.',
      'Which cherished assumption are you protecting out of identity or sunk cost rather than merit?',
      'Where is the edge case, cultural context, or scale threshold where this rule quietly breaks down?',
    ],
  },
  {
    id: 'first_principles',
    title: 'Master of Laws',
    lens: 'First Principles',
    color: '#a38976',
    summary: 'Strips away analogy and jargon down to bedrock axioms, definitions, and hard constraints.',
    prompts: [
      'Define the central term without using buzzwords or circular synonyms. What is it physically or logically?',
      'Which constraints here are laws of nature (immutable), and which are merely inherited conventions?',
      'Rebuild the answer from the ground up using only two axioms you are 95% confident cannot fail.',
      'What distinction are two different thinkers conflating under the same label?',
    ],
  },
  {
    id: 'synthesis',
    title: 'Master of Coin',
    lens: 'Synthesis & Action',
    color: '#6e9a82',
    summary: 'Balances trade-offs, finds the decisive 20% wager, and distills deliberation into a concrete Decree.',
    prompts: [
      'What trade-off are you refusing to price? What must be sacrificed to make the core thesis sharp?',
      'Compress the entire tension into a single falsifiable, memorable maxim of fewer than 25 words.',
      'Design the smallest reversible experiment or draft that generates real signal within 48 hours.',
      'Which existing notes in the archive deserve to be merged, retired, or linked into this new Decree?',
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
