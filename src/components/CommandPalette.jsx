import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Compass,
  Layers,
  Map as MapIcon,
  MessageCircle,
  MessageSquareText,
  Plus,
  Search,
  Shuffle,
  Wand2,
} from 'lucide-react';
import { useVault } from '../state/VaultContext';

export function CommandPalette() {
  const {
    notes,
    domains,
    maps,
    council,
    paletteOpen,
    setPaletteOpen,
    openNote,
    createNote,
    setActiveView,
    setActiveMapId,
    setActiveCouncilId,
    openDailyChronicle,
    summonRandomNote,
    setCaptureOpen,
    autoWeaveVault,
    openSettings,
    setZenMode,
  } = useVault();

  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  useEffect(() => {
    if (paletteOpen) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const actions = [
      { id: 'act-new', group: 'Actions', label: 'New Note', icon: Plus, run: () => createNote({ title: q ? query.trim() : 'Untitled Note', maturity: 'whisper' }) },
      { id: 'act-weave', group: 'Actions', label: 'Auto-Link All Notes', icon: Wand2, run: () => autoWeaveVault() },
      { id: 'act-oracle', group: 'Views', label: 'Ask Library (Search & Q&A)', icon: MessageCircle, run: () => setActiveView('oracle') },
      { id: 'act-whisper', group: 'Actions', label: 'Quick Capture Note', icon: Plus, run: () => setCaptureOpen(true) },
      { id: 'act-daily', group: 'Actions', label: 'Open Today’s Daily Note', icon: CalendarDays, run: () => openDailyChronicle() },
      { id: 'act-random', group: 'Actions', label: 'Open Random Note', icon: Shuffle, run: () => summonRandomNote() },
      { id: 'act-zen', group: 'Actions', label: 'Toggle Focus / Zen Writing Mode (⌘⇧F)', icon: BookOpen, run: () => setZenMode((v) => !v) },
      { id: 'act-throne', group: 'Views', label: 'Go to Throne Room', icon: Compass, run: () => setActiveView('throne') },
      { id: 'act-codex', group: 'Views', label: 'Go to Notes', icon: BookOpen, run: () => setActiveView('codex') },
      { id: 'act-council', group: 'Views', label: 'Go to Debate Lab', icon: MessageSquareText, run: () => setActiveView('council') },
      { id: 'act-wartable', group: 'Views', label: 'Go to Case Map', icon: MapIcon, run: () => setActiveView('wartable') },
      { id: 'act-archive', group: 'Views', label: 'Go to Archive', icon: Layers, run: () => setActiveView('archive') },
      { id: 'act-tags', group: 'Actions', label: 'Manage Tags (Add / Rename / Merge / Delete)', icon: Layers, run: () => openSettings('tags') },
      { id: 'act-trash', group: 'Actions', label: 'Open Trash (Recover Deleted Notes)', icon: Layers, run: () => openSettings('trash') },
      { id: 'act-settings', group: 'Actions', label: 'Uploads, Auto-Link & Backup Settings', icon: Layers, run: () => openSettings('vault') },
    ];

    const matchedNotes = notes
      .filter((n) => {
        if (!q) return true;
        return (
          String(n.title || '').toLowerCase().includes(q) ||
          String(n.content || '').toLowerCase().includes(q) ||
          (n.tags || []).some((t) => String(t || '').toLowerCase().includes(q)) ||
          (n.aliases || []).some((a) => String(a || '').toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 12 : 7)
      .map((n) => ({
        id: n.id,
        group: 'Notes',
        label: n.title || 'Untitled Note',
        hint: domainMap.get(n.domainId)?.name,
        dot: domainMap.get(n.domainId)?.color,
        run: () => openNote(n.id),
      }));

    const matchedMaps = maps
      .filter((m) => !q || String(m.title || '').toLowerCase().includes(q))
      .map((m) => ({
        id: m.id,
        group: 'Case Maps',
        label: m.title || 'Untitled Map',
        icon: MapIcon,
        run: () => { setActiveMapId(m.id); setActiveView('wartable'); },
      }));

    const matchedCouncil = council
      .filter((c) => !q || String(c.title || '').toLowerCase().includes(q))
      .map((c) => ({
        id: c.id,
        group: 'Debate Lab',
        label: c.title || 'Untitled Session',
        icon: MessageSquareText,
        run: () => { setActiveCouncilId(c.id); setActiveView('council'); },
      }));

    const matchedActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q) || a.id === 'act-new');

    return [...matchedNotes, ...matchedMaps, ...matchedCouncil, ...matchedActions];
  }, [query, notes, maps, council, domainMap, createNote, openNote, setActiveView, setActiveMapId, setActiveCouncilId, openDailyChronicle, summonRandomNote, setCaptureOpen, autoWeaveVault, openSettings, setZenMode]);

  if (!paletteOpen) return null;

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % Math.max(1, items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + Math.max(1, items.length)) % Math.max(1, items.length));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
      setPaletteOpen(false);
    }
  };

  return (
    <div className="rk-modal-backdrop" onMouseDown={() => setPaletteOpen(false)}>
      <div
        className="rk-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 16 }}>
          <Search size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            className="rk-palette-input"
            placeholder="Jump to a scroll, map, council session, or command…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIdx(0); }}
            onKeyDown={handleKeyDown}
          />
        </div>
        <div className="rk-palette-list">
          {items.length === 0 ? (
            <div className="rk-empty" style={{ padding: 24, fontSize: 12.5 }}>Nothing matches «{query}»</div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={`${item.group}-${item.id}`}
                  type="button"
                  className={`rk-palette-item ${idx === activeIdx ? 'active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.run();
                    setPaletteOpen(false);
                  }}
                >
                  {item.dot ? (
                    <span className="rk-domain-dot" style={{ background: item.dot }} />
                  ) : (
                    Icon && <Icon size={14} style={{ color: 'var(--bronze)', flexShrink: 0 }} />
                  )}
                  <span style={{ fontSize: 13, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.label}
                  </span>
                  <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                    {item.hint || item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
