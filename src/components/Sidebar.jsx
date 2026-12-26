import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Compass,
  Flame,
  Layers,
  Map as MapIcon,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useVault } from '../state/VaultContext';
import { ThroneCrest } from './Icons';

export function Sidebar({ mobileOpen, onCloseMobile }) {
  const {
    notes,
    domains,
    council,
    maps,
    oracleThreads,
    vaultIndex,
    allTags,
    activeView,
    setActiveView,
    domainFilter,
    setDomainFilter,
    tagFilter,
    setTagFilter,
    openDailyChronicle,
    summonRandomNote,
    autoWeaveVault,
    openSettings,
  } = useVault();

  const [showAllTags, setShowAllTags] = useState(false);

  const domainCounts = useMemo(() => {
    const map = new Map();
    for (const n of notes) map.set(n.domainId, (map.get(n.domainId) || 0) + 1);
    return map;
  }, [notes]);

  const linkedRatio = useMemo(() => {
    if (!notes.length) return 0;
    const connected = notes.filter((n) => (vaultIndex.undirMap.get(n.id)?.size || 0) > 0).length;
    return Math.round((connected / notes.length) * 100);
  }, [notes, vaultIndex]);

  const navigate = (view) => {
    setActiveView(view);
    onCloseMobile?.();
  };

  const navItems = [
    { id: 'throne', label: 'Throne Hall', icon: Compass, count: notes.length },
    { id: 'oracle', label: 'The Oracle', icon: MessageCircle, count: oracleThreads.length || null },
    { id: 'codex', label: 'The Codex', icon: BookOpen, count: notes.length },
    { id: 'council', label: 'Small Council', icon: MessageSquareText, count: council.length },
    { id: 'wartable', label: 'War Table', icon: MapIcon, count: maps.length },
    { id: 'archive', label: 'Archive & Forge', icon: Layers, count: vaultIndex.orphans.length + vaultIndex.brokenLinks.length || null },
  ];

  const displayedTags = showAllTags ? allTags : allTags.slice(0, 14);

  return (
    <aside className={`rk-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary navigation">
      <div className="rk-brand">
        <div className="rk-brand-mark">
          <ThroneCrest size={20} color="#c89b5a" />
        </div>
        <div>
          <div className="rk-brand-title">The Red Keep</div>
          <div className="rk-brand-sub">Second Brain Sanctum</div>
        </div>
      </div>

      <div className="rk-sidebar-scroll">
        <div className="rk-nav-section-label">
          <span>Chambers</span>
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              id={`nav-${item.id}`}
              className={`rk-nav-item ${active ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <Icon size={15} strokeWidth={1.7} />
              <span>{item.label}</span>
              {item.count !== null && item.count > 0 && (
                <span className="rk-nav-count">
                  {item.id === 'archive' ? `${item.count}!` : item.count}
                </span>
              )}
            </button>
          );
        })}

        <div className="rk-nav-section-label" style={{ marginTop: 8 }}>
          <span>Rituals</span>
        </div>
        <button
          type="button"
          className="rk-nav-item"
          onClick={() => {
            autoWeaveVault();
            onCloseMobile?.();
          }}
          title="Analyze all Scrolls and automatically create typed relationships"
        >
          <Sparkles size={15} strokeWidth={1.7} style={{ color: 'var(--bronze-light)' }} />
          <span>Auto-Weave Links</span>
        </button>
        <button
          type="button"
          className="rk-nav-item"
          onClick={() => {
            openDailyChronicle();
            onCloseMobile?.();
          }}
        >
          <CalendarDays size={15} strokeWidth={1.7} />
          <span>Daily Chronicle</span>
        </button>
        <button
          type="button"
          className="rk-nav-item"
          onClick={() => {
            summonRandomNote();
            onCloseMobile?.();
          }}
        >
          <Shuffle size={15} strokeWidth={1.7} />
          <span>Serendipity Walk</span>
        </button>

        <div className="rk-nav-section-label" style={{ marginTop: 8 }}>
          <span>Houses &amp; Wings</span>
          {domainFilter && (
            <button
              type="button"
              style={{ fontSize: 9.5, color: 'var(--bronze)', letterSpacing: '0.08em' }}
              onClick={() => setDomainFilter(null)}
            >
              CLEAR
            </button>
          )}
        </div>
        <button
          type="button"
          className={`rk-nav-item ${!domainFilter && !tagFilter ? 'active' : ''}`}
          style={{ fontSize: 12.5, padding: '6px 10px' }}
          onClick={() => {
            setDomainFilter(null);
            setTagFilter(null);
          }}
        >
          <Flame size={13} strokeWidth={1.7} style={{ color: 'var(--bronze)' }} />
          <span>All Chambers</span>
          <span className="rk-nav-count">{notes.length}</span>
        </button>
        {domains.map((dom) => {
          const isActive = domainFilter === dom.id;
          return (
            <button
              key={dom.id}
              type="button"
              className={`rk-nav-item ${isActive ? 'active' : ''}`}
              style={{ fontSize: 12.5, padding: '6px 10px' }}
              onClick={() => {
                setDomainFilter(isActive ? null : dom.id);
                setTagFilter(null);
                onCloseMobile?.();
              }}
              title={dom.subtitle}
            >
              <span className="rk-domain-dot" style={{ background: dom.color }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {dom.name}
              </span>
              <span className="rk-nav-count">{domainCounts.get(dom.id) || 0}</span>
            </button>
          );
        })}

        {allTags.length > 0 && (
          <>
            <div className="rk-nav-section-label" style={{ marginTop: 10 }}>
              <span>Sigils ({allTags.length})</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {tagFilter && (
                  <button
                    type="button"
                    style={{ fontSize: 9.5, color: 'var(--bronze)' }}
                    onClick={() => setTagFilter(null)}
                  >
                    CLEAR
                  </button>
                )}
                <button
                  type="button"
                  title="Manage, rename, merge, or delete tags globally"
                  style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center' }}
                  onClick={() => openSettings('tags')}
                >
                  <Pencil size={10.5} />
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: '2px 8px 6px' }}>
              {displayedTags.map((t) => {
                const active = tagFilter === t.tag;
                return (
                  <button
                    key={t.tag}
                    type="button"
                    className="rk-chip"
                    style={{
                      fontSize: 10.5,
                      padding: '2px 7px',
                      borderColor: active ? 'var(--bronze)' : 'var(--border-hairline)',
                      background: active ? 'var(--bronze-soft)' : 'rgba(255,255,255,0.025)',
                      color: active ? 'var(--bronze-light)' : 'var(--text-muted)',
                    }}
                    onClick={() => {
                      setTagFilter(active ? null : t.tag);
                      if (activeView === 'council' || activeView === 'wartable') setActiveView('codex');
                    }}
                  >
                    #{t.tag}
                  </button>
                );
              })}
              {allTags.length > 14 && (
                <button
                  type="button"
                  style={{ fontSize: 10, color: 'var(--bronze)', padding: '2px 6px' }}
                  onClick={() => setShowAllTags((v) => !v)}
                >
                  {showAllTags ? 'Show less' : `+${allTags.length - 14} more`}
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <div className="rk-sidebar-footer">
        <div className="rk-pulse-row">
          <span>Graph Coherence</span>
          <strong>{linkedRatio}%</strong>
        </div>
        <div className="rk-pulse-bar">
          <div className="rk-pulse-fill" style={{ width: `${linkedRatio}%` }} />
        </div>
        <div className="rk-pulse-row" style={{ fontSize: 10.5 }}>
          <span>{vaultIndex.edges.length} links · {vaultIndex.contradictions.length} tensions</span>
          <button
            type="button"
            className="rk-btn-icon"
            style={{ width: 24, height: 24 }}
            title="Vault Settings, Import & Export"
            onClick={() => openSettings('vault')}
          >
            <SlidersHorizontal size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
}
