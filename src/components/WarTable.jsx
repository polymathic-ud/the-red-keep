import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileOutput,
  Frame,
  Link2,
  Plus,
  RotateCcw,
  Scale,
  StickyNote,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createId, EDGE_TYPE_MAP, EDGE_TYPES, stripMarkdownExcerpt } from '../db/schema';
import { useVault } from '../state/VaultContext';

/**
 * The War Table — Infinite pan/zoom spatial argument & evidence map over carved
 * smoked-slate & bronze. Place Vault Scrolls, Claims, Legal/Research Authorities,
 * and Region frames; connect with typed edges; compile straight to a Scroll.
 */
export function WarTable() {
  const {
    notes,
    domains,
    maps,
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

  const vp = activeMap?.viewport || { x: 80, y: 50, zoom: 0.92 };

  const patchMap = (updater) => {
    if (!activeMap) return;
    const next = typeof updater === 'function' ? updater(activeMap) : { ...activeMap, ...updater };
    saveMap(next);
  };

  const getWorldCenter = () => {
    const rect = stageRef.current?.getBoundingClientRect() || { width: 1000, height: 600 };
    return {
      x: (rect.width / 2 - vp.x) / vp.zoom - 105,
      y: (rect.height / 2 - vp.y) / vp.zoom - 56,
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
      width: 210,
      height: 112,
    };
    patchMap((m) => ({ ...m, nodes: [...(m.nodes || []), node] }));
    setSelectedId(node.id);
    setAddNoteId('');
  };

  const addClaimCard = () => {
    if (!activeMap) return;
    const c = getWorldCenter();
    const node = {
      id: createId('wn'),
      kind: 'claim',
      title: 'Claim / Contention',
      body: 'Write a crisp argument, rebuttal, or testable hypothesis…',
      color: '#c95c48',
      x: Math.round(c.x),
      y: Math.round(c.y),
      width: 220,
      height: 112,
    };
    patchMap((m) => ({ ...m, nodes: [...(m.nodes || []), node] }));
    setSelectedId(node.id);
  };

  const addAuthorityCard = () => {
    if (!activeMap) return;
    const c = getWorldCenter();
    const node = {
      id: createId('wn'),
      kind: 'claim',
      title: '§ Authority / Citation',
      body: 'Case, statute, treaty article, or empirical study + pinpoint page…',
      color: '#e0bb80',
      x: Math.round(c.x + 24),
      y: Math.round(c.y + 18),
      width: 228,
      height: 112,
    };
    patchMap((m) => ({ ...m, nodes: [...(m.nodes || []), node] }));
    setSelectedId(node.id);
  };

  const addFrame = () => {
    if (!activeMap) return;
    const c = getWorldCenter();
    const fr = {
      id: createId('fr'),
      label: 'New Region',
      x: Math.round(c.x - 100),
      y: Math.round(c.y - 70),
      width: 420,
      height: 280,
      color: '#c89b5a',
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

  const handleStagePointerDown = (e) => {
    if (e.target !== stageRef.current && !e.target.classList.contains('rk-wartable-svg')) return;
    setSelectedId(null);
    setConnectingFrom(null);
    setDragState({
      mode: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      originX: vp.x,
      originY: vp.y,
    });
  };

  const handleCardPointerDown = (e, item, kind) => {
    e.stopPropagation();
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.closest('button')) return;

    if (kind === 'node' && connectingFrom) {
      if (connectingFrom !== item.id) {
        const exists = (activeMap.links || []).some((l) => l.from === connectingFrom && l.to === item.id);
        if (!exists) {
          patchMap((m) => ({
            ...m,
            links: [...(m.links || []), { id: createId('wl'), from: connectingFrom, to: item.id, type: connectType, label: '' }],
          }));
          showToast('Linked cards on War Table');
        }
      }
      setConnectingFrom(null);
      return;
    }

    setSelectedId(item.id);
    setDragState({
      mode: kind,
      id: item.id,
      startX: e.clientX,
      startY: e.clientY,
      originX: item.x,
      originY: item.y,
    });
  };

  const handlePointerMove = (e) => {
    if (!dragState || !activeMap) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (dragState.mode === 'pan') {
      patchMap((m) => ({ ...m, viewport: { ...vp, x: dragState.originX + dx, y: dragState.originY + dy } }));
    } else if (dragState.mode === 'node') {
      patchMap((m) => ({
        ...m,
        nodes: m.nodes.map((n) =>
          n.id === dragState.id ? { ...n, x: Math.round(dragState.originX + dx / vp.zoom), y: Math.round(dragState.originY + dy / vp.zoom) } : n
        ),
      }));
    } else if (dragState.mode === 'frame') {
      patchMap((m) => ({
        ...m,
        frames: m.frames.map((f) =>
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
    const nextZoom = Math.max(0.35, Math.min(2.0, vp.zoom * factor));
    patchMap((m) => ({ ...m, viewport: { ...vp, zoom: nextZoom } }));
  };

  const compileMapToScroll = async () => {
    if (!activeMap) return;
    const orderedNodes = [...(activeMap.nodes || [])].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [
      `# ${activeMap.title}`,
      '',
      `> Compiled from the War Table (${orderedNodes.length} cards, ${(activeMap.links || []).length} connections).`,
      '',
    ];

    for (const frame of activeMap.frames || []) {
      const inside = orderedNodes.filter(
        (n) => n.x + 20 >= frame.x && n.x + 20 <= frame.x + frame.width && n.y + 20 >= frame.y && n.y + 20 <= frame.y + frame.height
      );
      lines.push(`## ${frame.label}`);
      if (!inside.length) lines.push('- *(empty region)*');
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

    if ((activeMap.links || []).length) {
      lines.push('## Mapped Relationships');
      for (const l of activeMap.links) {
        const a = activeMap.nodes.find((n) => n.id === l.from);
        const b = activeMap.nodes.find((n) => n.id === l.to);
        if (!a || !b) continue;
        const labelA = a.kind === 'note' ? `[[${noteMap.get(a.noteId)?.title || 'Note'}]]` : `**${a.title}**`;
        const labelB = b.kind === 'note' ? `[[${noteMap.get(b.noteId)?.title || 'Note'}]]` : `**${b.title}**`;
        const meta = EDGE_TYPE_MAP[l.type] || EDGE_TYPE_MAP.links;
        lines.push(`- ${labelA} *${meta.verb}* ${labelB}`);
      }
    }

    await createNote({
      title: `${activeMap.title} — Synthesis`,
      domainId: domains[0]?.id,
      maturity: 'tome',
      tags: ['war-table', 'synthesis'],
      content: lines.join('\n'),
    });
    showToast('Compiled War Table into a new Scroll');
  };

  if (!activeMap) {
    return (
      <div className="rk-wartable-stage" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="rk-hud-panel rk-empty" style={{ padding: 36 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>No War Maps Yet</div>
          <button type="button" className="rk-btn rk-btn-primary" onClick={() => createMap('Grand Campaign Map')}>
            <Plus size={14} /> Lay New War Map
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className={`rk-wartable-stage ${dragState?.mode === 'pan' ? 'panning' : ''}`}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
    >
      {/* Floating Toolbar */}
      <div className="rk-wartable-toolbar">
        <div className="rk-hud-panel" style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 6px', flexShrink: 0 }}>
          <select
            value={activeMap.id}
            onChange={(e) => setActiveMapId(e.target.value)}
            style={{ fontSize: 11.5, padding: '3.5px 6px', fontFamily: 'var(--font-display)', letterSpacing: '0.03em', maxWidth: 185 }}
          >
            {maps.map((m) => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
          <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="New War Map" onClick={() => createMap(`Campaign ${maps.length + 1}`)}>
            <Plus size={13.5} />
          </button>
          {maps.length > 1 && (
            <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25, color: '#c46c64' }} title="Delete map" onClick={() => deleteMap(activeMap.id)}>
              <Trash2 size={13} />
            </button>
          )}
        </div>

        <div className="rk-hud-panel" style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 7px', flexWrap: 'nowrap', overflowX: 'auto' }}>
          <select
            value={addNoteId}
            onChange={(e) => addNoteCard(e.target.value)}
            style={{ fontSize: 11.5, padding: '3.5px 6px', maxWidth: 145 }}
          >
            <option value="">+ Pin Scroll…</option>
            {notes.map((n) => (
              <option key={n.id} value={n.id}>{n.title}</option>
            ))}
          </select>
          <button type="button" className="rk-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={addClaimCard}>
            <StickyNote size={12.5} /> Claim
          </button>
          <button type="button" className="rk-btn" style={{ padding: '4px 8px', fontSize: 11.5, color: 'var(--bronze-light)' }} title="Add case, statute, treaty, or research citation card" onClick={addAuthorityCard}>
            <Scale size={12.5} /> Authority
          </button>
          <button type="button" className="rk-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={addFrame}>
            <Frame size={12.5} /> Region
          </button>
          <select
            value={connectType}
            onChange={(e) => setConnectType(e.target.value)}
            title="Connector relation type"
            style={{ fontSize: 11, padding: '3.5px 5px' }}
          >
            {EDGE_TYPES.filter((t) => t.id !== 'links').map((t) => (
              <option key={t.id} value={t.id}>Edge: {t.label}</option>
            ))}
          </select>
          <button type="button" className="rk-btn rk-btn-bronze" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={compileMapToScroll}>
            <FileOutput size={12.5} /> Compile
          </button>
          <div style={{ display: 'flex', alignItems: 'center', borderLeft: '1px solid var(--border-hairline)', paddingLeft: 4 }}>
            <button type="button" className="rk-btn-icon" style={{ width: 24, height: 24 }} title="Zoom in" onClick={() => patchMap((m) => ({ ...m, viewport: { ...vp, zoom: Math.min(2, vp.zoom * 1.15) } }))}>
              <ZoomIn size={12.5} />
            </button>
            <button type="button" className="rk-btn-icon" style={{ width: 24, height: 24 }} title="Zoom out" onClick={() => patchMap((m) => ({ ...m, viewport: { ...vp, zoom: Math.max(0.35, vp.zoom / 1.15) } }))}>
              <ZoomOut size={12.5} />
            </button>
            <button type="button" className="rk-btn-icon" style={{ width: 24, height: 24 }} title="Fit map to view" onClick={() => patchMap((m) => ({ ...m, viewport: { x: 46, y: 18, zoom: 0.78 } }))}>
              <RotateCcw size={12} />
            </button>
          </div>
        </div>
      </div>

      {connectingFrom && (
        <div
          className="rk-hud-panel"
          style={{ position: 'absolute', bottom: 18, left: '50%', transform: 'translateX(-50%)', padding: '7px 14px', fontSize: 12, color: 'var(--bronze-light)', zIndex: 14, display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <span>Click any target card to forge a <strong>{EDGE_TYPE_MAP[connectType]?.label}</strong> edge</span>
          <button type="button" onClick={() => setConnectingFrom(null)}><X size={13} /></button>
        </div>
      )}

      {/* Transformed Infinite World Layer */}
      <div
        className="rk-wartable-world"
        style={{ transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` }}
      >
        {/* Frames */}
        {(activeMap.frames || []).map((frame) => (
          <div
            key={frame.id}
            className="rk-wartable-frame"
            style={{
              left: frame.x,
              top: frame.y,
              width: frame.width,
              height: frame.height,
              borderColor: `${frame.color || '#c89b5a'}55`,
            }}
            onPointerDown={(e) => handleCardPointerDown(e, frame, 'frame')}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px' }}>
              <input
                type="text"
                value={frame.label}
                onChange={(e) =>
                  patchMap((m) => ({
                    ...m,
                    frames: m.frames.map((f) => (f.id === frame.id ? { ...f, label: e.target.value } : f)),
                  }))
                }
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  fontFamily: 'var(--font-display)',
                  fontSize: 11.5,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: frame.color || 'var(--bronze)',
                }}
              />
              <button
                type="button"
                style={{ color: 'var(--text-faint)' }}
                onClick={() => patchMap((m) => ({ ...m, frames: m.frames.filter((f) => f.id !== frame.id) }))}
              >
                <X size={12} />
              </button>
            </div>
          </div>
        ))}

        {/* SVG Bezier Connectors */}
        <svg
          className="rk-wartable-svg"
          width="3200"
          height="2400"
          style={{ position: 'absolute', left: -800, top: -600, pointerEvents: 'none', overflow: 'visible' }}
        >
          <g transform="translate(800, 600)">
            {(activeMap.links || []).map((link) => {
              const a = (activeMap.nodes || []).find((n) => n.id === link.from);
              const b = (activeMap.nodes || []).find((n) => n.id === link.to);
              if (!a || !b) return null;
              const ax = a.x + (a.width || 200) / 2;
              const ay = a.y + (a.height || 100) / 2;
              const bx = b.x + (b.width || 200) / 2;
              const by = b.y + (b.height || 100) / 2;
              const mx = (ax + bx) / 2;
              const my = (ay + by) / 2;
              const meta = EDGE_TYPE_MAP[link.type] || EDGE_TYPE_MAP.links;
              const pathD = `M ${ax} ${ay} Q ${mx} ${my - 24} ${bx} ${by}`;
              return (
                <g key={link.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={meta.color}
                    strokeWidth="1.8"
                    strokeDasharray={meta.dash?.join(' ') || undefined}
                    opacity="0.72"
                  />
                  <g
                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.shiftKey) {
                        patchMap((m) => ({ ...m, links: m.links.filter((l) => l.id !== link.id) }));
                        showToast('Removed connector');
                        return;
                      }
                      const types = EDGE_TYPES.filter((t) => t.id !== 'links').map((t) => t.id);
                      const nextType = types[(types.indexOf(link.type) + 1) % types.length];
                      patchMap((m) => ({
                        ...m,
                        links: m.links.map((l) => (l.id === link.id ? { ...l, type: nextType, label: '' } : l)),
                      }));
                    }}
                  >
                    <title>Click to cycle relation type · Shift+Click to remove</title>
                    <rect
                      x={mx - 38}
                      y={my - 20}
                      width="76"
                      height="17"
                      rx="4"
                      fill="#14100e"
                      stroke={`${meta.color}88`}
                      strokeWidth="0.9"
                    />
                    <text
                      x={mx}
                      y={my - 9}
                      textAnchor="middle"
                      fill={meta.color}
                      fontSize="9.5"
                      fontFamily="Inter, sans-serif"
                      fontWeight="500"
                    >
                      {link.label || meta.label}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Cards */}
        {(activeMap.nodes || []).map((node) => {
          const isSelected = selectedId === node.id;
          const isSource = connectingFrom === node.id;
          if (node.kind === 'note') {
            const target = noteMap.get(node.noteId);
            const dom = target ? domainMap.get(target.domainId) : null;
            return (
              <div
                key={node.id}
                className={`rk-wartable-card ${isSelected ? 'selected' : ''} ${isSource ? 'connecting-source' : ''}`}
                style={{ left: node.x, top: node.y, width: node.width || 210 }}
                onPointerDown={(e) => handleCardPointerDown(e, node, 'node')}
                onDoubleClick={() => target && openNote(target.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span className="rk-domain-dot" style={{ background: dom?.color || 'var(--bronze)', width: 6, height: 6 }} />
                    <span style={{ fontSize: 9.5, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      {dom?.name || 'Scroll'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button type="button" className="rk-btn-icon" style={{ width: 20, height: 20 }} title="Connect to another card" onClick={() => setConnectingFrom(node.id)}>
                      <Link2 size={11} />
                    </button>
                    {target && (
                      <button type="button" className="rk-btn-icon" style={{ width: 20, height: 20 }} title="Open in Codex" onClick={() => openNote(target.id)}>
                        <BookOpen size={11} />
                      </button>
                    )}
                    <button type="button" className="rk-btn-icon" style={{ width: 20, height: 20 }} title="Remove from table" onClick={() => removeCard(node.id)}>
                      <X size={11} />
                    </button>
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.25 }}>
                  {target?.title || 'Missing Scroll'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {stripMarkdownExcerpt(target?.content, 110)}
                </div>
              </div>
            );
          }

          return (
            <div
              key={node.id}
              className={`rk-wartable-card ${isSelected ? 'selected' : ''} ${isSource ? 'connecting-source' : ''}`}
              style={{ left: node.x, top: node.y, width: node.width || 215, borderTop: `2px solid ${node.color || '#c89b5a'}` }}
              onPointerDown={(e) => handleCardPointerDown(e, node, 'node')}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <input
                  type="text"
                  value={node.title}
                  onChange={(e) =>
                    patchMap((m) => ({
                      ...m,
                      nodes: m.nodes.map((n) => (n.id === node.id ? { ...n, title: e.target.value } : n)),
                    }))
                  }
                  style={{ background: 'transparent', border: 'none', padding: 0, fontSize: 11.5, fontWeight: 600, color: node.color || 'var(--bronze-light)', width: '75%' }}
                />
                <div style={{ display: 'flex', gap: 2 }}>
                  <button type="button" className="rk-btn-icon" style={{ width: 20, height: 20 }} title="Connect card" onClick={() => setConnectingFrom(node.id)}>
                    <Link2 size={11} />
                  </button>
                  <button type="button" className="rk-btn-icon" style={{ width: 20, height: 20 }} title="Remove card" onClick={() => removeCard(node.id)}>
                    <X size={11} />
                  </button>
                </div>
              </div>
              <textarea
                value={node.body}
                rows={3}
                onChange={(e) =>
                  patchMap((m) => ({
                    ...m,
                    nodes: m.nodes.map((n) => (n.id === node.id ? { ...n, body: e.target.value } : n)),
                  }))
                }
                style={{ width: '100%', background: 'transparent', border: 'none', padding: 0, fontSize: 12, color: 'var(--text-primary)', resize: 'none', lineHeight: 1.4 }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
