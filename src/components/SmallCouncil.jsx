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
import { COUNCIL_SEATS, formatRelativeTime } from '../db/schema';
import {
  buildCouncilPrompts,
  compileLocalSynthesis,
  invokeCouncilAI,
  loadAIConfig,
} from '../engine/councilEngine';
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

function DebateSpeechTimer() {
  const [preset, setPreset] = useState(TIMER_PRESETS[0]);
  const [remaining, setRemaining] = useState(TIMER_PRESETS[0].seconds);
  const [running, setRunning] = useState(false);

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
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap',
        padding: '9px 12px',
        borderRadius: 'var(--radius-sm)',
        background: isOver
          ? 'rgba(196,69,61,0.18)'
          : isProtected
            ? 'rgba(200,155,90,0.12)'
            : 'rgba(12,9,8,0.52)',
        border: `1px solid ${isOver ? 'var(--border-crimson)' : isProtected ? 'var(--border-strong)' : 'var(--border-hairline)'}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Timer size={15} style={{ color: isOver ? '#df8078' : 'var(--bronze-light)' }} />
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 18,
            fontWeight: 600,
            color: isOver ? '#df8078' : isProtected ? 'var(--bronze-light)' : 'var(--text-primary)',
            minWidth: 58,
          }}
        >
          {mins}:{String(secs).padStart(2, '0')}
        </span>
        {isOver ? (
          <span className="rk-chip" style={{ fontSize: 10, color: '#df8078', borderColor: 'var(--border-crimson)' }}>TIME</span>
        ) : isProtected ? (
          <span className="rk-chip" style={{ fontSize: 10, color: 'var(--bronze-light)' }}>Protected Time</span>
        ) : running ? (
          <span className="rk-chip" style={{ fontSize: 10, color: 'var(--sage)' }}>Open for POIs</span>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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
  );
}

const MOOT_PANELS = [
  {
    key: 'framing',
    title: 'Framing, Definitions & Burden',
    subtitle: 'Set the rules of the clash before either bench speaks',
    accent: '#c89b5a',
    placeholder: 'Define key terms, status quo problem, burden of proof, and the judging metric…',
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
    subtitle: 'Steelman attacks, distinguishing cases, turns & POI traps',
    accent: '#c95c48',
    placeholder: 'Steelman the strongest opposition attack, distinguish unfavorable precedent, and record direct turns…',
  },
  {
    key: 'weighing',
    title: 'Weighing & Judge Ballot',
    subtitle: 'Magnitude · Probability · Reversibility · Exclusivity',
    accent: '#7b97ab',
    placeholder: 'Compare clash impacts directly: why does your strongest delta win even if the opposing case holds?',
  },
];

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

  const activeSession = useMemo(
    () => council.find((c) => c.id === activeCouncilId) || council[0] || null,
    [council, activeCouncilId]
  );

  const mode = activeSession?.mode === 'moot' ? 'moot' : 'council';

  const focusNotes = useMemo(
    () => (activeSession?.focusNoteIds || []).map((id) => vaultIndex.noteMap.get(id)).filter(Boolean),
    [activeSession, vaultIndex]
  );

  const seatPrompts = useMemo(() => {
    if (!activeSession) return {};
    return buildCouncilPrompts(activeSession, notes, vaultIndex, domains);
  }, [activeSession, notes, vaultIndex, domains]);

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
    createCouncilSession({
      title: `Collision: ${a.title.slice(0, 22)} × ${b.title.slice(0, 22)}`,
      question: `What novel insight, argument, or legal synthesis emerges by fusing "${a.title}" with "${b.title}"?`,
      focusNoteIds: [a.id, b.id],
    });
    showToast('Summoned cross-domain collision');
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
      showToast('No matching Scrolls found in your vault yet.');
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
    showToast(`Pulled ${uniqueNoteIds.length} relevant Scroll${uniqueNoteIds.length === 1 ? '' : 's'} into Moot brief`);
  };

  const handleAskAI = async (seat) => {
    if (!activeSession) return;
    const cfg = loadAIConfig();
    if (!cfg?.apiKey && cfg?.provider !== 'ollama') {
      showToast('Add your own API key in Settings → AI Bridge to invoke live models.');
      setSettingsOpen(true);
      return;
    }
    setAiBusySeat(seat.id);
    try {
      const promptText = seatPrompts[seat.id]?.prompt || seat.prompts[0];
      const answer = await invokeCouncilAI({
        config: cfg,
        seat,
        session: activeSession,
        focusNotes,
        promptText,
      });
      const existing = activeSession.entries?.[seat.id] || '';
      updateEntry(seat.id, existing ? `${existing}\n\n${answer}` : answer);
      showToast(`${seat.title} responded`);
    } catch (err) {
      showToast(err.message || 'AI request failed');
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
      showToast('Compiled Moot & Debate summary');
      return;
    }
    const draft = compileLocalSynthesis(activeSession, focusNotes);
    updateSession({ synthesis: draft });
    showToast('Compiled offline Council synthesis');
  };

  const handleSealAsDecree = async () => {
    if (!activeSession) return;
    const lines = [
      `# ${activeSession.title}`,
      '',
      `> **${mode === 'moot' ? 'Motion / Issue' : 'Council Question'}:** ${activeSession.question || activeSession.title}`,
      '',
    ];
    if (focusNotes.length) {
      lines.push(`**Authorities & Source Scrolls:** ${focusNotes.map((n) => `[[${n.title}]]`).join(' · ')}`, '');
    }
    if (activeSession.synthesis?.trim()) {
      lines.push('## Sovereign Synthesis', activeSession.synthesis.trim(), '');
    }
    if (mode === 'moot') {
      lines.push('## Debate / Moot Brief');
      for (const mp of MOOT_PANELS) {
        const val = (activeSession.moot?.[mp.key] || '').trim();
        if (!val) continue;
        lines.push(`### ${mp.title}`, val, '');
      }
    } else {
      lines.push('## Council Deliberations');
      for (const s of COUNCIL_SEATS) {
        const val = (activeSession.entries?.[s.id] || '').trim();
        if (!val) continue;
        lines.push(`### ${s.title} *(${s.lens})*`, val, '');
      }
    }

    const newNote = await createNote(
      {
        title: activeSession.title.replace(/^Collision:\s*/i, '').replace(/^Council:\s*/i, '').slice(0, 64) || 'Royal Decree',
        domainId: focusNotes[0]?.domainId || domains[0]?.id,
        maturity: 'decree',
        tags: mode === 'moot' ? ['decree', 'debate'] : ['decree', 'council'],
        source: `Small Council ${mode === 'moot' ? 'Moot Brief' : 'Session'} (${new Date().toLocaleDateString()})`,
        content: lines.join('\n'),
      },
      false
    );

    for (const fn of focusNotes) {
      await upsertEdge({
        sourceId: newNote.id,
        targetId: fn.id,
        type: 'derives_from',
        rationale: `Forged during ${mode === 'moot' ? 'Moot / Debate prep' : 'Small Council deliberation'}: ${activeSession.title}`,
      });
    }

    saveCouncilSession({ ...activeSession, sealedNoteId: newNote.id });
    showToast(`Sealed as Decree «${newNote.title}»`);
    openNote(newNote.id);
  };

  const completedCount = mode === 'moot'
    ? MOOT_PANELS.filter((p) => (activeSession?.moot?.[p.key] || '').trim()).length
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
            onClick={() => createCouncilSession({ title: 'New Session' })}
          >
            <Plus size={14} /> New Session
          </button>
          <button
            type="button"
            className="rk-btn rk-btn-bronze"
            style={{ width: '100%' }}
            onClick={handleCollideRandom}
          >
            <Dices size={14} /> Cross-Collision
          </button>
        </div>

        <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="rk-nav-section-label" style={{ padding: '4px 6px' }}>
            <span>Sessions ({council.length})</span>
          </div>
          {council.map((c) => {
            const isMoot = c.mode === 'moot';
            const filled = isMoot
              ? MOOT_PANELS.filter((p) => (c.moot?.[p.key] || '').trim()).length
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
                      6-Lens Council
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
                    <button
                      type="button"
                      id="btn-pull-authorities"
                      className="rk-btn rk-btn-bronze"
                      title="Auto-pull relevant Scrolls and contradictions matching your motion"
                      onClick={handlePullAuthorities}
                    >
                      <Wand2 size={13} /> Pull Authorities
                    </button>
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
                    ? 'Enter the motion or legal issue (e.g., “This House regrets the doctrine of…” or “Does Article 2 apply to…”)…'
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
                <DebateSpeechTimer />
                <section className="rk-seats-grid">
                  {MOOT_PANELS.map((panel) => (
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
                    {mode === 'moot' ? 'Final Verdict & Speech Summary' : 'Sovereign Synthesis'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {mode === 'moot'
                      ? 'Seal your finished brief as a linked Decree in your archive.'
                      : 'Distill the clash of six seats into a single enduring Decree linked directly to your archive.'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="rk-btn" onClick={handleDistillLocal}>
                    <Wand2 size={13.5} /> Compile Draft
                  </button>
                  <button type="button" id="btn-seal-decree" className="rk-btn rk-btn-primary" onClick={handleSealAsDecree}>
                    <WaxSealIcon size={15} /> Seal as Decree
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
                  <span>Sealed into your Codex:</span>
                  <button type="button" className="rk-wikilink" onClick={() => openNote(activeSession.sealedNoteId)}>
                    Open Decree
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
