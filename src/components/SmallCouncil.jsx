import React, { useMemo, useState } from 'react';
import {
  Dices,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scale,
  ScrollText,
  Sparkles,
  Timer,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../db/schema';
import {
  buildCouncilPrompts,
  compileLocalSynthesis,
  invokeCouncilAI,
  loadAIConfig,
} from '../engine/councilEngine';
import { isAIConfigured } from '../engine/llmRouter';
import { retrievePassages } from '../engine/oracleEngine';
import { useVault } from '../state/VaultContext';
import { WaxSealIcon } from './Icons';

function playTimerChime(doubleBeep = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const beep = (start) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(doubleBeep ? 660 : 520, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    };
    beep(ctx.currentTime);
    if (doubleBeep) beep(ctx.currentTime + 0.22);
  } catch {
    // ignore audio restrictions
  }
}

const TIMER_PRESETS = [
  { label: '7m BP/AP', seconds: 420, protectedSec: 60 },
  { label: '5m Reply', seconds: 300, protectedSec: 60 },
  { label: '10m Moot', seconds: 600, protectedSec: 60 },
  { label: '1m POI', seconds: 60, protectedSec: 0 },
];

const SPEAKER_ROLES = [
  { label: 'PM / LO', presetIdx: 0 },
  { label: 'DPM / DLO', presetIdx: 0 },
  { label: 'Member', presetIdx: 0 },
  { label: 'Whip', presetIdx: 0 },
  { label: 'Reply', presetIdx: 1 },
  { label: 'Appellant', presetIdx: 2 },
  { label: 'Respondent', presetIdx: 2 },
  { label: 'Sur-Rebuttal', presetIdx: 1 },
];

function DebateSpeechTimer({ mootFormat = 'debate' }) {
  const defaultIdx = mootFormat === 'mootcourt' ? 2 : 0;
  const [preset, setPreset] = useState(TIMER_PRESETS[defaultIdx]);
  const [remaining, setRemaining] = useState(TIMER_PRESETS[defaultIdx].seconds);
  const [running, setRunning] = useState(false);
  const [activeRole, setActiveRole] = useState(mootFormat === 'mootcourt' ? 'Appellant' : 'PM / LO');
  const [poiCount, setPoiCount] = useState(0);

  React.useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setRemaining((prev) => {
        const next = prev - 1;
        const elapsed = preset.seconds - next;
        if (preset.protectedSec > 0 && elapsed === preset.protectedSec) playTimerChime(false);
        if (preset.protectedSec > 0 && next === preset.protectedSec) playTimerChime(false);
        if (next <= 0) {
          playTimerChime(true);
          setRunning(false);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, preset]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const elapsed = preset.seconds - remaining;
  const isProtected =
    preset.protectedSec > 0 &&
    remaining > 0 &&
    (elapsed < preset.protectedSec || remaining <= preset.protectedSec);
  const isOver = remaining === 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 12px',
        borderRadius: 'var(--radius-sm)',
        background: isOver
          ? 'rgba(196,69,61,0.18)'
          : isProtected
            ? 'rgba(200,155,90,0.12)'
            : 'rgba(12,9,8,0.52)',
        border: `1px solid ${isOver ? 'var(--border-crimson)' : isProtected ? 'var(--border-strong)' : 'var(--border-hairline)'}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Timer size={15} style={{ color: isOver ? '#df8078' : 'var(--bronze-light)' }} />
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 19,
              fontWeight: 600,
              color: isOver ? '#df8078' : isProtected ? 'var(--bronze-light)' : 'var(--text-primary)',
              minWidth: 58,
            }}
          >
            {mins}:{String(secs).padStart(2, '0')}
          </span>
          <span className="rk-chip" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{activeRole}</span>
          {isOver ? (
            <span className="rk-chip" style={{ fontSize: 10, color: '#df8078', borderColor: 'var(--border-crimson)' }}>TIME</span>
          ) : isProtected ? (
            <span className="rk-chip" style={{ fontSize: 10, color: 'var(--bronze-light)' }}>Protected Time</span>
          ) : running ? (
            <span className="rk-chip" style={{ fontSize: 10, color: 'var(--sage)' }}>Open for POIs</span>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {/* Live POI / Bench Question Counter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.28)', border: '1px solid var(--border-hairline)' }}>
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {mootFormat === 'mootcourt' ? 'Bench Qs:' : 'POIs:'} <strong style={{ color: 'var(--bronze-light)' }}>{poiCount}</strong>
            </span>
            <button
              type="button"
              id="btn-poi-inc"
              className="rk-btn"
              style={{ padding: '1px 6px', fontSize: 10.5, minHeight: 'auto' }}
              onClick={() => setPoiCount((c) => c + 1)}
            >
              +1
            </button>
            {poiCount > 0 && (
              <button
                type="button"
                className="rk-btn rk-btn-ghost"
                style={{ padding: '1px 4px', fontSize: 10, minHeight: 'auto' }}
                onClick={() => setPoiCount(0)}
              >
                ×
              </button>
            )}
          </div>

          <div className="rk-seg">
            {TIMER_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={preset.label === p.label ? 'active' : ''}
                style={{ fontSize: 10.5, padding: '3px 7px' }}
                onClick={() => { setRunning(false); setPreset(p); setRemaining(p.seconds); }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`rk-btn ${running ? 'rk-btn-bronze' : 'rk-btn-primary'}`}
            style={{ padding: '4px 10px', fontSize: 11.5 }}
            onClick={() => {
              if (remaining === 0) setRemaining(preset.seconds);
              setRunning((v) => !v);
            }}
          >
            {running ? <Pause size={12} /> : <Play size={12} />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            className="rk-btn"
            style={{ padding: '4px 8px', fontSize: 11 }}
            onClick={() => { setRunning(false); setRemaining(preset.seconds); }}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Quick Speaker Role Selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 9.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)', marginRight: 2 }}>
          Speaker Role:
        </span>
        {SPEAKER_ROLES.map((r) => (
          <button
            key={r.label}
            type="button"
            className="rk-chip"
            style={{
              fontSize: 10.5,
              padding: '2px 7px',
              cursor: 'pointer',
              borderColor: activeRole === r.label ? 'var(--bronze)' : 'var(--border-hairline)',
              color: activeRole === r.label ? 'var(--bronze-light)' : 'var(--text-muted)',
              background: activeRole === r.label ? 'rgba(200,155,90,0.12)' : 'transparent',
            }}
            onClick={() => {
              const target = TIMER_PRESETS[r.presetIdx];
              setRunning(false);
              setActiveRole(r.label);
              setPreset(target);
              setRemaining(target.seconds);
            }}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const DEBATE_PANELS = [
  {
    key: 'framing',
    title: 'Framing, Definitions & Burden',
    subtitle: 'Set the rules of the clash before either bench speaks',
    accent: '#c89b5a',
    placeholder: 'Define key terms, status quo problem, burden of proof, fiat/model, and the judging metric…',
  },
  {
    key: 'proposition',
    title: 'Proposition / Government Case',
    subtitle: 'Affirmative constructives, warrants & primary authorities',
    accent: '#6e9a82',
    placeholder: 'State affirmative contentions, causal mechanisms, case/treaty authority [[links]], and impacts…',
  },
  {
    key: 'opposition',
    title: 'Opposition / Rebuttal & Counter-Case',
    subtitle: 'Steelman attacks, counterplans, turns & POI traps',
    accent: '#c95c48',
    placeholder: 'Steelman the strongest opposition attack, record direct turns, mitigation, and POI traps…',
  },
  {
    key: 'weighing',
    title: 'Weighing & Judge Ballot',
    subtitle: 'Magnitude · Probability · Reversibility · Exclusivity',
    accent: '#7b97ab',
    placeholder: 'Compare clash impacts directly: why does your strongest delta win even if the opposing case holds?',
  },
];

const MOOT_COURT_PANELS = [
  {
    key: 'framing',
    title: 'Issue, Jurisdiction & Standard',
    subtitle: 'Procedural posture, burden of persuasion & standard of review',
    accent: '#c89b5a',
    placeholder: 'State the precise legal issue, jurisdiction/standing, burden of proof, and standard of review (e.g., de novo, proportionality)…',
  },
  {
    key: 'proposition',
    title: 'Petitioner / Appellant Submissions',
    subtitle: 'Binding precedent, treaty/statute text & IRAC application',
    accent: '#6e9a82',
    placeholder: 'Cite binding [[Cases]], Articles/§§, ratio decidendi, and apply rules strictly to the moot facts…',
  },
  {
    key: 'opposition',
    title: 'Respondent / Distinguishing Precedent',
    subtitle: 'Distinguish adverse authority, exceptions & alternative holdings',
    accent: '#c95c48',
    placeholder: 'Distinguish adverse cases on material facts, invoke statutory exceptions, and flag counter-authority…',
  },
  {
    key: 'weighing',
    title: 'Relief Sought & Hot Bench Qs',
    subtitle: 'Exact prayer for relief & anticipated judicial questions',
    accent: '#7b97ab',
    placeholder: 'Draft the exact prayer for relief and prepare crisp 15-second direct answers to anticipated bench questions…',
  },
];

const ABSOLUTE_FALLACY_RE = /\b(always|never|obviously|everyone knows|clearly false|undeniably|literally impossible|no one can deny|proof beyond doubt)\b/gi;

function runBriefAudit(session, focusNotes, vaultIndex, panels) {
  const m = session.moot || {};
  const warnings = [];
  const strengths = [];
  const poiQuestions = [];

  for (const p of panels) {
    const text = (m[p.key] || '').trim();
    if (!text) {
      warnings.push(`Missing panel: **${p.title}** is empty.`);
    }
  }

  const allText = panels.map((p) => m[p.key] || '').join('\n');
  const wikiMatches = allText.match(/\[\[[^\]]+\]\]/g) || [];
  if (wikiMatches.length === 0) {
    warnings.push('No `[[Scroll]]` citations linked yet — click **Pull Authorities** to wire cases/treaties.');
  } else {
    strengths.push(`${wikiMatches.length} authority citation${wikiMatches.length === 1 ? '' : 's'} linked in brief.`);
  }

  const propText = (m.proposition || '').trim();
  const oppText = (m.opposition || '').trim();
  if (propText && !/\[\[[^\]]+\]\]/.test(propText)) {
    warnings.push('Affirmative / Appellant submissions contain claims without any `[[authority]]` citation.');
  }
  if (propText && !oppText) {
    warnings.push('No steelmanned Opposition / Distinguishing case recorded yet — high risk of being blindsided.');
  }

  const loadedHits = Array.from(new Set((allText.match(ABSOLUTE_FALLACY_RE) || []).map((w) => w.toLowerCase())));
  if (loadedHits.length > 0) {
    warnings.push(`Loaded absolutist phrasing detected: ${loadedHits.slice(0, 5).map((h) => `"${h}"`).join(', ')}. Judges penalize overclaiming — qualify with burden & mechanism.`);
  }

  // Extract targeted POI / Bench questions from vault tensions & attached authorities
  const focusSet = new Set((focusNotes || []).map((n) => n.id));
  const tensions = vaultIndex.edges.filter(
    (e) => (e.type === 'contradicts' || e.type === 'questions') && (focusSet.has(e.sourceId) || focusSet.has(e.targetId))
  );
  for (const e of tensions.slice(0, 3)) {
    const a = vaultIndex.noteMap.get(e.sourceId);
    const b = vaultIndex.noteMap.get(e.targetId);
    if (a && b) {
      poiQuestions.push(
        `How do you reconcile your reliance on **${a.title}** with **${b.title}**, given that it *${e.type.replace('_', ' ')}* it${e.rationale ? ` (${e.rationale.slice(0, 90)})` : ''}?`
      );
    }
  }
  if (tensions.length > 0) {
    warnings.push(`${tensions.length} contradiction/question link${tensions.length === 1 ? '' : 's'} exist across your attached authorities — prepare direct responses.`);
  } else if (focusNotes.length >= 2) {
    strengths.push('No unresolved vault contradictions among your attached authorities.');
  }

  if (poiQuestions.length < 3 && (session.question || '').trim()) {
    const q = (session.question || session.title).trim();
    poiQuestions.push(
      `If the Bench accepts your framing on "${q.slice(0, 72)}", what single **limiting principle** prevents your rule from collapsing into an absurd extreme?`,
      `Even assuming your factual premise holds, why does your side win **on comparative weighing** rather than merely proving a non-exclusive harm?`
    );
  }
  if (poiQuestions.length < 3 && focusNotes[0]) {
    poiQuestions.push(
      `Distinguish **${focusNotes[0].title}** on its material facts: why should its holding bind in this case rather than remain persuasive dictum?`
    );
  }

  return { warnings, strengths, poiQuestions: poiQuestions.slice(0, 4) };
}

/**
 * The Small Council — Dual-mode dialectical workbench:
 *  1. 6-Lens Council: Creative, systems, analytical, critical, first-principles & action seats.
 *  2. Debate / Moot Prep: Structured Proposition vs Opposition board with Framing, Weighing,
 *     built-in BP/AP/Moot speech timer, and 1-click "Pull Vault Authorities".
 */
export function SmallCouncil() {
  const {
    notes,
    domains,
    council,
    councilSeats: COUNCIL_SEATS,
    vaultIndex,
    activeCouncilId,
    setActiveCouncilId,
    createCouncilSession,
    saveCouncilSession,
    deleteCouncilSession,
    createNote,
    upsertEdge,
    openNote,
    setSettingsOpen,
    showToast,
  } = useVault();

  const [aiBusySeat, setAiBusySeat] = useState(null);
  const [addFocusId, setAddFocusId] = useState('');
  const [showAudit, setShowAudit] = useState(false);

  const activeSession = useMemo(
    () => council.find((c) => c.id === activeCouncilId) || council[0] || null,
    [council, activeCouncilId]
  );

  const mode = activeSession?.mode === 'moot' ? 'moot' : 'council';
  const mootFormat = activeSession?.mootFormat === 'mootcourt' ? 'mootcourt' : 'debate';
  const activePanels = mootFormat === 'mootcourt' ? MOOT_COURT_PANELS : DEBATE_PANELS;

  const focusNotes = useMemo(
    () => (activeSession?.focusNoteIds || []).map((id) => vaultIndex.noteMap.get(id)).filter(Boolean),
    [activeSession, vaultIndex]
  );

  const briefAudit = useMemo(() => {
    if (!activeSession || mode !== 'moot') return null;
    return runBriefAudit(activeSession, focusNotes, vaultIndex, activePanels);
  }, [activeSession, mode, focusNotes, vaultIndex, activePanels]);

  const seatPrompts = useMemo(() => {
    if (!activeSession) return {};
    return buildCouncilPrompts(activeSession, notes, vaultIndex, domains, COUNCIL_SEATS);
  }, [activeSession, notes, vaultIndex, domains, COUNCIL_SEATS]);

  const updateSession = (patch) => {
    if (!activeSession) return;
    saveCouncilSession({ ...activeSession, ...patch });
  };

  const updateEntry = (seatId, text) => {
    if (!activeSession) return;
    saveCouncilSession({
      ...activeSession,
      entries: { ...(activeSession.entries || {}), [seatId]: text },
    });
  };

  const updateMoot = (key, text) => {
    if (!activeSession) return;
    saveCouncilSession({
      ...activeSession,
      moot: { ...(activeSession.moot || {}), [key]: text },
    });
  };

  const handleCollideRandom = () => {
    if (notes.length < 2) return;
    const pool = [...notes].sort(() => Math.random() - 0.5);
    const a = pool[0];
    const b = pool.find((n) => n.domainId !== a.domainId) || pool[1];
    const aTitle = String(a.title || 'Untitled');
    const bTitle = String(b.title || 'Untitled');
    createCouncilSession({
      title: `Collision: ${aTitle.slice(0, 22)} × ${bTitle.slice(0, 22)}`,
      question: `What novel insight, argument, or legal synthesis emerges by fusing "${aTitle}" with "${bTitle}"?`,
      focusNoteIds: [a.id, b.id],
    });
    showToast('Started cross-sector collision');
  };

  const handlePullAuthorities = () => {
    if (!activeSession) return;
    const query = (activeSession.question || activeSession.title || '').trim();
    if (!query) {
      showToast('Enter a motion or question first to pull relevant authorities.', 'warn');
      return;
    }
    const { passages, relatedEdges } = retrievePassages(query, notes, vaultIndex, { limit: 6 });
    if (!passages.length) {
      showToast('No matching notes found in your vault yet.');
      return;
    }
    const uniqueNoteIds = Array.from(new Set(passages.map((p) => p.noteId)));
    const nextFocus = Array.from(new Set([...(activeSession.focusNoteIds || []), ...uniqueNoteIds]));
    const citationLines = passages.slice(0, 4).map((p) => `- [[${p.noteTitle}]]${p.section && p.section !== 'Overview' ? ` (${p.section})` : ''}`);
    const tensionLines = relatedEdges
      .filter((e) => e.type === 'contradicts' || e.type === 'questions')
      .slice(0, 3)
      .map((e) => {
        const a = vaultIndex.noteMap.get(e.sourceId);
        const b = vaultIndex.noteMap.get(e.targetId);
        return a && b ? `- Tension: [[${a.title}]] *${e.type}* [[${b.title}]]` : '';
      })
      .filter(Boolean);

    const prevProp = (activeSession.moot?.proposition || '').trim();
    const prevOpp = (activeSession.moot?.opposition || '').trim();
    saveCouncilSession({
      ...activeSession,
      focusNoteIds: nextFocus,
      moot: {
        ...(activeSession.moot || {}),
        proposition: `${prevProp ? `${prevProp}\n\n` : ''}**Vault Authorities:**\n${citationLines.join('\n')}`,
        opposition: tensionLines.length
          ? `${prevOpp ? `${prevOpp}\n\n` : ''}**Detected Contradictions:**\n${tensionLines.join('\n')}`
          : prevOpp,
      },
    });
    showToast(`Pulled ${uniqueNoteIds.length} relevant note${uniqueNoteIds.length === 1 ? '' : 's'} into brief`);
  };

  const handleAskAI = async (seat) => {
    if (!activeSession) return;
    const cfg = loadAIConfig();
    if (!isAIConfigured(cfg)) {
      showToast('Add a free API key or choose Local Ollama in Settings → AI Bridge.');
      setSettingsOpen(true);
      return;
    }
    setAiBusySeat(seat.id);
    try {
      let usedModel = '';
      const promptText = seatPrompts[seat.id]?.prompt || seat.prompts?.[0] || 'Analyze this carefully.';
      const answer = await invokeCouncilAI({
        config: cfg,
        seat,
        session: activeSession,
        focusNotes,
        promptText,
        onProviderUsed: (cand) => { usedModel = cand.model; },
      });
      const existing = activeSession.entries?.[seat.id] || '';
      updateEntry(seat.id, existing ? `${existing}\n\n${answer}` : answer);
      showToast(`${seat.title} responded${usedModel ? ` (${usedModel})` : ''}`);
    } catch (err) {
      showToast(err?.message || 'AI request failed', 'warn');
    } finally {
      setAiBusySeat(null);
    }
  };

  const handleDistillLocal = () => {
    if (!activeSession) return;
    if (mode === 'moot') {
      const m = activeSession.moot || {};
      const draft = [
        `### Motion / Question: ${activeSession.question || activeSession.title}`,
        m.framing ? `**Burden & Framing:** ${m.framing.trim()}` : '',
        m.proposition ? `**Strongest Affirmative Point:** ${m.proposition.trim().slice(0, 260)}` : '',
        m.opposition ? `**Strongest Counter / Tension:** ${m.opposition.trim().slice(0, 260)}` : '',
        m.weighing ? `**Decision Criterion / Verdict:** ${m.weighing.trim()}` : '',
      ].filter(Boolean).join('\n\n');
      updateSession({ synthesis: draft });
      showToast('Compiled Debate / Moot summary');
      return;
    }
    const draft = compileLocalSynthesis(activeSession, focusNotes, COUNCIL_SEATS);
    updateSession({ synthesis: draft });
    showToast('Compiled offline summary');
  };

  const handleSealAsDecree = async () => {
    if (!activeSession) return;
    const lines = [
      `# ${activeSession.title}`,
      '',
      `> **${mode === 'moot' ? 'Motion / Issue' : 'Central Question'}:** ${activeSession.question || activeSession.title}`,
      '',
    ];
    if (focusNotes.length) {
      lines.push(`**Authorities & Source Notes:** ${focusNotes.map((n) => `[[${n.title}]]`).join(' · ')}`, '');
    }
    if (activeSession.synthesis?.trim()) {
      lines.push('## Final Summary', activeSession.synthesis.trim(), '');
    }
    if (mode === 'moot') {
      lines.push(mootFormat === 'mootcourt' ? '## Moot Court Memorial Outline' : '## Debate (BP/AP) Case Brief');
      for (const mp of activePanels) {
        const val = (activeSession.moot?.[mp.key] || '').trim();
        if (!val) continue;
        lines.push(`### ${mp.title}`, val, '');
      }
    } else {
      lines.push('## 6-Angle Analysis');
      for (const s of COUNCIL_SEATS) {
        const val = (activeSession.entries?.[s.id] || '').trim();
        if (!val) continue;
        lines.push(`### ${s.title} *(${s.lens})*`, val, '');
      }
    }

    const cleanTitle = String(activeSession.title || '').replace(/^Collision:\s*/i, '').replace(/^Council:\s*/i, '').slice(0, 64) || 'Final Brief';
    const newNote = await createNote(
      {
        title: cleanTitle,
        domainId: focusNotes[0]?.domainId || domains[0]?.id,
        maturity: 'decree',
        tags: mode === 'moot' ? ['final', mootFormat === 'mootcourt' ? 'moot' : 'debate'] : ['final', 'analysis'],
        source: `Debate Lab ${mode === 'moot' ? (mootFormat === 'mootcourt' ? 'Moot Brief' : 'Debate Brief') : 'Session'} (${new Date().toLocaleDateString()})`,
        content: lines.join('\n'),
      },
      false
    );

    for (const fn of focusNotes) {
      await upsertEdge({
        sourceId: newNote.id,
        targetId: fn.id,
        type: 'derives_from',
        rationale: `Created during ${mode === 'moot' ? 'Debate / Moot prep' : '6-Angle analysis'}: ${activeSession.title}`,
      });
    }

    saveCouncilSession({ ...activeSession, sealedNoteId: newNote.id });
    showToast(`Saved as Final «${newNote.title}»`);
    openNote(newNote.id);
  };

  const completedCount = mode === 'moot'
    ? activePanels.filter((p) => (activeSession?.moot?.[p.key] || '').trim()).length
    : COUNCIL_SEATS.filter((s) => (activeSession?.entries?.[s.id] || '').trim()).length;

  return (
    <div className="rk-council-layout">
      {/* Sessions Sidebar */}
      <aside className="rk-council-rail">
        <div className="rk-rail-header">
          <button
            type="button"
            className="rk-btn rk-btn-primary"
            style={{ width: '100%' }}
            onClick={() => createCouncilSession({ title: 'New Moot / Debate', mode: 'moot', mootFormat: 'debate' })}
          >
            <Scale size={14} /> New Debate / Moot
          </button>
          <div style={{ display: 'flex', gap: 6, width: '100%' }}>
            <button
              type="button"
              className="rk-btn"
              style={{ flex: 1, fontSize: 11.5 }}
              onClick={() => createCouncilSession({ title: 'New Council Session' })}
            >
              <Plus size={13} /> Council
            </button>
            <button
              type="button"
              className="rk-btn rk-btn-bronze"
              style={{ flex: 1, fontSize: 11.5 }}
              onClick={handleCollideRandom}
            >
              <Dices size={13} /> Collide
            </button>
          </div>
        </div>

        <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="rk-nav-section-label" style={{ padding: '4px 6px' }}>
            <span>Sessions ({council.length})</span>
          </div>
          {council.map((c) => {
            const isMoot = c.mode === 'moot';
            const filled = isMoot
              ? DEBATE_PANELS.filter((p) => (c.moot?.[p.key] || '').trim()).length
              : COUNCIL_SEATS.filter((s) => (c.entries?.[s.id] || '').trim()).length;
            const total = isMoot ? 4 : 6;
            return (
              <button
                key={c.id}
                type="button"
                className={`rk-note-row ${activeSession?.id === c.id ? 'active' : ''}`}
                onClick={() => setActiveCouncilId(c.id)}
              >
                <div className="rk-note-row-title">{c.title}</div>
                <div className="rk-note-row-meta">
                  <span style={{ color: isMoot ? 'var(--bronze-light)' : 'var(--text-muted)' }}>
                    {isMoot ? 'Moot' : 'Council'} · {filled}/{total}
                  </span>
                  {c.sealedNoteId && <span style={{ color: 'var(--sage)' }}>· Sealed</span>}
                  <span style={{ marginLeft: 'auto' }}>{formatRelativeTime(c.updatedAt)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Council / Moot Chamber */}
      <main className="rk-council-main">
        {!activeSession ? (
          <div className="rk-empty">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>The Council Desk Awaits</div>
            <p style={{ maxWidth: 440, fontSize: 13 }}>
              Stress-test any thesis across six cognitive lenses or switch to <strong>Debate / Moot Prep</strong> for Proposition vs. Opposition case-building wired directly to your archive.
            </p>
            <button type="button" className="rk-btn rk-btn-primary" onClick={handleCollideRandom}>
              <Dices size={14} /> Start Cross-Collision
            </button>
          </div>
        ) : (
          <div className="rk-council-inner">
            {/* Executive Session Banner */}
            <section className="rk-council-banner">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={activeSession.title}
                  onChange={(e) => updateSession({ title: e.target.value })}
                  className="rk-title-input"
                  style={{ fontSize: 21, flex: 1, minWidth: 220 }}
                  placeholder="Session title or motion…"
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
                  <div className="rk-seg" role="tablist" aria-label="Council mode">
                    <button
                      type="button"
                      className={mode === 'council' ? 'active' : ''}
                      onClick={() => updateSession({ mode: 'council' })}
                    >
                      6 Angles
                    </button>
                    <button
                      type="button"
                      id="btn-mode-moot"
                      className={mode === 'moot' ? 'active' : ''}
                      onClick={() => updateSession({ mode: 'moot' })}
                    >
                      <Scale size={12} /> Debate / Moot
                    </button>
                  </div>
                  {mode === 'council' ? (
                    <button
                      type="button"
                      className="rk-btn"
                      title="Shuffle prompt variations across all 6 seats"
                      onClick={() => updateSession({ promptSeed: (activeSession.promptSeed || 0) + 1 })}
                    >
                      <RefreshCw size={13} /> Rotate
                    </button>
                  ) : (
                    <>
                      <div className="rk-seg" role="tablist" aria-label="Round format">
                        <button
                          type="button"
                          id="btn-format-debate"
                          className={mootFormat === 'debate' ? 'active' : ''}
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          onClick={() => updateSession({ mootFormat: 'debate' })}
                        >
                          Debate (BP/AP)
                        </button>
                        <button
                          type="button"
                          id="btn-format-mootcourt"
                          className={mootFormat === 'mootcourt' ? 'active' : ''}
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          onClick={() => updateSession({ mootFormat: 'mootcourt' })}
                        >
                          Moot Court
                        </button>
                      </div>
                      <button
                        type="button"
                        id="btn-audit-brief"
                        className={`rk-btn ${showAudit ? 'rk-btn-primary' : ''}`}
                        title="Check for uncited claims, loaded phrasing, contradictions, and generate Bench/POI questions"
                        onClick={() => setShowAudit((v) => !v)}
                      >
                        <Sparkles size={13} /> Audit Brief
                      </button>
                      <button
                        type="button"
                        id="btn-pull-authorities"
                        className="rk-btn rk-btn-bronze"
                        title="Auto-pull relevant Scrolls and contradictions matching your motion"
                        onClick={handlePullAuthorities}
                      >
                        <Wand2 size={13} /> Pull Authorities
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="rk-btn-icon"
                    title="Delete session"
                    style={{ color: '#c46c64' }}
                    onClick={() => deleteCouncilSession(activeSession.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <textarea
                value={activeSession.question || ''}
                onChange={(e) => updateSession({ question: e.target.value })}
                placeholder={
                  mode === 'moot'
                    ? (mootFormat === 'mootcourt'
                      ? 'Enter the exact legal issue (e.g., “Whether Article 2(4) prohibits anticipatory self-defense under customary international law…”)…'
                      : 'Enter the motion (e.g., “This House regrets the doctrine of judicial activism…”)…')
                    : 'State the central dilemma, research thesis, or premise to stress-test…'
                }
                rows={2}
                style={{ fontSize: 14, lineHeight: 1.5, background: 'rgba(12, 9, 8, 0.58)' }}
              />

              {/* Attached Focus Scrolls & Progress */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    {mode === 'moot' ? 'Authorities:' : 'Focus Scrolls:'}
                  </span>
                  {focusNotes.map((fn) => (
                    <span key={fn.id} className="rk-chip" style={{ borderColor: 'var(--border-strong)', color: 'var(--bronze-light)' }}>
                      <button type="button" onClick={() => openNote(fn.id)}>{fn.title}</button>
                      <button
                        type="button"
                        onClick={() => updateSession({ focusNoteIds: (activeSession.focusNoteIds || []).filter((id) => id !== fn.id) })}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  <select
                    value={addFocusId}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (id && !(activeSession.focusNoteIds || []).includes(id)) {
                        updateSession({ focusNoteIds: [...(activeSession.focusNoteIds || []), id] });
                      }
                      setAddFocusId('');
                    }}
                    style={{ fontSize: 11.5, padding: '3px 7px' }}
                  >
                    <option value="">+ Attach scroll…</option>
                    {notes
                      .filter((n) => !(activeSession.focusNoteIds || []).includes(n.id))
                      .map((n) => (
                        <option key={n.id} value={n.id}>{n.title}</option>
                      ))}
                  </select>
                </div>
                <span className="rk-chip rk-chip-mono" style={{ fontSize: 10.5 }}>
                  {completedCount}/{mode === 'moot' ? 4 : 6} filled
                </span>
              </div>
            </section>

            {/* Either 6-Lens Council OR Debate / Moot Prep Board */}
            {mode === 'moot' ? (
              <>
                <DebateSpeechTimer key={mootFormat} mootFormat={mootFormat} />

                {showAudit && briefAudit && (
                  <section
                    className="rk-panel-card"
                    id="moot-audit-panel"
                    style={{
                      gap: 10,
                      borderColor: briefAudit.warnings.length ? 'var(--border-crimson)' : 'rgba(110,154,130,0.45)',
                      background: 'rgba(18,13,11,0.92)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div className="rk-section-title" style={{ margin: 0, color: 'var(--bronze-light)' }}>
                        Brief Audit &amp; {mootFormat === 'mootcourt' ? 'Hot Bench Questions' : 'POI Stress-Test Bank'}
                      </div>
                      <button type="button" className="rk-btn rk-btn-ghost" style={{ padding: '2px 7px', fontSize: 11 }} onClick={() => setShowAudit(false)}>
                        Hide
                      </button>
                    </div>
                    {briefAudit.warnings.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {briefAudit.warnings.map((w, i) => (
                          <div key={i} style={{ fontSize: 12.5, color: '#e59c95', lineHeight: 1.45 }}>
                            • {w.replace(/\*\*/g, '')}
                          </div>
                        ))}
                      </div>
                    )}
                    {briefAudit.strengths.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {briefAudit.strengths.map((s, i) => (
                          <div key={i} style={{ fontSize: 12.5, color: 'var(--sage)', lineHeight: 1.45 }}>
                            ✓ {s}
                          </div>
                        ))}
                      </div>
                    )}
                    {briefAudit.poiQuestions.length > 0 && (
                      <div style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                          {mootFormat === 'mootcourt' ? 'Anticipated Bench Questions' : 'Killer POIs to Prepare For'}
                        </div>
                        {briefAudit.poiQuestions.map((q, i) => {
                          const clean = q.replace(/\*\*/g, '').replace(/\*/g, '');
                          return (
                            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, padding: '6px 9px', borderRadius: 6, background: 'rgba(200,155,90,0.07)' }}>
                              <span style={{ fontSize: 12.5, color: 'var(--text-primary)', lineHeight: 1.45 }}>{clean}</span>
                              <button
                                type="button"
                                className="rk-btn"
                                style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
                                onClick={() => {
                                  const key = mootFormat === 'mootcourt' ? 'weighing' : 'opposition';
                                  const prev = (activeSession.moot?.[key] || '').trim();
                                  updateMoot(key, `${prev ? `${prev}\n\n` : ''}- **Q:** ${clean}\n  **A:** `);
                                  showToast(`Added question to ${mootFormat === 'mootcourt' ? 'Relief & Bench Qs' : 'Opposition / Rebuttal'}`);
                                }}
                              >
                                + Insert
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                <section className="rk-seats-grid">
                  {activePanels.map((panel) => (
                    <div
                      key={panel.key}
                      className="rk-seat-card rk-accent-card"
                      style={{ '--card-accent': panel.accent }}
                    >
                      <div>
                        <div className="rk-seat-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span className="rk-domain-dot" style={{ background: panel.accent }} />
                          {panel.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{panel.subtitle}</div>
                      </div>
                      <textarea
                        className="rk-seat-textarea"
                        style={{ minHeight: 165 }}
                        value={activeSession.moot?.[panel.key] || ''}
                        onChange={(e) => updateMoot(panel.key, e.target.value)}
                        placeholder={panel.placeholder}
                      />
                    </div>
                  ))}
                </section>
              </>
            ) : (
              <section className="rk-seats-grid">
                {COUNCIL_SEATS.map((seat) => {
                  const info = seatPrompts[seat.id] || { prompt: seat.prompts[0] };
                  const busy = aiBusySeat === seat.id;
                  return (
                    <div
                      key={seat.id}
                      className="rk-seat-card rk-accent-card"
                      style={{ '--card-accent': seat.color }}
                    >
                      <div className="rk-seat-header">
                        <div>
                          <div className="rk-seat-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <span className="rk-domain-dot" style={{ background: seat.color }} />
                            {seat.title}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{seat.lens}</div>
                        </div>
                        <button
                          type="button"
                          className="rk-btn"
                          style={{ padding: '4px 8px', fontSize: 11 }}
                          disabled={busy}
                          title="Generate seat perspective via optional BYO-LLM key"
                          onClick={() => handleAskAI(seat)}
                        >
                          {busy ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} style={{ color: 'var(--bronze)' }} />}
                          {busy ? 'Thinking' : 'Ask AI'}
                        </button>
                      </div>

                      <div className="rk-seat-prompt" style={{ borderLeftColor: seat.color }}>
                        {info.prompt}
                      </div>

                      <textarea
                        className="rk-seat-textarea"
                        value={activeSession.entries?.[seat.id] || ''}
                        onChange={(e) => updateEntry(seat.id, e.target.value)}
                        placeholder={`Record the ${seat.lens.toLowerCase()} response…`}
                      />
                    </div>
                  );
                })}
              </section>
            )}

            {/* Sovereign Synthesis & Seal as Decree */}
            <section className="rk-council-banner" style={{ borderColor: 'var(--border-strong)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--bronze-light)' }}>
                    {mode === 'moot' ? 'Final Verdict & Speech Summary' : 'Final Summary'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {mode === 'moot'
                      ? 'Save your finished brief as a linked Final note in your archive.'
                      : 'Distill all six perspectives into a single linked Final note.'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="rk-btn" onClick={handleDistillLocal}>
                    <Wand2 size={13.5} /> Compile Draft
                  </button>
                  <button type="button" id="btn-seal-decree" className="rk-btn rk-btn-primary" onClick={handleSealAsDecree}>
                    <WaxSealIcon size={15} /> Save as Final
                  </button>
                </div>
              </div>

              <textarea
                value={activeSession.synthesis || ''}
                onChange={(e) => updateSession({ synthesis: e.target.value })}
                rows={4}
                placeholder="Write the final holding, judge-ready conclusion, or core synthesis…"
                style={{ fontFamily: 'var(--font-serif)', fontSize: 17, lineHeight: 1.58, background: 'rgba(12, 9, 8, 0.55)' }}
              />

              {activeSession.sealedNoteId && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--sage)' }}>
                  <ScrollText size={13.5} />
                  <span>Saved to Notes:</span>
                  <button type="button" className="rk-wikilink" onClick={() => openNote(activeSession.sealedNoteId)}>
                    Open Final
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
