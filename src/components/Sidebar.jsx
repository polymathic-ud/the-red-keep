import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  FolderOpen,
  Layers,
  Map as MapIcon,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Plus,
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
    areaFilter,
    setAreaFilter,
    tagFilter,
    setTagFilter,
    addAreaToDomain,
    openDailyChronicle,
    summonRandomNote,
    autoWeaveVault,
    openSettings,
  } = useVault();

  const [showAllTags, setShowAllTags] = useState(false);
  const [expandedRooms, setExpandedRooms] = useState(() => new Set());
  const [addingAreaFor, setAddingAreaFor] = useState(null);
  const [areaDraft, setAreaDraft] = useState('');

  const { domainCounts, areaCounts } = useMemo(() => {
    const dc = new Map();
    const ac = new Map(); // `${domainId}::${area}` -> count
    for (const n of notes) {
      dc.set(n.domainId, (dc.get(n.domainId) || 0) + 1);
      if (n.area) {
        const key = `${n.domainId}::${n.area}`;
        ac.set(key, (ac.get(key) || 0) + 1);
      }
    }
    return { domainCounts: dc, areaCounts: ac };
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

  const toggleExpand = (domId) => {
    setExpandedRooms((prev) => {
      const next = new Set(prev);
      if (next.has(domId)) next.delete(domId);
      else next.add(domId);
      return next;
    });
  };

  const submitNewArea = async (e, domId) => {
    e.preventDefault();
    const clean = areaDraft.trim();
    if (!clean) {
      setAddingAreaFor(null);
      return;
    }
    const ok = await addAreaToDomain(domId, clean);
    if (ok) {
      setExpandedRooms((prev) => new Set(prev).add(domId));
      setAreaDraft('');
      setAddingAreaFor(null);
    }
  };

  const navItems = [
    { id: 'throne', label: 'Throne Hall', icon: Compass, count: notes.length },
    { id: 'oracle', label: 'The Oracle', icon: MessageCircle, count: oracleThreads.length || null },
    { id: 'codex', label: 'The Codex', icon: BookOpen, count: notes.length },
    { id: 'council', label: 'Small Council', icon: MessageSquareText, count: council.length },
    { id: 'wartable', label: 'War Table', icon: MapIcon, count: maps.length },
    { id: 'archive', label: 'Archive', icon: Layers, count: vaultIndex.orphans.length + vaultIndex.brokenLinks.length || null },
  ];

  const displayedTags = showAllTags ? allTags : allTags.slice(0, 10);

  return (
    <aside className={`rk-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary navigation">
      <div className="rk-brand">
        <div className="rk-brand-mark">
          <ThroneCrest size={20} color="#c89b5a" />
        </div>
        <div>
          <div className="rk-brand-title">The Red Keep</div>
          <div className="rk-brand-sub">Second Brain OS</div>
        </div>
      </div>

      <div className="rk-sidebar-scroll">
        {/* 1. Primary Views */}
        <div className="rk-nav-section-label">
          <span>Workspace</span>
        </div>
        <div className="rk-nav-group">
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
        </div>

        {/* 2. Rooms & Sub-Areas */}
        <div className="rk-nav-section-label" style={{ marginTop: 14 }}>
          <span>Rooms</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {(domainFilter || areaFilter) && (
              <button
                type="button"
                className="rk-nav-mini-action"
                onClick={() => {
                  setDomainFilter(null);
                  setAreaFilter(null);
                }}
              >
                ALL
              </button>
            )}
            <button
              type="button"
              title="Manage Rooms & Areas"
              className="rk-nav-icon-action"
              onClick={() => openSettings('domains')}
            >
              <Pencil size={10.5} />
            </button>
          </div>
        </div>

        <div className="rk-nav-group">
          <button
            type="button"
            className={`rk-nav-item compact ${!domainFilter && !areaFilter && !tagFilter ? 'active' : ''}`}
            onClick={() => {
              setDomainFilter(null);
              setAreaFilter(null);
              setTagFilter(null);
            }}
          >
            <FolderOpen size={13} strokeWidth={1.7} style={{ color: 'var(--bronze)' }} />
            <span>All Rooms</span>
            <span className="rk-nav-count">{notes.length}</span>
          </button>

          {domains.map((dom) => {
            const isRoomActive = domainFilter === dom.id && !areaFilter;
            const isExpanded = expandedRooms.has(dom.id) || domainFilter === dom.id || addingAreaFor === dom.id;
            const areas = Array.isArray(dom.areas) ? dom.areas : [];

            return (
              <div key={dom.id} className="rk-room-node">
                <div className="rk-room-row">
                  <button
                    type="button"
                    className="rk-room-chevron"
                    aria-label={isExpanded ? `Collapse ${dom.name}` : `Expand ${dom.name}`}
                    onClick={() => toggleExpand(dom.id)}
                  >
                    {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>
                  <button
                    type="button"
                    className={`rk-nav-item compact ${isRoomActive ? 'active' : ''}`}
                    style={{ flex: 1, minWidth: 0, paddingLeft: 4 }}
                    onClick={() => {
                      if (domainFilter === dom.id && !areaFilter) {
                        setDomainFilter(null);
                      } else {
                        setDomainFilter(dom.id);
                        setExpandedRooms((prev) => new Set(prev).add(dom.id));
                      }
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
                </div>

                {isExpanded && (
                  <div className="rk-area-tree">
                    {areas.map((areaName) => {
                      const activeArea = domainFilter === dom.id && areaFilter === areaName;
                      const cnt = areaCounts.get(`${dom.id}::${areaName}`) || 0;
                      return (
                        <button
                          key={areaName}
                          type="button"
                          className={`rk-area-item ${activeArea ? 'active' : ''}`}
                          onClick={() => {
                            if (activeArea) {
                              setAreaFilter(null);
                            } else {
                              setDomainFilter(dom.id);
                              setAreaFilter(areaName);
                            }
                            setTagFilter(null);
                            onCloseMobile?.();
                          }}
                        >
                          <span className="rk-area-dot" style={{ background: dom.color }} />
                          <span className="rk-area-label">{areaName}</span>
                          <span className="rk-nav-count">{cnt}</span>
                        </button>
                      );
                    })}

                    {addingAreaFor === dom.id ? (
                      <form onSubmit={(e) => submitNewArea(e, dom.id)} className="rk-area-form">
                        <input
                          type="text"
                          autoFocus
                          value={areaDraft}
                          onChange={(e) => setAreaDraft(e.target.value)}
                          onBlur={() => {
                            if (!areaDraft.trim()) setAddingAreaFor(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setAddingAreaFor(null);
                              setAreaDraft('');
                            }
                          }}
                          placeholder="Area name…"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="rk-area-add"
                        onClick={() => {
                          setAddingAreaFor(dom.id);
                          setAreaDraft('');
                        }}
                      >
                        <Plus size={11} /> Add area
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 3. Tags */}
        <div className="rk-nav-section-label" style={{ marginTop: 14 }}>
          <span>Tags ({allTags.length})</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {tagFilter && (
              <button
                type="button"
                className="rk-nav-mini-action"
                onClick={() => setTagFilter(null)}
              >
                CLEAR
              </button>
            )}
            <button
              type="button"
              title="Manage, rename, merge, or delete tags globally"
              className="rk-nav-icon-action"
              onClick={() => openSettings('tags')}
            >
              <Pencil size={10.5} />
            </button>
          </div>
        </div>
        {allTags.length === 0 ? (
          <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '2px 10px 6px' }}>
            No tags yet. Add one in any Scroll.
          </div>
        ) : (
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
            {allTags.length > 10 && (
              <button
                type="button"
                style={{ fontSize: 10, color: 'var(--bronze)', padding: '2px 6px' }}
                onClick={() => setShowAllTags((v) => !v)}
              >
                {showAllTags ? 'Show less' : `+${allTags.length - 10} more`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Compact Quick Actions + Telemetry Footer */}
      <div className="rk-sidebar-footer">
        <div className="rk-quick-actions" role="group" aria-label="Quick actions">
          <button
            type="button"
            className="rk-quick-btn"
            title="Auto-Weave links across all Scrolls"
            onClick={() => {
              autoWeaveVault();
              onCloseMobile?.();
            }}
          >
            <Sparkles size={13} style={{ color: 'var(--bronze-light)' }} />
            <span>Weave</span>
          </button>
          <button
            type="button"
            className="rk-quick-btn"
            title="Open today's Daily Chronicle"
            onClick={() => {
              openDailyChronicle();
              onCloseMobile?.();
            }}
          >
            <CalendarDays size={13} />
            <span>Today</span>
          </button>
          <button
            type="button"
            className="rk-quick-btn"
            title="Jump to a random Scroll"
            onClick={() => {
              summonRandomNote();
              onCloseMobile?.();
            }}
          >
            <Shuffle size={13} />
            <span>Random</span>
          </button>
        </div>

        <div className="rk-divider" style={{ margin: '2px 0' }} />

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
            title="Settings, Uploads, Auto-Tag & Backups"
            onClick={() => openSettings('vault')}
          >
            <SlidersHorizontal size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
}
