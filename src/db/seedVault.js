import { DEFAULT_DOMAINS } from './schema';

/**
 * Rich, deeply thoughtful seed archive demonstrating the full capacity of The Red Keep:
 *  - 20 tightly interconnected notes across all 6 Chambers
 *  - Intentional typed edges (supports, contradicts, inspires, derives_from, analogizes, questions)
 *  - Multi-hop bridges connecting creative, analytical, strategic, and historical domains
 *  - 1 deliberate broken [[link]] so Diagnostics highlights live forge-on-click
 *  - 1 pre-built War Table argument map
 *  - 1 sample Small Council dialectical session
 */
export function buildSeedVault() {
  const now = Date.now();
  const day = 86400000;

  const notes = [
    {
      id: 'n_iron_law_leverage',
      title: 'Asymmetric Leverage Points',
      domainId: 'strategy',
      maturity: 'decree',
      tags: ['systems', 'strategy', 'leverage'],
      aliases: ['Leverage Points', 'High-Leverage Hinges'],
      source: 'Donella Meadows — Thinking in Systems (extended)',
      pinned: true,
      createdAt: now - 42 * day,
      updatedAt: now - 2 * day,
      content: `# Asymmetric Leverage Points

A small shift in the *rules* or *information flows* of a system routinely outperforms ten times the brute force applied to its surface parameters.

## The Hierarchy of Hinges
1. **Parameters** — tuning numbers, budgets, or deadlines rarely bends the long-run trajectory.
2. **Feedback Delays** — shortening the gap between action and consequence often heals dysfunction automatically.
3. **Information Flows** — simply making an invisible cost visible to the actor who creates it reorganizes behavior overnight.
4. **System Rules & Incentives** — reshape what earns status and survival.
5. **Mental Models** — changing the governing story makes old rules unthinkable.

> "Power resides where men believe it resides — and inside systems, where the feedback loops converge."

This decree anchors [[Chesterton's Fence & Institutional Memory]] (before tearing down a rule, diagnose the hidden loop it absorbs) and informs [[Compound Synthesis Over Raw Capture]]. Note the productive tension with [[Bias Toward Irreversible Action]], which argues speed sometimes beats perfect systemic diagnosis.

- Question: Which recurring bottleneck in my current work is actually an **information flow delay** disguised as a willpower problem?`,
    },
    {
      id: 'n_chesterton_fence',
      title: "Chesterton's Fence & Institutional Memory",
      domainId: 'history',
      maturity: 'tome',
      tags: ['history', 'systems', 'heuristics'],
      aliases: ["Chesterton's Fence"],
      source: 'G.K. Chesterton — The Thing (1929)',
      pinned: false,
      createdAt: now - 38 * day,
      updatedAt: now - 6 * day,
      content: `# Chesterton's Fence & Institutional Memory

Never remove a constraint until you can accurately articulate the failure mode it was erected to prevent.

## Why Institutions Look Irrational
Most legacy customs are **scar tissue** from forgotten crises. Viewed out of context, a gate across an empty road looks bureaucratic. Viewed across fifty winters, it marks where the floodwater once swept away the bridge.

- Pairs tightly with [[Second-Order Effects]] — removing the fence transfers hidden risk onto unsuspecting actors.
- Connects directly to [[Map vs Territory Compression]] because written rules rarely preserve the original story that justified them.
- In tension with [[Creative Destruction Through Constraints]] — sometimes preserving every old fence starves a living craft of oxygen.`,
    },
    {
      id: 'n_second_order',
      title: 'Second-Order Effects',
      domainId: 'strategy',
      maturity: 'tome',
      tags: ['strategy', 'systems', 'decision-making'],
      aliases: ['Consequence Chains'],
      source: 'Howard Marks — The Most Important Thing',
      pinned: false,
      createdAt: now - 35 * day,
      updatedAt: now - 5 * day,
      content: `# Second-Order Effects

First-order thinking asks *"What happens next?"* Second-order thinking asks *"And then what?"*

Because complex systems contain adaptive human agents, interventions rarely land passively:
- Subsidizing one metric quietly inflates [[Goodhart's Law & Metric Decay]].
- Making a dangerous road feel safer often causes drivers to accelerate faster (risk compensation).
- Removing friction in a creative tool can produce more output while eroding [[Tacit Knowledge & Apprenticeship]].

### Practical Ritual
Before committing to any structural move, sketch a 3-horizon table:

| Horizon | Timeframe | Primary Risk |
|---|---|---|
| 1st Order | Days | Execution failure |
| 2nd Order | Months | Behavioral adaptation |
| 3rd Order | Years | Cultural or structural drift |`,
    },
    {
      id: 'n_goodhart',
      title: "Goodhart's Law & Metric Decay",
      domainId: 'analytics',
      maturity: 'tome',
      tags: ['epistemology', 'incentives', 'analytics'],
      aliases: ["Goodhart's Law", 'Campbell Law'],
      source: 'Charles Goodhart (1975) / Marilyn Strathern',
      pinned: false,
      createdAt: now - 33 * day,
      updatedAt: now - 7 * day,
      content: `# Goodhart's Law & Metric Decay

When a measure becomes a target, it ceases to be a good measure.

Every proxy indicator leaves an unmeasured seam between what you *care about* and what you *count*. Once rewards attach to the proxy, intelligent actors optimize the seam rather than the spirit.

### Counter-Measures
- Pair every quantitative target with a **counter-metric** (e.g., velocity paired with defect escape rate).
- Rotate diagnostic metrics instead of enshrining them permanently.
- Keep room for qualitative judgment rooted in [[Steelmanning & Dialectical Rigor]].

See also [[Principal-Agent Misalignment]] and [[Map vs Territory Compression]].`,
    },
    {
      id: 'n_compound_synthesis',
      title: 'Compound Synthesis Over Raw Capture',
      domainId: 'creative',
      maturity: 'decree',
      tags: ['pkm', 'synthesis', 'creativity'],
      aliases: ['Zettelkasten Principle', 'Collector Fallacy'],
      source: 'Niklas Luhmann / Personal Synthesis Doctrine',
      pinned: true,
      createdAt: now - 30 * day,
      updatedAt: now - 1 * day,
      content: `# Compound Synthesis Over Raw Capture

An archive of ten thousand highlighted quotes is merely a graveyard of borrowed thought. Knowledge only compounds when rewritten in your own voice and forged into **typed relationships** with what you already believe.

## The Four Forging Stages
1. **Whisper** — capture raw tension before it evaporates.
2. **Scroll** — distill the source's strongest argument cleanly.
3. **Tome** — isolate one atomic claim that stands on its own legs.
4. **Decree** — collide several Tomes into an original thesis capable of guiding action.

> "Never ask *where does this note belong?* Ask *what does this note challenge, strengthen, or analogize?*"

Directly mirrors [[The Adjacent Possible]] in evolutionary innovation: novel ideas emerge when existing atomic concepts gain enough unexpected edges to recombine.`,
    },
    {
      id: 'n_adjacent_possible',
      title: 'The Adjacent Possible',
      domainId: 'science',
      maturity: 'tome',
      tags: ['complexity', 'creativity', 'innovation'],
      aliases: ['Adjacent Possible'],
      source: 'Stuart Kauffman / Steven Johnson',
      pinned: false,
      createdAt: now - 28 * day,
      updatedAt: now - 9 * day,
      content: `# The Adjacent Possible

At any moment in science, art, or personal thought, only the ideas **one combinatorial step** away from existing building blocks are reachable.

Every newly forged concept opens a ring of previously invisible doors. This explains why:
- Multiple simultaneous discoveries happen across disconnected labs.
- Cross-domain archives act as **probability multipliers** — importing a mental model from biology into narrative design unlocks rooms unavailable to specialists alone.

Connects to [[Simulated Annealing for Creative Search]] and [[Negative Capability in Inquiry]].`,
    },
    {
      id: 'n_creative_constraints',
      title: 'Creative Destruction Through Constraints',
      domainId: 'creative',
      maturity: 'tome',
      tags: ['creativity', 'design', 'craft'],
      aliases: ['Enabling Constraints'],
      source: 'Stravinsky — Poetics of Music / Oulipo',
      pinned: false,
      createdAt: now - 26 * day,
      updatedAt: now - 4 * day,
      content: `# Creative Destruction Through Constraints

Infinite freedom induces paralysis; tight, well-chosen constraints trigger invention.

- A sonnet's fourteen lines force compression until every syllable carries double weight.
- Brutal timeboxes prevent tinkering from camouflaging fear of judgment.
- Stripping a software interface down to **one decisive action per screen** forces architectural honesty.

Constraints transform raw talent into style. Compare with [[Via Negativa & Subtraction]], and watch the friction against [[Chesterton's Fence & Institutional Memory]] when judging which old constraints are liberating versus dead weight.`,
    },
    {
      id: 'n_via_negativa',
      title: 'Via Negativa & Subtraction',
      domainId: 'philosophy',
      maturity: 'tome',
      tags: ['philosophy', 'subtraction', 'systems'],
      aliases: ['Via Negativa', 'Subtraction Bias'],
      source: 'Nassim Taleb / Adams et al. (Nature 2021)',
      pinned: false,
      createdAt: now - 25 * day,
      updatedAt: now - 8 * day,
      content: `# Via Negativa & Subtraction

Human cognition suffers from a measurable **additive bias**: when asked to improve a bridge, a recipe, a policy, or a paragraph, our first instinct is to *add* something rather than *remove* the fragile piece.

Yet we often know far more confidently what is **false or harmful** than what is **universally optimal**:
- In writing: delete the throat-clearing first paragraph.
- In strategy: kill the two distracting initiatives draining the flagship bet.
- In epistemology: falsification is cleaner than verification ([[Falsifiability & Bayesian Updating]]).

Also bridges directly to [[Creative Destruction Through Constraints]] and [[Silent Evidence & Survivorship Bias]].`,
    },
    {
      id: 'n_falsifiability',
      title: 'Falsifiability & Bayesian Updating',
      domainId: 'analytics',
      maturity: 'decree',
      tags: ['epistemology', 'probability', 'science'],
      aliases: ['Bayesian Updating', 'Falsifiability'],
      source: 'Karl Popper / E.T. Jaynes',
      pinned: false,
      createdAt: now - 24 * day,
      updatedAt: now - 3 * day,
      content: `# Falsifiability & Bayesian Updating

Hold beliefs as **calibrated probabilities**, never as badges of tribal honor.

If no conceivable observation would make you revise a belief, that belief is a slogan rather than a map.

## Three Questions for Every Strong Claim
1. **Prior:** Before seeing this anecdote, how often is this class of claim true? (Base rate.)
2. **Likelihood Ratio:** How strongly does this evidence distinguish my hypothesis from its rival?
3. **Crux:** What cheap test would make me flip my view by 30+ percentage points?

Feeds [[Steelmanning & Dialectical Rigor]] and exposes [[Narrative Fallacy & Post-Hoc Myths]].`,
    },
    {
      id: 'n_steelmanning',
      title: 'Steelmanning & Dialectical Rigor',
      domainId: 'analytics',
      maturity: 'tome',
      tags: ['critical-thinking', 'debate', 'epistemology'],
      aliases: ['Steelman', 'Principle of Charity'],
      source: 'Daniel Dennett — Intuition Pumps',
      pinned: false,
      createdAt: now - 22 * day,
      updatedAt: now - 6 * day,
      content: `# Steelmanning & Dialectical Rigor

You have not earned the right to disagree with an idea until you can state it so accurately and compellingly that its author replies, *"I wish I had phrased it that way."*

This is the core duty of the **Lord Commander** seat in the Small Council:
- Attacking a weak caricature teaches you nothing.
- Refining your opponent's best case either upgrades your own thesis or saves you from an expensive delusion.

Related: [[Falsifiability & Bayesian Updating]], [[Negative Capability in Inquiry]], and [[Mimetic Desire & Status Games]].`,
    },
    {
      id: 'n_map_territory',
      title: 'Map vs Territory Compression',
      domainId: 'philosophy',
      maturity: 'tome',
      tags: ['epistemology', 'mental-models', 'complexity'],
      aliases: ['Map is Not the Territory'],
      source: 'Alfred Korzybski / Jorge Luis Borges',
      pinned: false,
      createdAt: now - 21 * day,
      updatedAt: now - 10 * day,
      content: `# Map vs Territory Compression

A map that was 1:1 with the empire would be useless because it would weigh as much as the kingdom itself. Every useful model works *precisely because of what it throws away*.

Danger enters when we fall in love with the elegance of the map and forget its blind spots:
- Spreadsheets compress human morale into a row.
- Archetypes flatten messy individuals into caricatures.
- Metrics invite [[Goodhart's Law & Metric Decay]].

Always pair abstraction with periodic excursions back into raw [[Tacit Knowledge & Apprenticeship]].`,
    },
    {
      id: 'n_tacit_knowledge',
      title: 'Tacit Knowledge & Apprenticeship',
      domainId: 'history',
      maturity: 'scroll',
      tags: ['learning', 'craft', 'history'],
      aliases: ['Tacit Knowledge'],
      source: 'Michael Polanyi — The Tacit Dimension',
      pinned: false,
      createdAt: now - 19 * day,
      updatedAt: now - 11 * day,
      content: `# Tacit Knowledge & Apprenticeship

*"We know more than we can tell."*

Some skills—judging a room's tension, editing rhythm in a paragraph, reading wood grain, intuiting a fragile architecture—cannot be fully serialized into SOPs or checklists. They travel via observation, feedback loops, and scars.

A healthy second brain respects this boundary: written Tome notes sharpen the *explicit* skeleton while real practice builds the *tacit* muscle. Also read [[Map vs Territory Compression]] and [[Chesterton's Fence & Institutional Memory]].`,
    },
    {
      id: 'n_negative_capability',
      title: 'Negative Capability in Inquiry',
      domainId: 'creative',
      maturity: 'scroll',
      tags: ['creativity', 'philosophy', 'literature'],
      aliases: ['Negative Capability'],
      source: 'John Keats — Letter of 1817',
      pinned: false,
      createdAt: now - 18 * day,
      updatedAt: now - 12 * day,
      content: `# Negative Capability in Inquiry

The capacity to remain in *"uncertainties, Mysteries, doubts, without any irritable reaching after fact & reason."*

Premature closure is the silent assassin of original thought. By holding two competing interpretations open inside the vault instead of flattening them early, you let [[The Adjacent Possible]] surface a higher-order synthesis neither camp saw.

Connects to [[Steelmanning & Dialectical Rigor]] and contrasts deliberately with [[Bias Toward Irreversible Action]].`,
    },
    {
      id: 'n_irreversible_action',
      title: 'Bias Toward Irreversible Action',
      domainId: 'strategy',
      maturity: 'whisper',
      tags: ['strategy', 'execution', 'decision-making'],
      aliases: ['Speed vs Deliberation'],
      source: 'Working hypothesis',
      pinned: false,
      createdAt: now - 16 * day,
      updatedAt: now - 2 * day,
      content: `# Bias Toward Irreversible Action

Rough draft note: sometimes prolonged analysis becomes a luxurious procrastination costume. On reversible doors, moving fast reveals ground truth faster than another week in the planning room.

*Tension to resolve:* Where is the exact boundary between healthy decisiveness and reckless blindness to [[Second-Order Effects]] or [[Asymmetric Leverage Points]]? Needs a crisp heuristic pairing decision reversibility with downside ruin.`,
    },
    {
      id: 'n_narrative_fallacy',
      title: 'Narrative Fallacy & Post-Hoc Myths',
      domainId: 'history',
      maturity: 'scroll',
      tags: ['psychology', 'history', 'epistemology'],
      aliases: ['Narrative Fallacy'],
      source: 'Daniel Kahneman / Nassim Taleb',
      pinned: false,
      createdAt: now - 14 * day,
      updatedAt: now - 9 * day,
      content: `# Narrative Fallacy & Post-Hoc Myths

The mind cannot abide raw sequence; it relentlessly welds random collisions into clean stories of destiny, hubris, and genius.

After the crown changes hands, chroniclers invent inevitability where contingency reigned. Guard against this inside your creative work *and* your analysis:
- In analysis: apply [[Falsifiability & Bayesian Updating]] and search for [[Silent Evidence & Survivorship Bias]].
- In fiction: deliberately leverage narrative causality because readers hunger for earned consequence (see [[Dramatic Irony & Structural Tension]]).`,
    },
    {
      id: 'n_dramatic_irony',
      title: 'Dramatic Irony & Structural Tension',
      domainId: 'creative',
      maturity: 'scroll',
      tags: ['storytelling', 'writing', 'psychology'],
      aliases: ['Dramatic Irony'],
      source: 'Aristotle / Screenwriting Craft',
      pinned: false,
      createdAt: now - 13 * day,
      updatedAt: now - 7 * day,
      content: `# Dramatic Irony & Structural Tension

Alfred Hitchcock's classic distinction: a bomb exploding beneath a table gives ten seconds of *shock*. Showing the audience the bomb five minutes earlier while two characters calmly debate the weather yields five minutes of *suspense*.

Dramatic irony arises from an **asymmetry of information** — the exact same structural primitive that drives [[Principal-Agent Misalignment]] in economics and politics! Notice how story craft and game theory share underlying architecture.

Also consider linking this to [[Mythic Archetype Inversion]] once forged.`,
    },
    {
      id: 'n_principal_agent',
      title: 'Principal-Agent Misalignment',
      domainId: 'philosophy',
      maturity: 'tome',
      tags: ['incentives', 'power', 'systems'],
      aliases: ['Principal-Agent Problem'],
      source: 'Jensen & Meckling (1976)',
      pinned: false,
      createdAt: now - 12 * day,
      updatedAt: now - 5 * day,
      content: `# Principal-Agent Misalignment

Whenever one party makes decisions whose downside lands primarily on another party, subtle decay creeps into judgment.

Agents optimize **legibility, career safety, and short-term optics** rather than the principal's enduring outcome. Classic symptoms:
- Consultants recommending complex systems requiring consultants.
- Managers defending vanity metrics tied to [[Goodhart's Law & Metric Decay]].
- Courtiers echoing flattering myths to protect their seat near the throne.

Antidote: *skin in the game* and transparent information symmetry.`,
    },
    {
      id: 'n_simulated_annealing',
      title: 'Simulated Annealing for Creative Search',
      domainId: 'science',
      maturity: 'tome',
      tags: ['algorithms', 'creativity', 'exploration'],
      aliases: ['Explore vs Exploit', 'Simulated Annealing'],
      source: 'Kirkpatrick et al. (1983) / Optimization theory',
      pinned: false,
      createdAt: now - 11 * day,
      updatedAt: now - 3 * day,
      content: `# Simulated Annealing for Creative Search

Pure greedy climbing gets stranded on the nearest mediocre hill. Simulated annealing solves this by accepting *occasionally worse* jumps early on (high "temperature"), then gradually cooling to refine the best basin discovered.

### Applied to Thinking & Writing
- **High Temp (Brainstorm):** Welcome bizarre collisions in the Small Council, suspend taste, cross distant domains.
- **Cooling (Synthesis):** Run the Lord Commander's critique, trim ruthlessly via [[Via Negativa & Subtraction]], polish structure.
- **Crystal (Decree):** Lock crisp language only after surviving exploration.

Beautiful mirror of [[The Adjacent Possible]] and [[Compound Synthesis Over Raw Capture]].`,
    },
    {
      id: 'n_survivorship_bias',
      title: 'Silent Evidence & Survivorship Bias',
      domainId: 'analytics',
      maturity: 'scroll',
      tags: ['analytics', 'probability', 'bias'],
      aliases: ['Survivorship Bias', 'Silent Evidence'],
      source: 'Abraham Wald (WWII Aircraft Study)',
      pinned: false,
      createdAt: now - 9 * day,
      updatedAt: now - 4 * day,
      content: `# Silent Evidence & Survivorship Bias

When examining returning bombers peppered with flak, Abraham Wald advised armoring the **unmarked areas** — the engines and cockpit — because planes struck there never returned to be counted.

The cemetery always votes silently. Whenever reading biographies of triumphant founders, dynasties, or artists, ask: *how many nearly identical strategies perished invisibly on the same gamble?*

Pairs with [[Narrative Fallacy & Post-Hoc Myths]] and [[Falsifiability & Bayesian Updating]].`,
    },
    {
      id: 'n_mimetic_desire',
      title: 'Mimetic Desire & Status Games',
      domainId: 'philosophy',
      maturity: 'whisper',
      tags: ['psychology', 'philosophy', 'power'],
      aliases: ['Mimetic Desire'],
      source: 'René Girard',
      pinned: false,
      createdAt: now - 7 * day,
      updatedAt: now - 1 * day,
      content: `# Mimetic Desire & Status Games

People rarely desire objectives in isolation; they borrow desire by imitating the rivals they admire.

This accelerates zero-sum status contests over scarce symbolic thrones while leaving vast, positive-sum frontiers utterly empty. Worth cross-examining alongside [[Principal-Agent Misalignment]] and [[Simulated Annealing for Creative Search]] — stepping sideways into a cooler, less crowded search space often yields far better art and judgment.`,
    },
  ];

  // Explicit typed relationships (overlaying and enriching implicit [[wikilinks]])
  const edges = [
    { id: 'e_1', sourceId: 'n_iron_law_leverage', targetId: 'n_chesterton_fence', type: 'supports', rationale: 'Before shifting a leverage point, diagnose the hidden loop the existing fence absorbs.' },
    { id: 'e_2', sourceId: 'n_iron_law_leverage', targetId: 'n_irreversible_action', type: 'contradicts', rationale: 'Structural diagnosis values patience; bias toward action favors fast reversible probes.' },
    { id: 'e_3', sourceId: 'n_creative_constraints', targetId: 'n_chesterton_fence', type: 'questions', rationale: 'Which inherited constraints liberate craft vs quietly smother invention?' },
    { id: 'e_4', sourceId: 'n_second_order', targetId: 'n_goodhart', type: 'derives_from', rationale: 'Metric gaming is one of the most common second-order responses in human systems.' },
    { id: 'e_5', sourceId: 'n_compound_synthesis', targetId: 'n_adjacent_possible', type: 'analogizes', rationale: 'Forging atomic links multiplies reachable recombinations, mirroring evolutionary innovation.' },
    { id: 'e_6', sourceId: 'n_via_negativa', targetId: 'n_falsifiability', type: 'analogizes', rationale: 'Both gain precision by eliminating error rather than declaring final certainty.' },
    { id: 'e_7', sourceId: 'n_dramatic_irony', targetId: 'n_principal_agent', type: 'analogizes', rationale: 'Information asymmetry is the common engine behind both suspense and political decay.' },
    { id: 'e_8', sourceId: 'n_simulated_annealing', targetId: 'n_creative_constraints', type: 'inspires', rationale: 'Cooling schedules explain *when* to relax vs tighten creative constraints.' },
    { id: 'e_9', sourceId: 'n_negative_capability', targetId: 'n_irreversible_action', type: 'contradicts', rationale: 'Holding doubt open directly opposes forcing early decisive closure.' },
    { id: 'e_10', sourceId: 'n_survivorship_bias', targetId: 'n_narrative_fallacy', type: 'supports', rationale: 'Invisible failures fuel illusion of crisp causal stories among survivors.' },
    { id: 'e_11', sourceId: 'n_steelmanning', targetId: 'n_falsifiability', type: 'supports', rationale: 'Steelmanning surfaces the strongest rival hypothesis to test against evidence.' },
    { id: 'e_12', sourceId: 'n_map_territory', targetId: 'n_goodhart', type: 'derives_from', rationale: 'Proxy metrics collapse when administrators confuse the scorecard for the realm.' },
    { id: 'e_13', sourceId: 'n_mimetic_desire', targetId: 'n_simulated_annealing', type: 'inspires', rationale: 'Awareness of mimetic crowding tells you where to jump temperature to escape local maxima.' },
  ];

  // 1 rich pre-built War Table map
  const maps = [
    {
      id: 'map_architecture_of_judgment',
      title: 'Architecture of Sound Judgment',
      description: 'How systems leverage, epistemic rigor, and creative annealing interlock to prevent fragile thinking.',
      updatedAt: now - 2 * day,
      viewport: { x: 46, y: 18, zoom: 0.78 },
      frames: [
        { id: 'fr_1', label: 'I. Diagnosis & Reality', x: 60, y: 80, width: 470, height: 320, color: '#7b97ab' },
        { id: 'fr_2', label: 'II. Systems & Traps', x: 590, y: 80, width: 470, height: 320, color: '#c89b5a' },
        { id: 'fr_3', label: 'III. Creative Synthesis', x: 300, y: 450, width: 520, height: 250, color: '#c95c48' },
      ],
      nodes: [
        { id: 'wn_1', kind: 'note', noteId: 'n_falsifiability', x: 92, y: 130, width: 205, height: 112 },
        { id: 'wn_2', kind: 'note', noteId: 'n_steelmanning', x: 310, y: 185, width: 196, height: 112 },
        { id: 'wn_3', kind: 'claim', title: 'Core Tension', body: 'When do we stop gathering evidence and pull the reversible lever?', color: '#c4453d', x: 110, y: 278, width: 195, height: 92 },
        { id: 'wn_4', kind: 'note', noteId: 'n_iron_law_leverage', x: 622, y: 126, width: 205, height: 112 },
        { id: 'wn_5', kind: 'note', noteId: 'n_goodhart', x: 842, y: 196, width: 196, height: 112 },
        { id: 'wn_6', kind: 'note', noteId: 'n_second_order', x: 632, y: 266, width: 195, height: 112 },
        { id: 'wn_7', kind: 'note', noteId: 'n_simulated_annealing', x: 332, y: 500, width: 215, height: 112 },
        { id: 'wn_8', kind: 'note', noteId: 'n_compound_synthesis', x: 580, y: 508, width: 210, height: 112 },
        { id: 'wn_9', kind: 'claim', title: 'Operating Rule', body: 'Explore wide at high temp, pressure-test with steelman, cut via Via Negativa, then ship.', color: '#6e9a82', x: 430, y: 630, width: 260, height: 54 },
      ],
      links: [
        { id: 'wl_1', from: 'wn_1', to: 'wn_2', type: 'supports', label: 'fuels' },
        { id: 'wl_2', from: 'wn_2', to: 'wn_4', type: 'inspires', label: 'sharpens' },
        { id: 'wl_3', from: 'wn_4', to: 'wn_6', type: 'derives_from', label: 'must trace' },
        { id: 'wl_4', from: 'wn_6', to: 'wn_5', type: 'contradicts', label: 'warns of' },
        { id: 'wl_5', from: 'wn_1', to: 'wn_7', type: 'analogizes', label: 'cools' },
        { id: 'wl_6', from: 'wn_7', to: 'wn_8', type: 'supports', label: 'feeds' },
      ],
    },
  ];

  // 1 sample Small Council dialectical session
  const council = [
    {
      id: 'cs_deliberation_vs_speed',
      title: 'When Should Deliberation Yield to Speed?',
      question: 'How do I know when to keep incubating an idea versus committing decisively before momentum dies?',
      focusNoteIds: ['n_irreversible_action', 'n_negative_capability', 'n_iron_law_leverage'],
      createdAt: now - 3 * day,
      updatedAt: now - 2 * day,
      synthesis: 'Calibrate deliberation time strictly to **reversibility × blast radius**: move immediately on cheap two-way doors to buy real-world evidence; invoke full Small Council rigor only on one-way architectural bets.',
      sealedNoteId: null,
      entries: {
        creative: 'Think of deliberation as *forging iron* vs *sketching charcoal*. A smith never heats the blade only to stare at it forever — yet striking cold steel shatters it. The secret is noticing the exact temperature of the problem.',
        systems: 'Waiting also has a hidden compounding cost: opportunity drift and stale feedback loops. An early probe shortens the delay loop inside [[Asymmetric Leverage Points]].',
        analytical: 'Classify decisions on a 2×2: Reversible vs Irreversible, Low vs High Variance. Most daily angst treats a reversible 1-hour test like a coronation oath.',
        critical: 'Counter-warning: "two-way doors" are frequently less reversible than they appear once public reputation, team trust, or user habits harden around the first draft.',
        first_principles: 'What is the true goal of deliberation? Not certainty — certainty is unavailable. The goal is **maximizing information gained per unit of irreversible risk spent**.',
        synthesis: 'Ship a tiny, honest probe within 48 hours whenever the downside is bounded. Keep the thesis open in [[Negative Capability in Inquiry]] while letting real feedback cool the annealing schedule.',
      },
    },
  ];

  return {
    domains: DEFAULT_DOMAINS,
    notes,
    edges,
    maps,
    council,
    revisions: [],
  };
}
