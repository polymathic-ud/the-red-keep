/**
 * Curated Second-Brain Scroll templates for The Red Keep.
 */

export const SCROLL_TEMPLATES = [
  {
    id: 'irac_brief',
    name: 'IRAC Case Brief',
    subtitle: 'Facts, Issue, Rule, Application, Holding & Ratio vs Obiter',
    domainId: 'history',
    maturity: 'scroll',
    tags: ['case-brief', 'law'],
    content: (title) => `# ${title}

> **Citation:** *[Party v. Party], [Year] [Reporter] [Page]*
> **Court / Bench:** 
> **Procedural Posture:** 

## Material Facts
- 

## Issue(s) Presented
1. 

## Rule / Governing Law
- Statute / Treaty / Precedent: 
- Legal Test / Elements: 

## Application & Court's Reasoning
- Majority analysis: 
- Dissent / Concurrence: 

## Holding & Conclusion
- **Ratio Decidendi (binding):** 
- **Obiter Dicta (persuasive):** 

## Related Authorities
- Follows / Affirms: 
- Distinguishes / Overrules: 
`,
  },
  {
    id: 'statute_provision',
    name: 'Statute / Treaty Provision',
    subtitle: 'Text, elements, exceptions, travaux & interpretive tensions',
    domainId: 'history',
    maturity: 'scroll',
    tags: ['statute', 'law'],
    content: (title) => `# ${title}

> **Instrument & Article:** 
> **In Force / Jurisdiction:** 

## Operative Text
> 

## Legal Elements & Triggers
| Element | Threshold / Standard | Burden of Proof |
|---|---|---|
| 1. | | |
| 2. | | |

## Exceptions, Carve-Outs & Defences
- 

## Interpretive Context & Travaux Préparatoires
- Plain meaning vs purposive reading: 

## Key Judicial Interpretations
- [[ ]]
`,
  },
  {
    id: 'debate_case',
    name: 'Debate / Moot Case Brief',
    subtitle: 'Motion, framing, Prop/Opp constructives, weighing & POI traps',
    domainId: 'strategy',
    maturity: 'scroll',
    tags: ['debate', 'case'],
    content: (title) => `# ${title}

> **Motion:** *This House believes that…*
> **Side:** Proposition (Gov) / Opposition

## Framing, Definitions & Burden
- **Status Quo / Problem:** 
- **Metric / Judging Standard:** 

## Constructive Arguments
### 1. First Contention
- **Claim:** 
- **Warrant / Mechanism:** 
- **Impact & Link to Authority:** 

### 2. Second Contention
- **Claim:** 
- **Warrant / Mechanism:** 
- **Impact & Link to Authority:** 

## Pre-Empting Rebuttal & POI Traps
| Opponent Attack | Direct Turn / Mitigation |
|---|---|
| | |

## Comparative Weighing Matrix
- **Magnitude / Scope:** 
- **Probability / Plausibility:** 
- **Reversibility / Timeframe:** 
`,
  },
  {
    id: 'literature_matrix',
    name: 'Research Literature Note',
    subtitle: 'Methodology, claims, evidence quality & counter-literature',
    domainId: 'analytics',
    maturity: 'scroll',
    tags: ['research', 'source'],
    content: (title) => `# ${title}

> **Author(s) & Year:** 
> **Venue / DOI / URL:** 
> **Evidence Quality:** Primary / Meta-analysis / Theoretical / Commentary

## Research Question & Methodology
- 

## Core Claims & Empirical Findings
1. 
2. 

## Quotable Passages (with Page #)
> "..." (p. )

## Limitations & Counter-Literature
- 

## Links to My Thesis / Briefs
- [[ ]]
`,
  },
  {
    id: 'evergreen',
    name: 'Atomic Evergreen Tome',
    subtitle: 'One crisp, enduring idea in your own voice',
    domainId: 'analytics',
    maturity: 'tome',
    tags: ['evergreen'],
    content: (title) => `# ${title}

## Core Claim
*State the single atomic proposition in 1–2 falsifiable sentences.*

## Mechanism & Evidence
- Why does this hold?
- What concrete example illustrates it best?

## Boundaries & Counter-Cases
- Where does this rule break down?

## Connections
- Supports: 
- Contradicts / Questions: 
- Analogizes: 
`,
  },
  {
    id: 'book_paper',
    name: 'Book / Paper Distillation',
    subtitle: 'Capture thesis, key arguments & personal verdict',
    domainId: 'history',
    maturity: 'scroll',
    tags: ['source', 'reading'],
    content: (title) => `# ${title}

> **Author / Year:** 
> **Core Question:** 

## The Thesis in Three Sentences
1. 
2. 
3. 

## Strongest Arguments & Quotes
- 

## Where I Disagree / Missing Variables
- 

## Atomic Ideas to Forge
- [[ ]]
`,
  },
  {
    id: 'premortem',
    name: 'Decision Pre-Mortem',
    subtitle: 'Stress-test a bet before committing resources',
    domainId: 'strategy',
    maturity: 'scroll',
    tags: ['decision', 'strategy'],
    content: (title) => `# ${title}

| Dimension | Assessment |
|---|---|
| Reversibility | Two-way door / One-way door |
| Downside Ruin | Low / Medium / Severe |
| Decision Horizon | |

## Premise & Desired Outcome

## Pre-Mortem (It failed 12 months later — why?)
1. 
2. 
3. 

## Second-Order Effects
- 

## Smallest Reversible Probe (48h)
- [ ] 
`,
  },
  {
    id: 'first_principles',
    name: 'First-Principles Breakdown',
    subtitle: 'Strip jargon down to immutable constraints',
    domainId: 'science',
    maturity: 'scroll',
    tags: ['first-principles', 'analysis'],
    content: (title) => `# ${title}

## Problem Statement (Plain Language)

## Inherited Assumptions vs Hard Laws
| Belief / Convention | Immutable Law? | Evidence |
|---|---|---|
| | Yes / No | |

## Rebuilt Solution From Bedrock
1. 
2. 

## Single Crucial Test
- What observation would flip my view by 30+?
`,
  },
  {
    id: 'worldbuilding',
    name: 'Creative / Worldbuilding Codex',
    subtitle: 'Characters, myths, factions, themes, or story arcs',
    domainId: 'creative',
    maturity: 'scroll',
    tags: ['creative', 'craft'],
    content: (title) => `# ${title}

## Essence & Sensory Anchor
*One vivid detail that makes this immediately felt.*

## Underlying Tension / Contradiction
- What do they want vs what do they fear?

## Structural Role & Dramatic Irony
- Who knows what? Where is the information asymmetry?

## Thematic Echoes
- 
`,
  },
  {
    id: 'meeting',
    name: 'Conversation / Synthesis Log',
    subtitle: 'Distill insights, commitments, and open questions',
    domainId: 'philosophy',
    maturity: 'whisper',
    tags: ['log', 'synthesis'],
    content: (title) => `# ${title}

**Date:** ${new Date().toISOString().slice(0, 10)}
**Participants / Context:** 

## Key Signals
- 

## Shifts in Thinking
- Before: 
- After: 

## Action Items
- [ ] 
`,
  },
];
