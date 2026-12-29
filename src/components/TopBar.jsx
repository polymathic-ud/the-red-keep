import React from 'react';
import { PanelLeft, Plus, Search, Settings } from 'lucide-react';
import { useVault } from '../state/VaultContext';

const VIEW_META = {
  throne: {
    title: 'Throne Room',
    subtitle: '360° cosmic observatory, sectoral rings & active thread focus',
  },
  oracle: {
    title: 'Ask Library',
    subtitle: 'Offline hybrid search & Q&A grounded in your notes and PDFs',
  },
  codex: {
    title: 'Notes',
    subtitle: 'Write, link, cite, attach files, and organize into sectors',
  },
  council: {
    title: 'Debate Lab',
    subtitle: 'Debate (BP/AP), Moot Court timer, brief audit & 6-angle analysis',
  },
  wartable: {
    title: 'Case Map',
    subtitle: 'Visual canvas for claims, authorities, rebuttals & outlines',
  },
  archive: {
    title: 'Archive',
    subtitle: 'Table of authorities, bulk ledger, flashcards & vault health',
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
                title="Clear sector filter"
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
                title="Clear area filter"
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
          title="Search notes, actions, daily note & quick capture (Cmd/Ctrl+K)"
        >
          <Search size={13.5} />
          <span className="rk-cmd-label">Search notes &amp; actions…</span>
          <span className="rk-kbd">⌘K</span>
        </button>

        <button
          type="button"
          id="btn-new-scroll"
          className="rk-btn rk-btn-primary"
          onClick={() => createNote({ title: 'Untitled Note', maturity: 'scroll' })}
        >
          <Plus size={14} />
          <span className="rk-cmd-label">New Note</span>
        </button>

        <button
          type="button"
          id="btn-settings"
          className="rk-btn-icon"
          title="Settings, uploads, trash & backups"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={15.5} />
        </button>
      </div>
    </header>
  );
}
