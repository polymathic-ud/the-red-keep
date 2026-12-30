import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Crown,
  Link2Off,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlink,
} from 'lucide-react';
import { countWords, formatRelativeTime, stripMarkdownExcerpt } from '../db/schema';
import { getLastBackupAt } from '../db/vaultIO';
import { computeStageReadiness } from '../engine/autoClassifier';
import { useVault } from '../state/VaultContext';

const SRS_STORAGE_KEY = 'rk_recall_srs';

function loadSRS() {
  try {
    return JSON.parse(localStorage.getItem(SRS_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveSRS(map) {
  try {
    localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function extractFlashcardAnswer(note) {
  const raw = String(note.content || '');
  // Prioritize legal/debate/research key sections when present
  const match = raw.match(/##\s+(?:Ratio|Holding|Rule|Core Claim|Thesis|Decision|Constructive|Provisions?)[^\n]*\n+([\s\S]{10,420}?)(?:\n##\s|$)/i);
  if (match && match[1].trim()) {
    return stripMarkdownExcerpt(match[1], 360);
  }
  return stripMarkdownExcerpt(raw, 360) || 'No prose yet — open this Scroll to add details.';
}

function classifyCitation(note) {
  const hay = `${note.title || ''} ${note.source || ''} ${(note.tags || []).join(' ')}`.toLowerCase();
  const bodySample = String(note.content || '').slice(0, 1800).toLowerCase();
  const combined = `${hay} ${bodySample}`;
  // Check secondary legal scholarship / law journals FIRST so journal citations of cases don't misclassify as primary cases!
  const isJournal =
    /\b(law review|law journal|journal of|l\.?\s?rev\.?|l\.?\s?j\.?|ssrn|heinonline|jstor|issn|doi:|peer[- ]reviewed|symposium|case comment|book review|legal scholarship|working paper|editorial|commentary|faculty of law|school of law)\b/.test(hay) ||
    (/\b(abstract|keywords:|issn|doi:|10\.\d{4}\/|ssrn|vol\.?\s*\d+\s*[,;]?\s*(?:no\.?|issue)\s*\d+|all rights reserved|electronic copy available)\b/.test(bodySample) &&
      /\b(journal|review|article|essay|paper|comment|scholarship|professor|university)\b/.test(combined));
  if (isJournal) return 'secondary';
  if (/\b(v\.|vs\.|icj|ecthr|scotus|scc|air |all er|u\.s\.|f\.\d+d|f\.supp|wlr|case|irac|holding|ratio|appellant|respondent|prosecutor v)\b/.test(hay)) {
    return 'case';
  }
  if (/\b(art\.|article|section|sec\.|§|act\b|treaty|convention|charter|unclos|iccpr|icescr|geneva|vienna|constitution|statute|protocol|directive|code\b|resolution)\b/.test(hay)) {
    return 'statute';
  }
  return 'secondary';
}

function isLegalOrDebateNote(note) {
  const hay = `${note.title || ''} ${note.source || ''} ${(note.tags || []).join(' ')} ${note.content?.slice(0, 220) || ''}`.toLowerCase();
  return /\b(case|irac|ratio|holding|statute|treaty|convention|charter|article|unclos|iccpr|geneva|vienna|debate|moot|motion|proposition|opposition|weighing|burden|rebuttal|jurisdiction|constitution|law|legal)\b/.test(hay);
}

function detectPromptType(note) {
  const cat = classifyCitation(note);
  if (cat === 'case') return 'Case Ratio';
  if (cat === 'statute') return 'Statute / Treaty';
  const hay = `${note.title || ''} ${(note.tags || []).join(' ')}`.toLowerCase();
  if (/\b(debate|moot|motion|clash|rebuttal|weighing|argument)\b/.test(hay)) return 'Debate Claim';
  return 'Scroll Concept';
}

function buildTableOfAuthoritiesMD(list) {
  const groups = {
    case: list.filter((n) => classifyCitation(n) === 'case'),
    statute: list.filter((n) => classifyCitation(n) === 'statute'),
    secondary: list.filter((n) => classifyCitation(n) === 'secondary'),
  };
  const sections = [
    ['Cases & Judicial Decisions', groups.case],
    ['Treaties, Charters & Statutes', groups.statute],
    ['Secondary & Academic Authorities', groups.secondary],
  ];
  const lines = ['# Table of Authorities', ''];
  for (const [heading, items] of sections) {
    if (!items.length) continue;
    lines.push(`## ${heading}`);
    for (const n of items) {
      lines.push(`- **${n.title}** — *${n.source}*`);
    }
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}

export function ArchiveForge() {
  const {
    notes,
    domains,
    attachmentMeta,
    vaultIndex,
    maturityStages: MATURITY_STAGES,
    maturityMap: MATURITY_MAP,
    edgeTypeMap: EDGE_TYPE_MAP,
    openNote,
    openOrForgeByTitle,
    updateNote,
    deleteNote,
    createCouncilSession,
    openSettings,
    showToast,
  } = useVault();

  const [tab, setTab] = useState('pipeline'); // pipeline | ledger | sources | recall | diagnostics | review
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [ledgerDomain, setLedgerDomain] = useState('all');
  const [ledgerArea, setLedgerArea] = useState('all');
  const [ledgerMaturity, setLedgerMaturity] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all'); // all | case | statute | secondary
  const [srsMap, setSrsMap] = useState(() => loadSRS());
  const [recallRoom, setRecallRoom] = useState('all');
  const [recallLegalOnly, setRecallLegalOnly] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const recallQueue = useMemo(() => {
    return notes
      .filter((n) => recallRoom === 'all' || n.domainId === recallRoom)
      .filter((n) => !recallLegalOnly || isLegalOrDebateNote(n))
      .filter((n) => {
        const entry = srsMap[n.id];
        return !entry || (entry.dueAt || 0) <= nowMs;
      })
      .sort((a, b) => (srsMap[a.id]?.dueAt || 0) - (srsMap[b.id]?.dueAt || 0));
  }, [notes, recallRoom, recallLegalOnly, srsMap, nowMs]);

  const gradeRecallCard = (noteId, days, label) => {
    const t = Date.now();
    const next = {
      ...srsMap,
      [noteId]: {
        dueAt: t + days * 86400000,
        lastRatedAt: t,
        intervalDays: days,
      },
    };
    setSrsMap(next);
    saveSRS(next);
    setCardFlipped(false);
    setNowMs(t);
    showToast(`Scheduled next review in ${days}d (${label})`);
  };

  const sourcedNotes = useMemo(
    () =>
      notes
        .filter((n) => (n.source || '').trim().length > 0)
        .sort((a, b) => (a.source || '').localeCompare(b.source || '')),
    [notes]
  );

  const sourceCounts = useMemo(() => {
    const c = { case: 0, statute: 0, secondary: 0 };
    for (const n of sourcedNotes) c[classifyCitation(n)] += 1;
    return c;
  }, [sourcedNotes]);

  const filteredSources = useMemo(
    () => sourceFilter === 'all' ? sourcedNotes : sourcedNotes.filter((n) => classifyCitation(n) === sourceFilter),
    [sourcedNotes, sourceFilter]
  );

  const availableLedgerAreas = useMemo(() => {
    if (ledgerDomain === 'all') {
      return Array.from(new Set(notes.map((n) => n.area).filter(Boolean))).sort();
    }
    const dom = domains.find((d) => d.id === ledgerDomain);
    return Array.from(new Set([...(dom?.areas || []), ...notes.filter((n) => n.domainId === ledgerDomain).map((n) => n.area).filter(Boolean)])).sort();
  }, [ledgerDomain, domains, notes]);

  const vaultStats = useMemo(() => {
    let totalWords = 0;
    for (const n of notes) totalWords += countWords(n.content);
    const avgLinks = notes.length ? (vaultIndex.edges.length / notes.length).toFixed(1) : '0.0';
    return { totalWords, avgLinks, lastBackup: getLastBackupAt() };
  }, [notes, vaultIndex]);

  const ledgerRows = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (ledgerDomain !== 'all' && n.domainId !== ledgerDomain) return false;
        if (ledgerArea !== 'all' && (n.area || '') !== ledgerArea) return false;
        if (ledgerMaturity !== 'all' && n.maturity !== ledgerMaturity) return false;
        if (q) {
          return (
            String(n.title || '').toLowerCase().includes(q) ||
            String(n.area || '').toLowerCase().includes(q) ||
            (n.tags || []).some((t) => String(t || '').toLowerCase().includes(q)) ||
            String(n.source || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [notes, ledgerQuery, ledgerDomain, ledgerArea, ledgerMaturity]);

  const byStage = useMemo(() => {
    const map = Object.fromEntries(MATURITY_STAGES.map((m) => [m.id, []]));
    const fallbackKey = MATURITY_STAGES[0]?.id || 'whisper';
    for (const n of notes) {
      const bucket = map[n.maturity] || (map[fallbackKey] ||= []);
      bucket.push(n);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    return map;
  }, [notes, MATURITY_STAGES]);

  // Spaced synthesis queue: older Whispers & Scrolls with lowest degree or stalest update
  const reviewQueue = useMemo(() => {
    const nowTs = notes.reduce((acc, n) => Math.max(acc, n.updatedAt || 0), 0);
    return notes
      .filter((n) => n.maturity === 'whisper' || n.maturity === 'scroll')
      .map((n) => {
        const deg = vaultIndex.undirMap.get(n.id)?.size || 0;
        const ageDays = Math.max(0, (nowTs - (n.updatedAt || 0)) / 86400000);
        const priority = (n.maturity === 'whisper' ? 20 : 10) + Math.max(0, 6 - deg) * 4 + ageDays * 0.6;
        return { note: n, deg, ageDays: Math.round(ageDays), priority };
      })
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 10);
  }, [notes, vaultIndex]);

  const promoteStage = async (note, dir = 1) => {
    const idx = MATURITY_STAGES.findIndex((m) => m.id === note.maturity);
    const nextIdx = Math.max(0, Math.min(MATURITY_STAGES.length - 1, idx + dir));
    if (nextIdx === idx) return;
    const nextStage = MATURITY_STAGES[nextIdx];
    await updateNote(note.id, { maturity: nextStage.id }, { skipRevision: true });
    showToast(`Promoted «${note.title}» → ${nextStage.label}`);
  };

  return (
    <div className="rk-archive-scroll">
      <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Research & Vault Command Pulse Bar */}
        <div className="rk-stat-strip">
          <div className="rk-stat-tile">
            <span>Total Words</span>
            <strong>{vaultStats.totalWords.toLocaleString()}</strong>
          </div>
          <button type="button" className="rk-stat-tile" onClick={() => setTab('sources')}>
            <span>Sources Cited</span>
            <strong style={{ color: 'var(--bronze-light)' }}>{sourcedNotes.length}</strong>
          </button>
          <div className="rk-stat-tile">
            <span>Avg Links / Scroll</span>
            <strong>{vaultStats.avgLinks}</strong>
          </div>
          <button type="button" className="rk-stat-tile" onClick={() => setTab('diagnostics')}>
            <span>Active Tensions</span>
            <strong style={{ color: vaultIndex.contradictions.length ? '#df8078' : 'var(--text-primary)' }}>
              {vaultIndex.contradictions.length}
            </strong>
          </button>
          <div className="rk-stat-tile">
            <span>Stored Files</span>
            <strong>{attachmentMeta.length}</strong>
          </div>
          <button type="button" className="rk-stat-tile" onClick={() => openSettings('vault')}>
            <span>Last Backup</span>
            <strong style={{ fontSize: 14.5, color: vaultStats.lastBackup ? 'var(--sage)' : '#df8078' }}>
              {vaultStats.lastBackup ? formatRelativeTime(vaultStats.lastBackup) : 'Export Now →'}
            </strong>
          </button>
        </div>

        {/* Header & Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div className="rk-seg">
            <button type="button" className={tab === 'ledger' ? 'active' : ''} onClick={() => setTab('ledger')}>
              Table ({notes.length})
            </button>
            <button type="button" className={tab === 'pipeline' ? 'active' : ''} onClick={() => setTab('pipeline')}>
              Pipeline
            </button>
            <button type="button" id="btn-tab-sources" className={tab === 'sources' ? 'active' : ''} onClick={() => setTab('sources')}>
              Authorities ({sourcedNotes.length})
            </button>
            <button type="button" id="btn-tab-recall" className={tab === 'recall' ? 'active' : ''} onClick={() => { setTab('recall'); setCardFlipped(false); }}>
              Flashcards ({recallQueue.length})
            </button>
            <button type="button" className={tab === 'diagnostics' ? 'active' : ''} onClick={() => setTab('diagnostics')}>
              Health
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="rk-chip rk-chip-mono">
              {vaultIndex.orphans.length} orphan{vaultIndex.orphans.length === 1 ? '' : 's'}
            </span>
            <span className="rk-chip rk-chip-mono" style={{ color: vaultIndex.brokenLinks.length ? '#df8078' : 'var(--text-muted)' }}>
              {vaultIndex.brokenLinks.length} un-forged
            </span>
            <span className="rk-chip rk-chip-mono" style={{ color: 'var(--bronze-light)' }}>
              {vaultIndex.contradictions.length} tension{vaultIndex.contradictions.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Spaced-Repetition Recall Forge (Case Ratios, Rules & Debate Flashcards) */}
        {tab === 'recall' && (() => {
          const activeCard = recallQueue[0] || null;
          const dom = activeCard ? domainMap.get(activeCard.domainId) : null;
          return (
            <section className="rk-panel-card" style={{ gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div className="rk-section-title" style={{ margin: 0 }}>
                    Recall Forge — Active Spaced Repetition ({recallQueue.length} due)
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    Drill case ratios, rules, treaty articles, and debate claims straight from your vault.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    id="btn-recall-legal-only"
                    className={`rk-chip ${recallLegalOnly ? 'active' : ''}`}
                    style={{
                      padding: '4px 10px',
                      fontSize: 11.5,
                      cursor: 'pointer',
                      borderColor: recallLegalOnly ? 'var(--bronze)' : 'var(--border-subtle)',
                      color: recallLegalOnly ? 'var(--bronze-light)' : 'var(--text-muted)',
                      background: recallLegalOnly ? 'rgba(200,155,90,0.14)' : 'transparent',
                    }}
                    onClick={() => { setRecallLegalOnly((v) => !v); setCardFlipped(false); }}
                  >
                    Legal &amp; Debate Only
                  </button>
                  <select
                    value={recallRoom}
                    onChange={(e) => { setRecallRoom(e.target.value); setCardFlipped(false); }}
                    style={{ fontSize: 12, padding: '5px 8px' }}
                  >
                    <option value="all">All Rooms</option>
                    {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>

              {!activeCard ? (
                <div className="rk-empty" style={{ padding: 36 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--sage)' }}>
                    All Cards Reviewed!
                  </div>
                  <div style={{ fontSize: 12.5 }}>
                    Nothing due right now in {recallRoom === 'all' ? 'the Keep' : domainMap.get(recallRoom)?.name}.
                  </div>
                  <button
                    type="button"
                    className="rk-btn"
                    onClick={() => {
                      setSrsMap({});
                      saveSRS({});
                      setNowMs(Date.now());
                      showToast('Reset Recall deck — all Scrolls due again');
                    }}
                  >
                    Reset Deck
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    maxWidth: 680,
                    width: '100%',
                    margin: '4px auto',
                    padding: '28px 26px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'linear-gradient(180deg, rgba(34,27,22,0.98) 0%, rgba(21,16,13,0.98) 100%)',
                    border: `1px solid ${cardFlipped ? 'var(--border-strong)' : 'var(--border-subtle)'}`,
                    borderTop: `2.5px solid ${dom?.color || 'var(--bronze)'}`,
                    boxShadow: 'var(--shadow-lg), var(--shadow-inset-top)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 16,
                    textAlign: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="rk-chip" style={{ color: 'var(--bronze-light)', borderColor: 'var(--border-strong)' }}>
                      {detectPromptType(activeCard)}
                    </span>
                    <span className="rk-chip" style={{ color: dom?.color }}>
                      {dom?.name}{activeCard.area ? ` / ${activeCard.area}` : ''}
                    </span>
                    <span className="rk-chip rk-chip-mono">
                      {MATURITY_MAP[activeCard.maturity]?.label}
                    </span>
                  </div>

                  <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 21, letterSpacing: '0.03em' }}>
                    {activeCard.title}
                  </h3>

                  {!cardFlipped ? (
                    <>
                      <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                        Recall the core rule, ratio, thesis, citation, and strongest counter-argument before flipping.
                      </p>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                        <button
                          type="button"
                          id="btn-flip-card"
                          className="rk-btn rk-btn-bronze"
                          style={{ padding: '8px 22px', fontSize: 13 }}
                          onClick={() => setCardFlipped(true)}
                        >
                          Reveal Answer
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div
                        style={{
                          textAlign: 'left',
                          padding: '14px 16px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(10, 8, 7, 0.55)',
                          borderLeft: '2.5px solid var(--bronze)',
                          fontFamily: 'var(--font-serif)',
                          fontSize: 16.5,
                          lineHeight: 1.55,
                          color: 'var(--text-primary)',
                        }}
                      >
                        {extractFlashcardAnswer(activeCard)}
                        {activeCard.source && (
                          <div style={{ marginTop: 10, fontSize: 12.5, fontStyle: 'italic', color: 'var(--bronze-light)' }}>
                            Citation: {activeCard.source}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="rk-btn"
                          style={{ borderColor: 'var(--border-crimson)', color: '#df8078' }}
                          onClick={() => gradeRecallCard(activeCard.id, 1, 'Again')}
                        >
                          Again · 1d
                        </button>
                        <button
                          type="button"
                          className="rk-btn rk-btn-bronze"
                          onClick={() => gradeRecallCard(activeCard.id, 4, 'Good')}
                        >
                          Good · 4d
                        </button>
                        <button
                          type="button"
                          className="rk-btn"
                          style={{ borderColor: 'rgba(110,154,130,0.45)', color: 'var(--sage)' }}
                          onClick={() => gradeRecallCard(activeCard.id, 14, 'Mastered')}
                        >
                          Mastered · 14d
                        </button>
                        <button
                          type="button"
                          className="rk-btn rk-btn-ghost"
                          onClick={() => openNote(activeCard.id)}
                        >
                          Open Scroll →
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>
          );
        })()}

        {/* Sources & Legal/Academic Citation Index + Table of Authorities */}
        {tab === 'sources' && (
          <section className="rk-panel-card" style={{ gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="rk-section-title" style={{ margin: 0 }}>
                  Table of Authorities &amp; Citations ({filteredSources.length}/{sourcedNotes.length})
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Auto-classified into Cases, Treaties &amp; Statutes, and Secondary Authorities for moot memorials.
                </div>
              </div>
              {sourcedNotes.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    id="btn-copy-toa"
                    className="rk-btn rk-btn-bronze"
                    style={{ fontSize: 11.5, padding: '5px 10px' }}
                    onClick={async () => {
                      const md = buildTableOfAuthoritiesMD(filteredSources);
                      try {
                        await navigator.clipboard.writeText(md);
                        showToast('Copied Table of Authorities (Markdown)');
                      } catch {
                        showToast('Copy unavailable in this browser context', 'warn');
                      }
                    }}
                  >
                    Copy TOA (MD)
                  </button>
                  <button
                    type="button"
                    className="rk-btn"
                    style={{ fontSize: 11.5, padding: '5px 10px' }}
                    onClick={() => {
                      const md = buildTableOfAuthoritiesMD(filteredSources);
                      const blob = new Blob([md], { type: 'text/markdown' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'table-of-authorities.md';
                      a.click();
                      URL.revokeObjectURL(url);
                      showToast('Exported table-of-authorities.md');
                    }}
                  >
                    Export .md
                  </button>
                </div>
              )}
            </div>

            {sourcedNotes.length > 0 && (
              <div className="rk-seg" style={{ alignSelf: 'flex-start' }}>
                <button type="button" className={sourceFilter === 'all' ? 'active' : ''} onClick={() => setSourceFilter('all')}>
                  All ({sourcedNotes.length})
                </button>
                <button type="button" className={sourceFilter === 'case' ? 'active' : ''} onClick={() => setSourceFilter('case')}>
                  Cases ({sourceCounts.case})
                </button>
                <button type="button" className={sourceFilter === 'statute' ? 'active' : ''} onClick={() => setSourceFilter('statute')}>
                  Treaties &amp; Statutes ({sourceCounts.statute})
                </button>
                <button type="button" className={sourceFilter === 'secondary' ? 'active' : ''} onClick={() => setSourceFilter('secondary')}>
                  Secondary ({sourceCounts.secondary})
                </button>
              </div>
            )}

            {filteredSources.length === 0 ? (
              <div className="rk-empty" style={{ padding: 28, fontSize: 13 }}>
                No matching citations recorded yet. Fill in the Source field on any Scroll (or import a PDF).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {filteredSources.map((n) => {
                  const dom = domainMap.get(n.domainId);
                  const cat = classifyCitation(n);
                  const catLabel = cat === 'case' ? 'Case' : cat === 'statute' ? 'Statute / Treaty' : 'Secondary';
                  const catColor = cat === 'case' ? '#c89b5a' : cat === 'statute' ? '#6e9a82' : '#7b97ab';
                  const where = [dom?.name, n.area].filter(Boolean).join(' / ');
                  const fullCite = `${n.title} — ${n.source}${where ? ` (${where})` : ''}`;
                  return (
                    <div
                      key={n.id}
                      className="rk-link-card"
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <span className="rk-chip" style={{ fontSize: 9.5, color: catColor, borderColor: `${catColor}55` }}>{catLabel}</span>
                          <button
                            type="button"
                            style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-primary)', textAlign: 'left' }}
                            onClick={() => openNote(n.id)}
                          >
                            {n.title}
                          </button>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--bronze-light)', fontFamily: 'var(--font-serif)', fontStyle: 'italic', marginTop: 2 }}>
                          {n.source}
                        </div>
                        {where && (
                          <div style={{ fontSize: 10.5, color: 'var(--text-faint)', marginTop: 2 }}>{where}</div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="rk-btn"
                          style={{ padding: '4px 8px', fontSize: 11 }}
                          onClick={() => createCouncilSession({
                            title: `Moot: ${String(n.title || 'Untitled').slice(0, 32)}`,
                            question: `Apply and distinguish "${n.title || 'Untitled'}" (${n.source})`,
                            mode: 'moot',
                            mootFormat: cat === 'case' || cat === 'statute' ? 'mootcourt' : 'debate',
                            focusNoteIds: [n.id],
                            moot: { proposition: `**Primary Authority:** [[${n.title || 'Untitled'}]] — *${n.source}*` },
                          })}
                        >
                          Prep in Moot
                        </button>
                        <button
                          type="button"
                          className="rk-btn"
                          style={{ padding: '4px 9px', fontSize: 11 }}
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(fullCite);
                              showToast('Copied formatted citation');
                            } catch {
                              showToast('Copy unavailable in this browser context', 'warn');
                            }
                          }}
                        >
                          Copy Cite
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Searchable Ledger Table */}
        {tab === 'ledger' && (
          <section className="rk-panel-card" style={{ gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                <Search size={13.5} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-faint)' }} />
                <input
                  type="text"
                  placeholder="Search title, area, #tag, or citation…"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  style={{ width: '100%', paddingLeft: 30, fontSize: 12.5 }}
                />
              </div>
              <select
                value={ledgerDomain}
                onChange={(e) => { setLedgerDomain(e.target.value); setLedgerArea('all'); }}
                style={{ fontSize: 12, padding: '6px 8px' }}
              >
                <option value="all">All Sectors</option>
                {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select
                value={ledgerArea}
                onChange={(e) => setLedgerArea(e.target.value)}
                style={{ fontSize: 12, padding: '6px 8px' }}
              >
                <option value="all">All Areas</option>
                {availableLedgerAreas.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <select value={ledgerMaturity} onChange={(e) => setLedgerMaturity(e.target.value)} style={{ fontSize: 12, padding: '6px 8px' }}>
                <option value="all">All Stages</option>
                {MATURITY_STAGES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: 10.5, letterSpacing: '0.09em', textTransform: 'uppercase', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '8px 6px' }}>Note</th>
                    <th style={{ padding: '8px 6px' }}>Sector</th>
                    <th style={{ padding: '8px 6px' }}>Area</th>
                    <th style={{ padding: '8px 6px' }}>Stage</th>
                    <th style={{ padding: '8px 6px' }}>Tags</th>
                    <th style={{ padding: '8px 6px' }}>Links</th>
                    <th style={{ padding: '8px 6px' }}>Updated</th>
                    <th style={{ padding: '8px 6px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerRows.map((n) => {
                    const dom = domainMap.get(n.domainId);
                    const domAreas = Array.isArray(dom?.areas) ? dom.areas : [];
                    const deg = vaultIndex.undirMap.get(n.id)?.size || 0;
                    return (
                      <tr key={n.id} style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                        <td style={{ padding: '8px 6px', fontWeight: 500 }}>
                          <button type="button" style={{ color: 'var(--text-primary)', textAlign: 'left' }} onClick={() => openNote(n.id)}>
                            {n.title}
                          </button>
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <select
                            aria-label={`Room for ${n.title}`}
                            value={n.domainId}
                            onChange={async (e) => {
                              const nextDomId = e.target.value;
                              await updateNote(n.id, { domainId: nextDomId }, { skipRevision: true });
                              showToast(`Moved «${n.title}» → ${domainMap.get(nextDomId)?.name || 'room'}`);
                            }}
                            style={{ fontSize: 11, padding: '2px 5px', color: dom?.color }}
                          >
                            {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                          </select>
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <select
                            aria-label={`Area for ${n.title}`}
                            value={n.area || ''}
                            onChange={(e) => updateNote(n.id, { area: e.target.value }, { skipRevision: true })}
                            style={{ fontSize: 11, padding: '2px 5px', color: n.area ? 'var(--text-primary)' : 'var(--text-muted)' }}
                          >
                            <option value="">General</option>
                            {domAreas.map((a) => <option key={a} value={a}>{a}</option>)}
                            {n.area && !domAreas.includes(n.area) && <option value={n.area}>{n.area}</option>}
                          </select>
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <select
                            value={n.maturity}
                            onChange={(e) => updateNote(n.id, { maturity: e.target.value }, { skipRevision: true })}
                            style={{ fontSize: 11, padding: '2px 5px', color: MATURITY_MAP[n.maturity]?.color }}
                          >
                            {MATURITY_STAGES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                          </select>
                        </td>
                        <td style={{ padding: '8px 6px', fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {(n.tags || []).slice(0, 3).map((t) => `#${t}`).join(' ')}
                        </td>
                        <td style={{ padding: '8px 6px', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{deg}</td>
                        <td style={{ padding: '8px 6px', fontSize: 11, color: 'var(--text-faint)' }}>{formatRelativeTime(n.updatedAt)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                          <button type="button" className="rk-btn-icon" style={{ width: 24, height: 24, color: '#c46c64' }} title="Move to Trash" onClick={() => deleteNote(n.id)}>
                            <Trash2 size={12.5} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Maturity Pipeline Kanban */}
        {tab === 'pipeline' && (
          <div className="rk-kanban">
            {MATURITY_STAGES.map((stage, stageIdx) => {
              const items = byStage[stage.id] || [];
              const readyCount = stageIdx < MATURITY_STAGES.length - 1
                ? items.filter((n) => computeStageReadiness(n, vaultIndex.undirMap.get(n.id)?.size || 0, MATURITY_MAP).ready).length
                : 0;
              return (
                <div key={stage.id} className="rk-kanban-col">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingBottom: 8, borderBottom: '1px solid var(--border-hairline)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: 12.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: stage.color }}>
                          {stage.label}
                        </div>
                        <span style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          {stage.sublabel}
                        </span>
                      </div>
                      <span className="rk-chip rk-chip-mono" style={{ fontSize: 10.5 }}>{items.length}</span>
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                      {stage.description}
                    </div>
                    {readyCount > 0 && (
                      <div style={{ fontSize: 10, color: MATURITY_STAGES[stageIdx + 1].color, fontFamily: 'var(--font-mono)' }}>
                        {readyCount} ready to promote → {MATURITY_STAGES[stageIdx + 1].label}
                      </div>
                    )}
                  </div>

                  {items.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-faint)', padding: '16px 4px', textAlign: 'center' }}>
                      No {stage.label.toLowerCase()}s yet
                    </div>
                  ) : (
                    items.map((n) => {
                      const dom = domainMap.get(n.domainId);
                      const deg = vaultIndex.undirMap.get(n.id)?.size || 0;
                      const rd = computeStageReadiness(n, deg, MATURITY_MAP);
                      return (
                        <div key={n.id} className="rk-kanban-card">
                          <button
                            type="button"
                            style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4 }}
                            onClick={() => openNote(n.id)}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                              <span className="rk-domain-dot" style={{ background: dom?.color || 'var(--bronze)', width: 6, height: 6 }} />
                              <span>{n.title}</span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                              {stripMarkdownExcerpt(n.content, 95)}
                            </div>
                          </button>

                          {stageIdx < MATURITY_STAGES.length - 1 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <div style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                                <div style={{ width: `${rd.progressPct}%`, height: '100%', background: rd.ready ? MATURITY_STAGES[stageIdx + 1].color : stage.color }} />
                              </div>
                              <span style={{ fontSize: 9.5, color: rd.ready ? MATURITY_STAGES[stageIdx + 1].color : 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                                {rd.progressPct}%
                              </span>
                            </div>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 4, borderTop: '1px solid var(--border-hairline)' }}>
                            <span style={{ fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {deg} links · {formatRelativeTime(n.updatedAt)}
                            </span>
                            {stageIdx < MATURITY_STAGES.length - 1 && (
                              <button
                                type="button"
                                className="rk-chip"
                                title={rd.hint}
                                style={{
                                  fontSize: 10,
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0,
                                  color: MATURITY_STAGES[stageIdx + 1].color,
                                  borderColor: rd.ready ? MATURITY_STAGES[stageIdx + 1].color : 'var(--border-hairline)',
                                  background: rd.ready ? `${MATURITY_STAGES[stageIdx + 1].color}22` : 'transparent',
                                  padding: '1px 6px',
                                }}
                                onClick={() => promoteStage(n, 1)}
                              >
                                {rd.ready ? `Promote: ${rd.nextLabel}` : 'Promote'} <ArrowRight size={9.5} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Diagnostics & Crown Hubs */}
        {tab === 'diagnostics' && (
          <div className="rk-diag-grid">
            {/* Crown Hubs (PageRank) */}
            <section className="rk-panel-card">
              <div className="rk-section-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--bronze-light)' }}>
                  <Crown size={13.5} /> Crown Hubs (PageRank Centrality)
                </span>
              </div>
              {vaultIndex.hubs.slice(0, 7).map((h, i) => (
                <button key={h.note.id} type="button" className="rk-link-card" onClick={() => openNote(h.note.id)}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                      <span style={{ color: 'var(--text-faint)', fontFamily: 'var(--font-mono)', marginRight: 6 }}>#{i + 1}</span>
                      {h.note.title}
                    </span>
                    <span className="rk-chip rk-chip-mono" style={{ fontSize: 10, color: 'var(--bronze-light)' }}>
                      PR {Math.round(h.centrality * 100)} · {h.degree} links
                    </span>
                  </div>
                </button>
              ))}
            </section>

            {/* Un-forged / Broken Links */}
            <section className="rk-panel-card">
              <div className="rk-section-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#df8078' }}>
                  <Link2Off size={13.5} /> Un-forged [[Links]] ({vaultIndex.brokenLinks.length})
                </span>
              </div>
              {vaultIndex.brokenLinks.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-faint)' }}>
                  Every reference inside your Keep resolves cleanly to an existing scroll.
                </div>
              ) : (
                vaultIndex.brokenLinks.map((bl) => (
                  <div key={bl.targetTitle} className="rk-link-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 500, color: '#e69b94' }}>[[{bl.targetTitle}]]</span>
                      <button
                        type="button"
                        className="rk-btn rk-btn-bronze"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => openOrForgeByTitle(bl.targetTitle)}
                      >
                        <Plus size={11} /> Create Note
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Referenced by: {bl.sources.map((s) => s.title).join(', ')}
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Active Tensions / Contradictions */}
            <section className="rk-panel-card">
              <div className="rk-section-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#d4865c' }}>
                  <AlertTriangle size={13.5} /> Dialectical Tensions ({vaultIndex.contradictions.length})
                </span>
              </div>
              {vaultIndex.contradictions.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-faint)' }}>
                  No contradictions recorded yet. Great second brains cultivate productive tensions.
                </div>
              ) : (
                vaultIndex.contradictions.map((e) => {
                  const a = vaultIndex.noteMap.get(e.sourceId);
                  const b = vaultIndex.noteMap.get(e.targetId);
                  const meta = EDGE_TYPE_MAP[e.type];
                  if (!a || !b) return null;
                  return (
                    <div key={e.id} className="rk-link-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>
                          <button type="button" className="rk-wikilink" onClick={() => openNote(a.id)}>{a.title}</button>
                          <span style={{ margin: '0 6px', fontSize: 10.5, color: meta?.color }}>{meta?.verb}</span>
                          <button type="button" className="rk-wikilink" onClick={() => openNote(b.id)}>{b.title}</button>
                        </div>
                        <button
                          type="button"
                          className="rk-chip"
                          style={{ fontSize: 10 }}
                          onClick={() =>
                            createCouncilSession({
                              title: `Resolve: ${String(a.title || 'Note').slice(0, 20)} vs ${String(b.title || 'Note').slice(0, 20)}`,
                              question: `How can we reconcile or sharpen the tension between "${a.title || 'Note'}" and "${b.title || 'Note'}"?`,
                              focusNoteIds: [a.id, b.id],
                            })
                          }
                        >
                          <MessageSquareText size={10} /> Resolve
                        </button>
                      </div>
                      {e.rationale && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{e.rationale}</div>}
                    </div>
                  );
                })
              )}
            </section>

            {/* Orphan Notes */}
            <section className="rk-panel-card">
              <div className="rk-section-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Unlink size={13.5} /> Unlinked Orphans ({vaultIndex.orphans.length})
                </span>
              </div>
              {vaultIndex.orphans.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--sage)' }}>
                  Zero orphans — every single scroll is woven into the Great Hall constellation.
                </div>
              ) : (
                vaultIndex.orphans.map((n) => (
                  <button key={n.id} type="button" className="rk-link-card" onClick={() => openNote(n.id)}>
                    <span style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>{n.title}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{domainMap.get(n.domainId)?.name}</span>
                  </button>
                ))
              )}
            </section>
          </div>
        )}

        {/* Spaced Synthesis Review Queue */}
        {tab === 'review' && (
          <section className="rk-panel-card">
            <div className="rk-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--bronze-light)' }}>
                <Sparkles size={13.5} /> Spaced Synthesis Queue
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
                Ranked by staleness, immaturity &amp; under-linking
              </span>
            </div>
            {reviewQueue.map((item) => (
              <div key={item.note.id} className="rk-link-card" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <button type="button" style={{ textAlign: 'left', flex: 1 }} onClick={() => openNote(item.note.id)}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{item.note.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    <span style={{ color: MATURITY_MAP[item.note.maturity]?.color }}>{MATURITY_MAP[item.note.maturity]?.label}</span>
                    {' · '}
                    {item.deg} link{item.deg === 1 ? '' : 's'}
                    {' · '}
                    last refined {item.ageDays === 0 ? 'today' : `${item.ageDays}d ago`}
                  </div>
                </button>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="rk-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => openNote(item.note.id)}>
                    Refine
                  </button>
                  <button
                    type="button"
                    className="rk-btn rk-btn-bronze"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    onClick={() => promoteStage(item.note, 1)}
                  >
                    Promote
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
