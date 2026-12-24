import React, { useMemo, useState } from 'react';
import {
  Dices,
  Loader2,
  Plus,
  RefreshCw,
  ScrollText,
  Sparkles,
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
import { useVault } from '../state/VaultContext';
import { WaxSealIcon } from './Icons';

/**
 * The Small Council — Six-seat dialectical brainstorming & synthesis workbench.
 * Pulls live contradictions, closest neighbors, and distant cross-domain notes
 * directly from your vault into each advisor's interrogation prompt.
 * Works 100% offline, plus supports optional BYO-LLM key configured in Settings.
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

  const handleCollideRandom = () => {
    if (notes.length < 2) return;
    const pool = [...notes].sort(() => Math.random() - 0.5);
    const a = pool[0];
    const b = pool.find((n) => n.domainId !== a.domainId) || pool[1];
    createCouncilSession({
      title: `Collision: ${a.title.slice(0, 22)} × ${b.title.slice(0, 22)}`,
      question: `What novel insight, framework, or creative premise emerges by fusing "${a.title}" with "${b.title}"?`,
      focusNoteIds: [a.id, b.id],
    });
    showToast('Summoned cross-domain collision');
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
    const draft = compileLocalSynthesis(activeSession, focusNotes);
    updateSession({ synthesis: draft });
    showToast('Compiled offline Council synthesis');
  };

  const handleSealAsDecree = async () => {
    if (!activeSession) return;
    const lines = [
      `# ${activeSession.title}`,
      '',
      `> **Council Question:** ${activeSession.question || activeSession.title}`,
      '',
    ];
    if (focusNotes.length) {
      lines.push(`**Source Scrolls:** ${focusNotes.map((n) => `[[${n.title}]]`).join(' · ')}`, '');
    }
    if (activeSession.synthesis?.trim()) {
      lines.push('## Sovereign Synthesis', activeSession.synthesis.trim(), '');
    }
    lines.push('## Council Deliberations');
    for (const s of COUNCIL_SEATS) {
      const val = (activeSession.entries?.[s.id] || '').trim();
      if (!val) continue;
      lines.push(`### ${s.title} *(${s.lens})*`, val, '');
    }

    const newNote = await createNote(
      {
        title: activeSession.title.replace(/^Collision:\s*/i, '').replace(/^Council:\s*/i, '').slice(0, 64) || 'Royal Decree',
        domainId: focusNotes[0]?.domainId || domains[0]?.id,
        maturity: 'decree',
        tags: ['decree', 'council'],
        source: `Small Council Session (${new Date().toLocaleDateString()})`,
        content: lines.join('\n'),
      },
      false
    );

    for (const fn of focusNotes) {
      await upsertEdge({
        sourceId: newNote.id,
        targetId: fn.id,
        type: 'derives_from',
        rationale: `Forged during Small Council deliberation: ${activeSession.title}`,
      });
    }

    saveCouncilSession({ ...activeSession, sealedNoteId: newNote.id });
    showToast(`Sealed as Decree «${newNote.title}»`);
    openNote(newNote.id);
  };

  return (
    <div className="rk-council-layout">
      {/* Sessions Sidebar */}
      <aside className="rk-council-rail">
        <div className="rk-rail-header">
          <button
            type="button"
            className="rk-btn rk-btn-primary"
            style={{ width: '100%' }}
            onClick={() => createCouncilSession({ title: 'New Council Session' })}
          >
            <Plus size={14} /> Convene Session
          </button>
          <button
            type="button"
            className="rk-btn rk-btn-bronze"
            style={{ width: '100%' }}
            onClick={handleCollideRandom}
          >
            <Dices size={14} /> Random Cross-Collision
          </button>
        </div>

        <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="rk-nav-section-label" style={{ padding: '4px 6px' }}>
            <span>Sessions ({council.length})</span>
          </div>
          {council.map((c) => {
            const filledCount = COUNCIL_SEATS.filter((s) => (c.entries?.[s.id] || '').trim()).length;
            return (
              <button
                key={c.id}
                type="button"
                className={`rk-note-row ${activeSession?.id === c.id ? 'active' : ''}`}
                onClick={() => setActiveCouncilId(c.id)}
              >
                <div className="rk-note-row-title">{c.title}</div>
                <div className="rk-note-row-meta">
                  <span>{filledCount}/6 seats</span>
                  {c.sealedNoteId && <span style={{ color: 'var(--bronze-light)' }}>· Sealed</span>}
                  <span style={{ marginLeft: 'auto' }}>{formatRelativeTime(c.updatedAt)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Council Chamber */}
      <main className="rk-council-main">
        {!activeSession ? (
          <div className="rk-empty">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>The Council Table Awaits</div>
            <p style={{ maxWidth: 420, fontSize: 13 }}>
              Convene six distinct cognitive lenses—creative, systems, analytical, skeptical, first-principles, and synthesis—wired straight into your archive.
            </p>
            <button type="button" className="rk-btn rk-btn-primary" onClick={handleCollideRandom}>
              <Dices size={14} /> Start Cross-Domain Collision
            </button>
          </div>
        ) : (
          <div className="rk-council-inner">
            {/* Session Header Banner */}
            <section className="rk-council-banner">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <input
                  type="text"
                  value={activeSession.title}
                  onChange={(e) => updateSession({ title: e.target.value })}
                  className="rk-title-input"
                  style={{ fontSize: 21 }}
                  placeholder="Session title…"
                />
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="rk-btn"
                    title="Shuffle prompt variations across all 6 seats"
                    onClick={() => updateSession({ promptSeed: (activeSession.promptSeed || 0) + 1 })}
                  >
                    <RefreshCw size={13.5} /> Rotate Prompts
                  </button>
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
                placeholder="State the central dilemma, creative premise, or analytical thesis to interrogate…"
                rows={2}
                style={{ fontSize: 14, lineHeight: 1.5, background: 'rgba(12, 9, 8, 0.55)' }}
              />

              {/* Attached Focus Scrolls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10.5, letterSpacing: '0.11em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Focus Scrolls:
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
            </section>

            {/* Six Council Seats Grid */}
            <section className="rk-seats-grid">
              {COUNCIL_SEATS.map((seat) => {
                const info = seatPrompts[seat.id] || { prompt: seat.prompts[0] };
                const busy = aiBusySeat === seat.id;
                return (
                  <div key={seat.id} className="rk-seat-card">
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

            {/* Sovereign Synthesis & Seal as Decree */}
            <section className="rk-council-banner" style={{ borderColor: 'var(--border-strong)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--bronze-light)' }}>
                    Sovereign Synthesis
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Distill the clash of six seats into a single enduring Decree linked directly to your archive.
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
                placeholder="Write the synthesized conviction, decision rule, or creative breakthrough…"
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
