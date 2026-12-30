import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileOutput,
  Frame,
  Grid2x2,
  Link2,
  Maximize2,
  Network,
  Plus,
  Quote,
  Scale,
  StickyNote,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createId, stripMarkdownExcerpt } from '../db/schema';
import { useVault } from '../state/VaultContext';

const CARD_KINDS = [
  { id: 'claim', label: 'Claim', color: '#7b97ab', icon: StickyNote, defaultTitle: 'Claim / Contention', defaultBody: 'State a clear premise, argument, or hypothesis…' },
  { id: 'authority', label: 'Authority', color: '#c89b5a', icon: Scale, defaultTitle: 'Case / Statute / Source', defaultBody: 'Citation + pinpoint paragraph or article…' },
  { id: 'rebuttal', label: 'Rebuttal', color: '#c95c48', icon: AlertTriangle, defaultTitle: 'Counter / Distinguishing', defaultBody: 'Steelman counter-argument or how to distinguish…' },
  { id: 'evidence', label: 'Evidence', color: '#6e9a82', icon: Quote, defaultTitle: 'Fact / Quote / Data', defaultBody: 'Verbatim quote, empirical stat, or record fact…' },
];

/**
 * Case Map — Clean, modern infinite spatial canvas for legal briefs,
 * debate cases, and research synthesis. Supports typed cards, visual
 * edge wiring, auto-layout (Grid/Tree), Pull Connected Notes, Fit All,
 * instant inline delete, and Markdown outline export.
 */
export function WarTable() {
  const {
    notes,
    domains,
    maps,
    vaultIndex,
    edgeTypes: EDGE_TYPES,
    edgeTypeMap: EDGE_TYPE_MAP,
    activeMapId,
    setActiveMapId,
    saveMap,
    createMap,
    deleteMap,
    createNote,
    openNote,
    showToast,
  } = useVault();

  const stageRef = useRef(null);
  const [selectedId, setSelectedId] = useState(null);
  const [connectingFrom, setConnectingFrom] = useState(null);
  const [connectType, setConnectType] = useState('supports');
  const [addNoteId, setAddNoteId] = useState('');
  const [dragState, setDragState] = useState(null);

  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);
  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) || maps[0] || null,
    [maps, activeMapId]
  );

  const vp = activeMap?.viewport || { x: 80, y: 70, zoom: 0.92 };
  const mapNodes = useMemo(() => activeMap?.nodes || [], [activeMap]);
  const mapLinks = useMemo(() => activeMap?.links || [], [activeMap]);
  const mapFrames = useMemo(() => activeMap?.frames || [], [activeMap]);

  const patchMap = (updater) => {
    if (!activeMap) return;
    const next = typeof updater === 'function' ? updater(activeMap) : { ...activeMap, ...updater };
    saveMap(next);
  };

  const getWorldCenter = () => {
    const rect = stageRef.current?.getBoundingClientRect() || { width: 1000, height: 600 };
    return {
      x: (rect.width / 2 - vp.x) / vp.zoom - 120,
      y: (rect.height / 2 - vp.y) / vp.zoom - 64,
    };
  };

  const addNoteCard = (noteId) => {
    if (!activeMap || !noteId) return;
    const c = getWorldCenter();
    const jitter = () => Math.round((Math.random() - 0.5) * 60);
    const node = {
      id: createId('wn'),
      kind: 'note',
      noteId,
      x: Math.round(c.x + jitter()),
      y: Math.round(c.y + jitter()),
      width: 240,
      height: 120,
    };
    patchMap((m) => ({ ...m, nodes: [...(m.nodes || []), node] }));
    setSelectedId(node.id);
    setAddNoteId('');
  };

  const addTypedCard = (spec) => {
    if (!activeMap) return;
    const c = getWorldCenter();
    const j = () => Math.round((Math.random() - 0.5) * 44);
    const node = {
      id: createId('wn'),
      kind: spec.id,
      title: spec.defaultTitle,
      body: spec.defaultBody,
      color: spec.color,
      x: Math.round(c.x + j()),
      y: Math.round(c.y + j()),
      width: 244,
      height: 126,
    };
    patchMap((m) => ({ ...m, nodes: [...(m.nodes || []), node] }));
    setSelectedId(node.id);
  };

  const addFrame = () => {
    if (!activeMap) return;
    const c = getWorldCenter();
    const fr = {
      id: createId('fr'),
      label: 'New Group',
      x: Math.round(c.x - 140),
      y: Math.round(c.y - 90),
      width: 520,
      height: 320,
      color: '#7b97ab',
    };
    patchMap((m) => ({ ...m, frames: [...(m.frames || []), fr] }));
  };

  const removeCard = (id) => {
    patchMap((m) => ({
      ...m,
      nodes: (m.nodes || []).filter((n) => n.id !== id),
      links: (m.links || []).filter((l) => l.from !== id && l.to !== id),
    }));
    if (selectedId === id) setSelectedId(null);
    if (connectingFrom === id) setConnectingFrom(null);
  };

  const removeFrame = (id) => {
    patchMap((m) => ({ ...m, frames: (m.frames || []).filter((f) => f.id !== id) }));
    if (selectedId === id) setSelectedId(null);
  };

  const pullConnectedOntoMap = (card) => {
    if (!activeMap || card.kind !== 'note' || !card.noteId) return;
    const existingNoteIds = new Set(mapNodes.filter((n) => n.kind === 'note').map((n) => n.noteId));
    const related = vaultIndex.edges.filter(
      (e) => e.sourceId === card.noteId || e.targetId === card.noteId
    ).slice(0, 6);
    if (!related.length) {
      showToast('No linked notes found for this card yet.');
      return;
    }

    const addedNodes = [];
    const addedLinks = [];
    const cardByNoteId = new Map(mapNodes.filter((n) => n.kind === 'note').map((n) => [n.noteId, n.id]));

    related.forEach((edge, i) => {
      const otherId = edge.sourceId === card.noteId ? edge.targetId : edge.sourceId;
      let targetCardId = cardByNoteId.get(otherId);
      if (!targetCardId && !existingNoteIds.has(otherId) && noteMap.has(otherId)) {
        const angle = (i / Math.max(1, related.length)) * Math.PI * 1.4 - Math.PI * 0.7;
        targetCardId = createId('wn');
        addedNodes.push({
          id: targetCardId,
          kind: 'note',
          noteId: otherId,
          x: Math.round(card.x + Math.cos(angle) * 310),
          y: Math.round(card.y + Math.sin(angle) * 195),
          width: 240,
          height: 120,
        });
        cardByNoteId.set(otherId, targetCardId);
        existingNoteIds.add(otherId);
      }
      if (targetCardId) {
        const fromId = edge.sourceId === card.noteId ? card.id : targetCardId;
        const toId = edge.sourceId === card.noteId ? targetCardId : card.id;
        const dup = mapLinks.some((l) => l.from === fromId && l.to === toId);
        if (!dup) {
          addedLinks.push({ id: createId('wl'), from: fromId, to: toId, type: edge.type || 'links', label: '' });
        }
      }
    });

    if (!addedNodes.length && !addedLinks.length) {
      showToast('All connected notes are already on this Case Map.');
      return;
    }
    patchMap((m) => ({
      ...m,
      nodes: [...(m.nodes || []), ...addedNodes],
      links: [...(m.links || []), ...addedLinks],
    }));
    showToast(`Added ${addedNodes.length} connected note${addedNodes.length === 1 ? '' : 's'} & ${addedLinks.length} link${addedLinks.length === 1 ? '' : 's'}`);
  };

  const autoLayoutGrid = () => {
    if (!mapNodes.length) return;
    const cols = Math.max(2, Math.ceil(Math.sqrt(mapNodes.length)));
    const nextNodes = mapNodes.map((n, i) => ({
      ...n,
      x: (i % cols) * 290 + 60,
      y: Math.floor(i / cols) * 195 + 60,
    }));
    const rect = stageRef.current?.getBoundingClientRect() || { width: 1000, height: 600 };
    const minX = Math.min(...nextNodes.map((n) => n.x));
    const minY = Math.min(...nextNodes.map((n) => n.y));
    const maxX = Math.max(...nextNodes.map((n) => n.x + (n.width || 244)));
    const maxY = Math.max(...nextNodes.map((n) => n.y + (n.height || 140)));
    const bw = Math.max(300, maxX - minX + 120);
    const bh = Math.max(220, maxY - minY + 120);
    const zoom = Math.max(0.35, Math.min(1.1, Math.min(rect.width / bw, rect.height / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    patchMap((m) => ({
      ...m,
      nodes: nextNodes,
      viewport: {
        x: Math.round(rect.width / 2 - cx * zoom),
        y: Math.round(rect.height / 2 - cy * zoom),
        zoom,
      },
    }));
    showToast('Arranged cards in a clean grid');
  };

  const fitAll = (overrideNodes) => {
    const list = overrideNodes || mapNodes;
    if (!list.length) {
      patchMap((m) => ({ ...m, viewport: { x: 80, y: 70, zoom: 0.92 } }));
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect() || { width: 1000, height: 600 };
    const minX = Math.min(...list.map((n) => n.x));
    const minY = Math.min(...list.map((n) => n.y));
    const maxX = Math.max(...list.map((n) => n.x + (n.width || 240)));
    const maxY = Math.max(...list.map((n) => n.y + (n.height || 130)));
    const bw = Math.max(300, maxX - minX + 120);
    const bh = Math.max(220, maxY - minY + 120);
    const zoom = Math.max(0.35, Math.min(1.25, Math.min(rect.width / bw, rect.height / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    patchMap((m) => ({
      ...m,
      viewport: {
        x: Math.round(rect.width / 2 - cx * zoom),
        y: Math.round(rect.height / 2 - cy * zoom),
        zoom,
      },
    }));
  };

  const handleStagePointerDown = (e) => {
    if (e.target !== stageRef.current && !e.target.classList.contains('rk-casemap-svg')) return;
    setSelectedId(null);
    setConnectingFrom(null);
    setDragState({ mode: 'pan', startX: e.clientX, startY: e.clientY, originX: vp.x, originY: vp.y });
  };

  const handleCardPointerDown = (e, item, kind) => {
    e.stopPropagation();
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.closest('button')) return;

    if (kind === 'node' && connectingFrom) {
      if (connectingFrom !== item.id) {
        const exists = mapLinks.some((l) => l.from === connectingFrom && l.to === item.id);
        if (!exists) {
          patchMap((m) => ({
            ...m,
            links: [...(m.links || []), { id: createId('wl'), from: connectingFrom, to: item.id, type: connectType, label: '' }],
          }));
          showToast('Connected cards');
        }
      }
      setConnectingFrom(null);
      return;
    }

    setSelectedId(item.id);
    setDragState({ mode: kind, id: item.id, startX: e.clientX, startY: e.clientY, originX: item.x, originY: item.y });
  };

  const handlePointerMove = (e) => {
    if (!dragState || !activeMap) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (dragState.mode === 'pan') {
      patchMap((m) => ({
        ...m,
        viewport: { ...(m.viewport || vp), x: dragState.originX + dx, y: dragState.originY + dy },
      }));
    } else if (dragState.mode === 'node') {
      patchMap((m) => ({
        ...m,
        nodes: (m.nodes || []).map((n) =>
          n.id === dragState.id ? { ...n, x: Math.round(dragState.originX + dx / vp.zoom), y: Math.round(dragState.originY + dy / vp.zoom) } : n
        ),
      }));
    } else if (dragState.mode === 'frame') {
      patchMap((m) => ({
        ...m,
        frames: (m.frames || []).map((f) =>
          f.id === dragState.id ? { ...f, x: Math.round(dragState.originX + dx / vp.zoom), y: Math.round(dragState.originY + dy / vp.zoom) } : f
        ),
      }));
    }
  };

  const handlePointerUp = () => setDragState(null);

  const handleWheel = (e) => {
    if (!activeMap) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    patchMap((m) => {
      const curVp = m.viewport || vp;
      const nextZoom = Math.max(0.3, Math.min(2.0, (curVp.zoom ?? 0.92) * factor));
      return { ...m, viewport: { ...curVp, zoom: nextZoom } };
    });
  };

  const exportMapToNote = async () => {
    if (!activeMap) return;
    const orderedNodes = [...mapNodes].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [
      `# ${activeMap.title}`,
      '',
      `> Exported from Case Map (${orderedNodes.length} cards, ${mapLinks.length} connections).`,
      '',
    ];
    for (const fr of mapFrames) {
      const inside = orderedNodes.filter(
        (n) => n.x + 20 >= fr.x && n.x + 20 <= fr.x + fr.width && n.y + 20 >= fr.y && n.y + 20 <= fr.y + fr.height
      );
      lines.push(`## ${fr.label}`);
      if (!inside.length) lines.push('- *(empty group)*');
      for (const n of inside) {
        if (n.kind === 'note') {
          const target = noteMap.get(n.noteId);
          lines.push(`- [[${target?.title || 'Missing Note'}]]`);
        } else {
          lines.push(`- **${n.title}:** ${n.body}`);
        }
      }
      lines.push('');
    }
    const groupedIds = new Set(
      orderedNodes.filter((n) => mapFrames.some((f) => n.x + 20 >= f.x && n.x + 20 <= f.x + f.width && n.y + 20 >= f.y && n.y + 20 <= f.y + f.height)).map((n) => n.id)
    );
    const ungrouped = orderedNodes.filter((n) => !groupedIds.has(n.id));
    if (ungrouped.length) {
      lines.push('## Cards');
      for (const n of ungrouped) {
        if (n.kind === 'note') {
          const target = noteMap.get(n.noteId);
          lines.push(`- [[${target?.title || 'Missing Note'}]]`);
        } else {
          lines.push(`- **${n.title}:** ${n.body}`);
        }
      }
      lines.push('');
    }
    if (mapLinks.length) {
      lines.push('## Argument Flow');
      const cardLabel = (id) => {
        const cn = mapNodes.find((n) => n.id === id);
        if (!cn) return 'Unknown';
        return cn.kind === 'note' ? `[[${noteMap.get(cn.noteId)?.title || 'Note'}]]` : cn.title;
      };
      for (const l of mapLinks) {
        const meta = EDGE_TYPE_MAP[l.type] || EDGE_TYPE_MAP.links;
        lines.push(`- ${cardLabel(l.from)} *${meta.verb}* ${cardLabel(l.to)}`);
      }
    }

    const created = await createNote({
      title: `${activeMap.title} — Outline`,
      domainId: domains[0]?.id,
      maturity: 'tome',
      tags: ['case-map', 'outline'],
      content: lines.join('\n'),
    });
    showToast(`Exported outline to «${created.title}»`);
    openNote(created.id);
  };

  const nodeById = useMemo(() => new Map(mapNodes.map((n) => [n.id, n])), [mapNodes]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      {/* Clean Modern Case Map Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          padding: '8px 14px',
          borderBottom: '1px solid var(--border-hairline)',
          background: 'rgba(13, 14, 18, 0.92)',
          zIndex: 5,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <select
            aria-label="Active Case Map"
            value={activeMap?.id || ''}
            onChange={(e) => setActiveMapId(e.target.value)}
            style={{ fontSize: 12.5, padding: '4px 8px', maxWidth: 190 }}
          >
            {maps.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
          <button
            type="button"
            className="rk-btn"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            onClick={() => createMap(`Case Map ${maps.length + 1}`)}
          >
            <Plus size={13} /> New
          </button>
          {maps.length > 1 && activeMap && (
            <button
              type="button"
              className="rk-btn-icon"
              title="Delete current map"
              style={{ width: 28, height: 28, color: '#df8078' }}
              onClick={() => deleteMap(activeMap.id)}
            >
              <Trash2 size={13.5} />
            </button>
          )}

          <div style={{ width: 1, height: 20, background: 'var(--border-hairline)', margin: '0 2px' }} />

          <select
            aria-label="Add note to Case Map"
            value={addNoteId}
            onChange={(e) => addNoteCard(e.target.value)}
            style={{ fontSize: 12, padding: '4px 8px', maxWidth: 175 }}
          >
            <option value="">+ Add Note…</option>
            {notes.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}
          </select>

          {CARD_KINDS.map((spec) => {
            const Icon = spec.icon;
            return (
              <button
                key={spec.id}
                type="button"
                className="rk-btn"
                style={{ padding: '4px 9px', fontSize: 11.5, borderColor: `${spec.color}44`, color: spec.color }}
                onClick={() => addTypedCard(spec)}
              >
                <Icon size={12.5} /> {spec.label}
              </button>
            );
          })}

          <button type="button" className="rk-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={addFrame}>
            <Frame size={12.5} /> Group
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <select
            aria-label="Connection type"
            value={connectType}
            onChange={(e) => setConnectType(e.target.value)}
            style={{ fontSize: 11.5, padding: '4px 7px' }}
            title="Default relation type when wiring cards"
          >
            {EDGE_TYPES.map((et) => <option key={et.id} value={et.id}>Link: {et.label}</option>)}
          </select>
          <button type="button" className="rk-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} title="Auto-arrange cards into a clean grid" onClick={autoLayoutGrid}>
            <Grid2x2 size={13} /> Grid
          </button>
          <button type="button" className="rk-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} title="Fit all cards in view" onClick={() => fitAll()}>
            <Maximize2 size={12.5} /> Fit
          </button>
          <button type="button" className="rk-btn-icon" style={{ width: 28, height: 28 }} onClick={() => patchMap((m) => ({ ...m, viewport: { ...vp, zoom: Math.min(2, vp.zoom * 1.15) } }))}>
            <ZoomIn size={13.5} />
          </button>
          <button type="button" className="rk-btn-icon" style={{ width: 28, height: 28 }} onClick={() => patchMap((m) => ({ ...m, viewport: { ...vp, zoom: Math.max(0.3, vp.zoom / 1.15) } }))}>
            <ZoomOut size={13.5} />
          </button>
          <button type="button" className="rk-btn rk-btn-bronze" style={{ padding: '4px 10px', fontSize: 11.5 }} onClick={exportMapToNote}>
            <FileOutput size={13} /> Export Outline
          </button>
        </div>
      </div>

      {/* Infinite Crisp Dot-Grid Canvas */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          cursor: connectingFrom ? 'crosshair' : dragState?.mode === 'pan' ? 'grabbing' : 'grab',
          backgroundColor: '#0b0d14',
          backgroundImage: 'radial-gradient(rgba(190, 204, 224, 0.14) 1px, transparent 1px)',
          backgroundSize: `${Math.max(14, Math.round(28 * vp.zoom))}px ${Math.max(14, Math.round(28 * vp.zoom))}px`,
          backgroundPosition: `${vp.x}px ${vp.y}px`,
        }}
      >
        {connectingFrom && (
          <div
            className="rk-hud-panel"
            style={{
              position: 'absolute',
              top: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '5px 14px',
              fontSize: 12,
              color: 'var(--bronze-light)',
              zIndex: 12,
            }}
          >
            Click another card to connect ({EDGE_TYPE_MAP[connectType]?.label}) · Esc or click canvas to cancel
          </div>
        )}

        {mapNodes.length === 0 && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', maxWidth: 380 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>Clean Case Map Canvas</div>
              <div style={{ fontSize: 13 }}>
                Add <strong>Notes</strong>, <strong>Claims</strong>, <strong>Authorities</strong>, <strong>Rebuttals</strong>, or <strong>Evidence</strong> cards above. Click the link icon on any card to wire your argument visually.
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})`,
            transformOrigin: '0 0',
            width: 0,
            height: 0,
          }}
        >
          {/* Group Zone Frames */}
          {mapFrames.map((fr) => (
            <div
              key={fr.id}
              onPointerDown={(e) => handleCardPointerDown(e, fr, 'frame')}
              style={{
                position: 'absolute',
                left: fr.x,
                top: fr.y,
                width: fr.width,
                height: fr.height,
                borderRadius: 12,
                border: `1.5px dashed ${selectedId === fr.id ? '#e0bb80' : `${fr.color || '#7b97ab'}55`}`,
                background: 'rgba(20, 24, 34, 0.34)',
                padding: '8px 12px',
                cursor: 'move',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <input
                  type="text"
                  value={fr.label || ''}
                  onChange={(e) => patchMap((m) => ({ ...m, frames: (m.frames || []).map((x) => (x.id === fr.id ? { ...x, label: e.target.value } : x)) }))}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: fr.color || '#9cb2ca',
                    fontSize: 11.5,
                    fontWeight: 600,
                    letterSpacing: '0.09em',
                    textTransform: 'uppercase',
                    padding: 0,
                  }}
                />
                <button
                  type="button"
                  onClick={() => removeFrame(fr.id)}
                  title="Delete group"
                  style={{ color: 'var(--text-faint)', padding: 2 }}
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          ))}

          {/* Typed SVG Relationship Connectors */}
          <svg
            className="rk-casemap-svg"
            style={{ position: 'absolute', left: -4000, top: -4000, width: 8000, height: 8000, overflow: 'visible', pointerEvents: 'none' }}
          >
            <g transform="translate(4000,4000)">
              {mapLinks.map((l) => {
                const a = nodeById.get(l.from);
                const b = nodeById.get(l.to);
                if (!a || !b) return null;
                const ax = a.x + (a.width || 240) / 2;
                const ay = a.y + (a.height || 120) / 2;
                const bx = b.x + (b.width || 240) / 2;
                const by = b.y + (b.height || 120) / 2;
                const mx = (ax + bx) / 2;
                const my = (ay + by) / 2 - 22;
                const meta = EDGE_TYPE_MAP[l.type] || EDGE_TYPE_MAP.links;
                return (
                  <g key={l.id}>
                    <path
                      d={`M ${ax} ${ay} Q ${mx} ${my} ${bx} ${by}`}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth={2}
                      strokeDasharray={meta.dash?.join(' ') || undefined}
                      opacity={0.82}
                    />
                    <g
                      transform={`translate(${(ax + 2 * mx + bx) / 4}, ${(ay + 2 * my + by) / 4})`}
                      style={{ cursor: 'pointer', pointerEvents: 'auto' }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        if (ev.shiftKey) {
                          patchMap((m) => ({ ...m, links: (m.links || []).filter((x) => x.id !== l.id) }));
                          return;
                        }
                        if (!EDGE_TYPES.length) return;
                        const idx = EDGE_TYPES.findIndex((t) => t.id === l.type);
                        const nextType = EDGE_TYPES[(idx + 1) % EDGE_TYPES.length].id;
                        patchMap((m) => ({ ...m, links: (m.links || []).map((x) => (x.id === l.id ? { ...x, type: nextType } : x)) }));
                      }}
                    >
                      <rect x={-38} y={-10} width={76} height={20} rx={10} fill="#10131b" stroke={`${meta.color}aa`} strokeWidth={1} />
                      <text textAnchor="middle" dominantBaseline="middle" fill={meta.color} fontSize={9.5} fontWeight={600}>
                        {meta.label}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Clean Modern Cards */}
          {mapNodes.map((n) => {
            const isSel = selectedId === n.id;
            const isNote = n.kind === 'note';
            const note = isNote ? noteMap.get(n.noteId) : null;
            const dom = note ? domainMap.get(note.domainId) : null;
            const accent = isNote ? dom?.color || '#c89b5a' : n.color || '#7b97ab';
            const kindLabel = isNote ? (dom?.name || 'Note') : (n.kind || 'claim').toUpperCase();

            return (
              <div
                key={n.id}
                onPointerDown={(e) => handleCardPointerDown(e, n, 'node')}
                onDoubleClick={() => isNote && note && openNote(note.id)}
                style={{
                  position: 'absolute',
                  left: n.x,
                  top: n.y,
                  width: n.width || 244,
                  minHeight: 112,
                  borderRadius: 10,
                  background: '#141720',
                  border: `1px solid ${isSel || connectingFrom === n.id ? accent : 'rgba(255,255,255,0.1)'}`,
                  borderTop: `3px solid ${accent}`,
                  boxShadow: isSel ? `0 12px 30px rgba(0,0,0,0.55), 0 0 0 1px ${accent}55` : '0 8px 20px rgba(0,0,0,0.42)',
                  padding: '9px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  cursor: connectingFrom ? 'crosshair' : 'move',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 9.5, fontWeight: 600, letterSpacing: '0.09em', textTransform: 'uppercase', color: accent }}>
                    {kindLabel}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    {isNote && (
                      <button
                        type="button"
                        title="Pull connected notes onto canvas"
                        onClick={() => pullConnectedOntoMap(n)}
                        style={{ padding: 3, color: 'var(--text-muted)', borderRadius: 4 }}
                      >
                        <Network size={12.5} />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Wire link to another card"
                      onClick={() => setConnectingFrom(connectingFrom === n.id ? null : n.id)}
                      style={{ padding: 3, color: connectingFrom === n.id ? '#f6d388' : 'var(--text-muted)', borderRadius: 4 }}
                    >
                      <Link2 size={12.5} />
                    </button>
                    {isNote && note && (
                      <button
                        type="button"
                        title="Open in Notes Editor"
                        onClick={() => openNote(note.id)}
                        style={{ padding: 3, color: 'var(--text-muted)', borderRadius: 4 }}
                      >
                        <BookOpen size={12.5} />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Delete card"
                      onClick={() => removeCard(n.id)}
                      style={{ padding: 3, color: '#df8078', borderRadius: 4 }}
                    >
                      <Trash2 size={12.5} />
                    </button>
                  </div>
                </div>

                {isNote ? (
                  <>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: '#f2ece1', lineHeight: 1.3 }}>
                      {note?.title || 'Missing Note'}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                      {stripMarkdownExcerpt(note?.content || '', 95) || 'Double-click to edit note…'}
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      value={n.title || ''}
                      onChange={(e) => patchMap((m) => ({ ...m, nodes: m.nodes.map((x) => (x.id === n.id ? { ...x, title: e.target.value } : x)) }))}
                      style={{ background: 'transparent', border: 'none', padding: 0, fontSize: 13.5, fontWeight: 600, color: '#f2ece1' }}
                    />
                    <textarea
                      value={n.body || ''}
                      rows={3}
                      onChange={(e) => patchMap((m) => ({ ...m, nodes: m.nodes.map((x) => (x.id === n.id ? { ...x, body: e.target.value } : x)) }))}
                      style={{ background: 'rgba(0,0,0,0.22)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6, padding: '5px 7px', fontSize: 11.5, color: 'var(--text-secondary)', resize: 'vertical', lineHeight: 1.4 }}
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div
          className="rk-hud-panel"
          style={{ position: 'absolute', bottom: 12, right: 14, padding: '4px 10px', fontSize: 10.5, color: 'var(--text-muted)' }}
        >
          Click link label to cycle type · Shift+Click to delete link · Scroll to zoom
        </div>
      </div>
    </div>
  );
}
