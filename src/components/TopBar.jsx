import React from 'react';
import { PanelLeft, Plus, Search, Settings } from 'lucide-react';
import { useVault } from '../state/VaultContext';
import { WaxSealIcon } from './Icons';

const VIEW_META = {
  throne: {
    title: 'The Throne Hall',
    subtitle: '3D spatial constellation, auto-woven graph & conceptual bridges',
  },
  oracle: {
    title: 'The Oracle',
    subtitle: 'Converse directly with your collective repository, PDFs & graph',
  },
  codex: {
    title: 'The Codex',
    subtitle: 'Bidirectional [[wikilinks]], typed relationships & local semantic discovery',
  },
  council: {
    title: 'The Small Council',
    subtitle: 'Six-seat dialectical brainstorming & synthesis chamber',
  },
  wartable: {
    title: 'The War Table',
    subtitle: 'Infinite spatial map for arguments, clusters & outlines',
  },
  archive: {
    title: 'Archive & Forge',
    subtitle: 'Maturity pipeline, vault diagnostics, orphans & spaced synthesis',
  },
};

export function TopBar({ sidebarCollapsed, onToggleSidebar }) {
  const {
    activeView,
    domainFilter,
    setDomainFilter,
    areaFilter,
    setAreaFilter,
    domains,
    tagFilter,
    setTagFilter,
    setPaletteOpen,
    setCaptureOpen,
    setSettingsOpen,
    createNote,
  } = useVault();

  const meta = VIEW_META[activeView] || VIEW_META.throne;
  const activeDomain = domains.find((d) => d.id === domainFilter);

  return (
    <header className="rk-topbar">
      <div className="rk-topbar-left">
        <button
          type="button"
          className={`rk-btn-icon ${sidebarCollapsed ? 'active' : ''}`}
          title="Toggle sidebar"
          onClick={onToggleSidebar}
        >
          <PanelLeft size={16} />
        </button>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <h1 className="rk-chamber-title" style={{ margin: 0 }}>
              {meta.title}
            </h1>
            {activeDomain && (
              <button
                type="button"
                className="rk-chip"
                title="Clear Room filter"
                style={{ borderColor: `${activeDomain.color}55`, color: activeDomain.color }}
                onClick={() => setDomainFilter(null)}
              >
                <span className="rk-domain-dot" style={{ background: activeDomain.color, width: 6, height: 6 }} />
                {activeDomain.name}
                <span style={{ opacity: 0.65, marginLeft: 2 }}>×</span>
              </button>
            )}
            {areaFilter && (
              <button
                type="button"
                className="rk-chip"
                title="Clear Area filter"
                style={{ color: 'var(--text-primary)', borderColor: 'var(--border-strong)' }}
                onClick={() => setAreaFilter(null)}
              >
                / {areaFilter}
                <span style={{ opacity: 0.65, marginLeft: 2 }}>×</span>
              </button>
            )}
            {tagFilter && (
              <button
                type="button"
                className="rk-chip rk-chip-mono"
                title="Clear tag filter"
                style={{ color: 'var(--bronze-light)' }}
                onClick={() => setTagFilter(null)}
              >
                #{tagFilter}
                <span style={{ opacity: 0.65, marginLeft: 2 }}>×</span>
              </button>
            )}
          </div>
          <div className="rk-chamber-sub">{meta.subtitle}</div>
        </div>
      </div>

      <div className="rk-topbar-actions">
        <button
          type="button"
          id="btn-command-palette"
          className="rk-cmd-trigger"
          onClick={() => setPaletteOpen(true)}
          title="Search & jump anywhere (Cmd/Ctrl+K)"
        >
          <Search size={13.5} />
          <span className="rk-cmd-label">Search the Keep…</span>
          <span className="rk-kbd">⌘K</span>
        </button>

        <button
          type="button"
          id="btn-quick-capture"
          className="rk-btn rk-btn-bronze"
          onClick={() => setCaptureOpen(true)}
          title="Quick Capture Whisper (Cmd/Ctrl+Shift+N)"
        >
          <WaxSealIcon size={15} />
          <span className="rk-cmd-label">Whisper</span>
        </button>

        <button
          type="button"
          id="btn-new-scroll"
          className="rk-btn rk-btn-primary"
          onClick={() => createNote({ title: 'Untitled Scroll', maturity: 'scroll' })}
        >
          <Plus size={14} />
          <span className="rk-cmd-label">New Scroll</span>
        </button>

        <button
          type="button"
          id="btn-settings"
          className="rk-btn-icon"
          title="Vault settings, export & import"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={15.5} />
        </button>
      </div>
    </header>
  );
}
