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
import { countWords, EDGE_TYPE_MAP, formatRelativeTime, MATURITY_MAP, MATURITY_STAGES, stripMarkdownExcerpt } from '../db/schema';
import { getLastBackupAt } from '../db/vaultIO';
import { useVault } from '../state/VaultContext';

export function ArchiveForge() {
  const {
    notes,
    domains,
    attachmentMeta,
    vaultIndex,
    openNote,
    openOrForgeByTitle,
    updateNote,
    deleteNote,
    createCouncilSession,
    openSettings,
    showToast,
  } = useVault();

  const [tab, setTab] = useState('pipeline'); // pipeline | ledger | diagnostics | review
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [ledgerDomain, setLedgerDomain] = useState('all');
  const [ledgerMaturity, setLedgerMaturity] = useState('all');
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const vaultStats = useMemo(() => {
    let totalWords = 0;
    for (const n of notes) totalWords += countWords(n.content);
    const avgLinks = notes.length ? (vaultIndex.edges.length / notes.length).toFixed(1) : '0.0';
    return { totalWords, avgLinks, lastBackup: getLastBackupAt() };
  }, [notes, vaultIndex.edges.length]);

  const ledgerRows = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (ledgerDomain !== 'all' && n.domainId !== ledgerDomain) return false;
        if (ledgerMaturity !== 'all' && n.maturity !== ledgerMaturity) return false;
        if (q) {
          return (
            n.title.toLowerCase().includes(q) ||
            (n.tags || []).some((t) => t.toLowerCase().includes(q)) ||
            (n.source || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [notes, ledgerQuery, ledgerDomain, ledgerMaturity]);

  const byStage = useMemo(() => {
    const map = Object.fromEntries(MATURITY_STAGES.map((m) => [m.id, []]));
    for (const n of notes) {
      (map[n.maturity] || map.whisper).push(n);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    return map;
  }, [notes]);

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
      <div style={{ maxWidth: 1220, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Vault Analytics Pulse Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 10,
          }}
        >
          <div className="rk-panel-card" style={{ padding: '12px 14px', gap: 2 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Total Words</span>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 19, color: 'var(--text-primary)' }}>{vaultStats.totalWords.toLocaleString()}</strong>
          </div>
          <div className="rk-panel-card" style={{ padding: '12px 14px', gap: 2 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Avg Links / Scroll</span>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 19, color: 'var(--bronze-light)' }}>{vaultStats.avgLinks}</strong>
          </div>
          <div className="rk-panel-card" style={{ padding: '12px 14px', gap: 2 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Stored Files</span>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 19, color: 'var(--text-primary)' }}>{attachmentMeta.length}</strong>
          </div>
          <button
            type="button"
            className="rk-panel-card"
            style={{ padding: '12px 14px', gap: 2, textAlign: 'left', cursor: 'pointer' }}
            onClick={() => openSettings('vault')}
          >
            <span style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Last Backup</span>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 14.5, color: vaultStats.lastBackup ? 'var(--sage)' : '#df8078' }}>
              {vaultStats.lastBackup ? formatRelativeTime(vaultStats.lastBackup) : 'Export Now →'}
            </strong>
          </button>
        </div>

        {/* Header & Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div className="rk-seg">
            <button type="button" className={tab === 'pipeline' ? 'active' : ''} onClick={() => setTab('pipeline')}>
              Pipeline ({notes.length})
            </button>
            <button type="button" className={tab === 'ledger' ? 'active' : ''} onClick={() => setTab('ledger')}>
              Ledger Table
            </button>
            <button type="button" className={tab === 'diagnostics' ? 'active' : ''} onClick={() => setTab('diagnostics')}>
              Diagnostics &amp; Hubs
            </button>
            <button type="button" className={tab === 'review' ? 'active' : ''} onClick={() => setTab('review')}>
              Synthesis Queue ({reviewQueue.length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="rk-chip rk-chip-mono">
              {vaultIndex.orphans.length} orphan{vaultIndex.orphans.length === 1 ? '' : 's'}
            </span>
            <span className="rk-chip rk-chip-mono" style={{ color: vaultIndex.brokenLinks.length ? '#df8078' : 'var(--text-muted)' }}>
              {vaultIndex.brokenLinks.length} un-forged link{vaultIndex.brokenLinks.length === 1 ? '' : 's'}
            </span>
            <span className="rk-chip rk-chip-mono" style={{ color: 'var(--bronze-light)' }}>
              {vaultIndex.contradictions.length} tension{vaultIndex.contradictions.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Searchable Ledger Table */}
        {tab === 'ledger' && (
          <section className="rk-panel-card" style={{ gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                <Search size={13.5} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-faint)' }} />
                <input
                  type="text"
                  placeholder="Search title, #tag, or source…"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  style={{ width: '100%', paddingLeft: 30, fontSize: 12.5 }}
                />
              </div>
              <select value={ledgerDomain} onChange={(e) => setLedgerDomain(e.target.value)} style={{ fontSize: 12, padding: '6px 8px' }}>
                <option value="all">All Chambers</option>
                {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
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
                    <th style={{ padding: '8px 6px' }}>Scroll</th>
                    <th style={{ padding: '8px 6px' }}>Room</th>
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
              return (
                <div key={stage.id} className="rk-kanban-col">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 6, borderBottom: '1px solid var(--border-hairline)' }}>
                    <div>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 12.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: stage.color }}>
                        {stage.label}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{stage.sublabel}</div>
                    </div>
                    <span className="rk-chip rk-chip-mono" style={{ fontSize: 10.5 }}>{items.length}</span>
                  </div>

                  {items.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-faint)', padding: '16px 4px', textAlign: 'center' }}>
                      No {stage.label.toLowerCase()}s yet
                    </div>
                  ) : (
                    items.map((n) => {
                      const dom = domainMap.get(n.domainId);
                      const deg = vaultIndex.undirMap.get(n.id)?.size || 0;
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

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, borderTop: '1px solid var(--border-hairline)' }}>
                            <span style={{ fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                              {deg} links · {formatRelativeTime(n.updatedAt)}
                            </span>
                            {stageIdx < MATURITY_STAGES.length - 1 && (
                              <button
                                type="button"
                                className="rk-chip"
                                style={{ fontSize: 10, color: MATURITY_STAGES[stageIdx + 1].color, padding: '1px 6px' }}
                                title={`Promote to ${MATURITY_STAGES[stageIdx + 1].label}`}
                                onClick={() => promoteStage(n, 1)}
                              >
                                Promote <ArrowRight size={9.5} />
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
                        <Plus size={11} /> Forge Scroll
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
                              title: `Resolve: ${a.title.slice(0, 20)} vs ${b.title.slice(0, 20)}`,
                              question: `How can we reconcile or sharpen the tension between "${a.title}" and "${b.title}"?`,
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
