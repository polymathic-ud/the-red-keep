import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  GitBranch,
  Maximize2,
  MessageSquareText,
  Network,
  Orbit,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { findRelatedNotes, findShortestPath } from '../engine/cognitive';
import { MarkdownView } from '../engine/markdown';
import { useVault } from '../state/VaultContext';
import { ThroneHall3D } from './ThroneHall3D';

/**
 * Centerpiece Red Keep Throne Room (3D) & Celestial 2D Knowledge Graph.
 * Both modes auto-expand for thousands of sources and pull your selected
 * relationship thread into a wide, readable focal arc while fading unrelated notes.
 */
export function ThroneHall() {
  const {
    notes,
    domains,
    vaultIndex,
    maturityStages: MATURITY_STAGES,
    maturityMap: MATURITY_MAP,
    edgeTypeMap: EDGE_TYPE_MAP,
    domainFilter,
    areaFilter,
    tagFilter,
    openNote,
    openOrForgeByTitle,
    deleteNote,
    createCouncilSession,
    autoWeaveVault,
    autoWeaveNote,
    setTagFilter,
    showToast,
  } = useVault();

  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const [viewDim, setViewDim] = useState('3d'); // 3d | 2d
  const [cameraPreset, setCameraPreset] = useState(null);
  const [autoDrift, setAutoDrift] = useState(true);
  const [layoutMode, setLayoutMode] = useState('radial'); // radial | force | tiers
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [edgeTypeFilter, setEdgeTypeFilter] = useState('all'); // all | tension | typed
  const [showLabels, setShowLabels] = useState(false);
  const [showNodes, setShowNodes] = useState(true);
  const [threadDepth, setThreadDepth] = useState(1);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgeA, setBridgeA] = useState('');
  const [bridgeB, setBridgeB] = useState('');

  const handleWebGLFallback = useCallback(() => setViewDim('2d'), []);

  // Camera & physics refs (kept mutable for silky 60fps animation)
  const camRef = useRef({ x: 0, y: 0, zoom: 1 });
  const simRef = useRef({ nodes: [], nodeById: new Map(), draggedId: null, panning: false, lastMouse: null, energy: 1 });
  const sizeRef = useRef({ w: 1200, h: 720, dpr: 1 });

  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const visibleNotes = useMemo(() => {
    return notes.filter((n) => {
      if (domainFilter && n.domainId !== domainFilter) return false;
      if (areaFilter && (n.area || '') !== areaFilter) return false;
      if (tagFilter) {
        const hasTag = (n.tags || []).some((t) => String(t || '').toLowerCase() === tagFilter.toLowerCase()) ||
          String(n.content || '').toLowerCase().includes(`#${tagFilter.toLowerCase()}`);
        if (!hasTag) return false;
      }
      return true;
    });
  }, [notes, domainFilter, areaFilter, tagFilter]);

  const visibleIdSet = useMemo(() => new Set(visibleNotes.map((n) => n.id)), [visibleNotes]);

  const visibleEdges = useMemo(() => {
    return vaultIndex.edges.filter((e) => {
      if (!visibleIdSet.has(e.sourceId) || !visibleIdSet.has(e.targetId)) return false;
      if (edgeTypeFilter === 'tension') return e.type === 'contradicts' || e.type === 'questions';
      if (edgeTypeFilter === 'typed') return !e.implicit;
      return true;
    });
  }, [vaultIndex.edges, visibleIdSet, edgeTypeFilter]);

  // Shortest conceptual bridge (BFS)
  const bridgePath = useMemo(() => {
    if (!bridgeA || !bridgeB || bridgeA === bridgeB) return null;
    return findShortestPath(bridgeA, bridgeB, vaultIndex);
  }, [bridgeA, bridgeB, vaultIndex]);

  const bridgeSet = useMemo(() => new Set(bridgePath || []), [bridgePath]);
  const bridgeEdgeSet = useMemo(() => {
    const s = new Set();
    if (!bridgePath) return s;
    for (let i = 0; i < bridgePath.length - 1; i++) {
      s.add(`${bridgePath[i]}|${bridgePath[i + 1]}`);
      s.add(`${bridgePath[i + 1]}|${bridgePath[i]}`);
    }
    return s;
  }, [bridgePath]);

  // Initialize / recompute node layout positions when notes or layout mode change
  useEffect(() => {
    const existing = simRef.current.nodeById;
    const domGroups = new Map();
    for (const d of domains) domGroups.set(d.id, []);
    for (const n of visibleNotes) {
      if (!domGroups.has(n.domainId)) domGroups.set(n.domainId, []);
      domGroups.get(n.domainId).push(n);
    }

    const tierGroups = new Map(MATURITY_STAGES.map((m) => [m.id, []]));
    for (const n of visibleNotes) {
      (tierGroups.get(n.maturity) || tierGroups.get('whisper')).push(n);
    }

    const newNodes = visibleNotes.map((note, idx) => {
      const prev = existing.get(note.id);
      const cent = vaultIndex.centrality.get(note.id) || 0.2;
      const deg = vaultIndex.undirMap.get(note.id)?.size || 0;
      const radius = 6 + Math.min(11, cent * 8 + deg * 0.55);

      let tx = 0;
      let ty = 0;

      if (layoutMode === 'radial') {
        const rawIdx = domains.findIndex((d) => d.id === note.domainId);
        const domIdx = rawIdx >= 0 ? rawIdx : 0;
        const domCount = Math.max(1, domains.length);
        const angleDeg = (domIdx / domCount) * 360 - 90;
        const baseRad = (angleDeg * Math.PI) / 180;
        const members = domGroups.get(rawIdx >= 0 ? note.domainId : domains[0]?.id) || [note];
        const pos = Math.max(0, members.indexOf(note));
        const count = Math.max(1, members.length);

        const sectorRad = (Math.PI * 2) / domCount;
        const arcSpread = sectorRad * 0.78;
        const golden = (pos * 0.61803398875) % 1;
        const scale = Math.max(1, Math.sqrt(visibleNotes.length / 18));
        const bandT = count <= 1 ? 0.35 : (pos + 0.5) / count;
        const matRank = MATURITY_MAP[note.maturity]?.rank || 1;
        const innerR = 135 * scale;
        const outerR = Math.max(300, 295 * scale);
        const ringRadius = innerR + Math.sqrt(bandT) * (outerR - innerR) + (4 - matRank) * 14;
        const angle = baseRad + (golden - 0.5) * arcSpread;
        tx = Math.cos(angle) * ringRadius * 1.15;
        ty = Math.sin(angle) * ringRadius * 0.82 + 12;
      } else if (layoutMode === 'tiers') {
        const stageIdx = MATURITY_STAGES.findIndex((m) => m.id === note.maturity);
        const col = stageIdx >= 0 ? stageIdx : 0;
        const colMembers = tierGroups.get(note.maturity) || [note];
        const pos = colMembers.indexOf(note);
        tx = (col - 1.5) * 248;
        const totalH = Math.max(360, colMembers.length * 46);
        const topStart = -totalH / 2 + 24;
        const step = colMembers.length <= 1 ? 0 : totalH / (colMembers.length - 1);
        ty = colMembers.length <= 1 ? 16 : topStart + pos * step;
      } else {
        const domIdx = Math.max(0, domains.findIndex((d) => d.id === note.domainId));
        const a = (domIdx / Math.max(1, domains.length)) * Math.PI * 2 + (idx * 0.48);
        const r = Math.max(250, Math.sqrt(visibleNotes.length) * 62);
        tx = prev?.x ?? Math.cos(a) * r;
        ty = prev?.y ?? Math.sin(a) * r * 0.72;
      }

      return {
        id: note.id,
        note,
        domain: domainMap.get(note.domainId) || domains[0],
        x: prev ? prev.x : tx,
        y: prev ? prev.y : ty,
        tx,
        ty,
        vx: 0,
        vy: 0,
        radius,
        degree: deg,
        centrality: cent,
      };
    });

    simRef.current.nodes = newNodes;
    simRef.current.nodeById = new Map(newNodes.map((n) => [n.id, n]));
    simRef.current.energy = 1;
  }, [visibleNotes, domains, domainMap, layoutMode, vaultIndex, MATURITY_STAGES, MATURITY_MAP]);

  // Resize observer for crisp HiDPI 2D canvas
  useEffect(() => {
    if (viewDim !== '2d') return undefined;
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return undefined;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      sizeRef.current = { w: rect.width, h: rect.height, dpr };
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewDim]);

  // Main 2D render + physics loop
  useEffect(() => {
    if (viewDim !== '2d') return undefined;
    let rafId = 0;

    const tick = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const { w, h, dpr } = sizeRef.current;
      const sim = simRef.current;
      const cam = camRef.current;
      const nodes = sim.nodes;
      const byId = sim.nodeById;

      // Update positions
      if (layoutMode === 'force') {
        if (sim.energy > 0.01 || sim.draggedId) {
          // Gentle centering gravity
          for (const n of nodes) {
            if (n.id === sim.draggedId) continue;
            n.vx += -n.x * 0.0022;
            n.vy += -n.y * 0.0038;
          }
          // Pairwise repulsion (stronger so labels breathe)
          for (let i = 0; i < nodes.length; i++) {
            const a = nodes[i];
            for (let j = i + 1; j < nodes.length; j++) {
              const b = nodes[j];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const distSq = dx * dx + dy * dy + 40;
              const force = 14000 / distSq;
              const dist = Math.sqrt(distSq);
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;
              if (a.id !== sim.draggedId) { a.vx -= fx * 0.16; a.vy -= fy * 0.16; }
              if (b.id !== sim.draggedId) { b.vx += fx * 0.16; b.vy += fy * 0.16; }
            }
          }
          // Edge springs
          for (const e of visibleEdges) {
            const a = byId.get(e.sourceId);
            const b = byId.get(e.targetId);
            if (!a || !b) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const rest = e.type === 'contradicts' ? 235 : 172;
            const f = (dist - rest) * 0.011;
            const fx = (dx / dist) * f;
            const fy = (dy / dist) * f;
            if (a.id !== sim.draggedId) { a.vx += fx; a.vy += fy; }
            if (b.id !== sim.draggedId) { b.vx -= fx; b.vy -= fy; }
          }
          let maxV = 0;
          for (const n of nodes) {
            if (n.id === sim.draggedId) continue;
            n.vx *= 0.82;
            n.vy *= 0.82;
            n.x += n.vx;
            n.y += n.vy;
            maxV = Math.max(maxV, Math.abs(n.vx) + Math.abs(n.vy));
          }
          sim.energy = maxV;
        }
      } else {
        // Smooth ease toward architectural target coordinates
        for (const n of nodes) {
          if (n.id === sim.draggedId) continue;
          n.x += (n.tx - n.x) * 0.12;
          n.y += (n.ty - n.y) * 0.12;
        }
      }

      // Crisp deep cosmic dot-grid backdrop (clean modern replacement for old static image)
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#070910';
      ctx.fillRect(0, 0, w, h);

      const gridStep = Math.max(18, 36 * cam.zoom);
      const offX = ((w / 2 + cam.x) % gridStep + gridStep) % gridStep;
      const offY = ((h / 2 + cam.y) % gridStep + gridStep) % gridStep;
      ctx.fillStyle = 'rgba(180, 198, 224, 0.11)';
      for (let gx = offX; gx < w; gx += gridStep) {
        for (let gy = offY; gy < h; gy += gridStep) {
          ctx.fillRect(gx, gy, 1.4, 1.4);
        }
      }

      ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      const scale2d = Math.max(1, Math.sqrt(Math.max(1, nodes.length) / 18));

      // Architectural Sectoral Backdrop Guides
      if (layoutMode === 'radial') {
        ctx.save();
        const domCount = Math.max(1, domains.length);
        const sectorRad = (Math.PI * 2) / domCount;
        const maxR = 320 * scale2d;

        // Subtle tinted sector wedges + radial dividing spokes
        domains.forEach((dom, domIdx) => {
          const centerRad = (domIdx / domCount) * Math.PI * 2 - Math.PI / 2;
          const startRad = centerRad - sectorRad / 2;
          const isDim = domainFilter && domainFilter !== dom.id;

          ctx.beginPath();
          ctx.ellipse(0, 12, maxR * 1.15, maxR * 0.82, 0, startRad, startRad + sectorRad);
          ctx.lineTo(0, 12);
          ctx.closePath();
          ctx.fillStyle = dom.color || '#c89b5a';
          ctx.globalAlpha = isDim ? 0.01 : 0.04;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(0, 12);
          ctx.lineTo(Math.cos(startRad) * maxR * 1.18, Math.sin(startRad) * maxR * 0.84 + 12);
          ctx.strokeStyle = 'rgba(180, 198, 224, 0.16)';
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Outer sector pill label (scales cleanly with node count!)
          const lx = Math.cos(centerRad) * (maxR * 1.18 + 38);
          const ly = Math.sin(centerRad) * (maxR * 0.84 + 28) + 12;
          const secCount = nodes.filter((n) => n.note.domainId === dom.id).length;
          const label = `${dom.name.toUpperCase()} · ${secCount}`;
          ctx.font = '600 10.5px Inter, -apple-system, sans-serif';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(12, 15, 22, 0.82)';
          ctx.strokeStyle = `${dom.color}55`;
          ctx.lineWidth = 1;
          ctx.globalAlpha = isDim ? 0.25 : 0.92;
          ctx.beginPath();
          ctx.roundRect(lx - tw / 2 - 9, ly - 10, tw + 18, 20, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = dom.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, lx, ly);
          ctx.globalAlpha = 1;
        });

        // Concentric orbital guides
        for (const rMult of [0.42, 0.72, 1.0]) {
          ctx.beginPath();
          ctx.ellipse(0, 12, maxR * 1.15 * rMult, maxR * 0.82 * rMult, 0, 0, Math.PI * 2);
          ctx.strokeStyle = rMult === 0.42 ? 'rgba(200, 155, 90, 0.26)' : 'rgba(160, 180, 210, 0.1)';
          ctx.lineWidth = 1;
          ctx.setLineDash(rMult === 0.72 ? [5, 8] : []);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Clean central hub marker
        const grad = ctx.createRadialGradient(0, 12, 4, 0, 12, 58);
        grad.addColorStop(0, 'rgba(200, 155, 90, 0.2)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 12, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '600 9px Inter, sans-serif';
        ctx.fillStyle = 'rgba(224, 187, 128, 0.65)';
        ctx.textAlign = 'center';
        ctx.fillText('FOCUS HUB', 0, 12);
        ctx.restore();
      } else if (layoutMode === 'tiers') {
        ctx.save();
        const colH = Math.max(460, ...MATURITY_STAGES.map((st) => nodes.filter((n) => n.note.maturity === st.id).length * 48 + 90));
        MATURITY_STAGES.forEach((stage, i) => {
          const cx = (i - 1.5) * 248;
          ctx.fillStyle = 'rgba(16, 19, 28, 0.62)';
          ctx.strokeStyle = `${stage.color}33`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(cx - 110, -colH / 2 - 22, 220, colH + 44, 12);
          ctx.fill();
          ctx.stroke();

          ctx.font = '600 11px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = stage.color;
          ctx.fillText(stage.label.toUpperCase(), cx, -colH / 2 + 2);
          ctx.font = '400 9.5px Inter, sans-serif';
          ctx.fillStyle = 'rgba(185, 194, 210, 0.58)';
          ctx.fillText(stage.sublabel, cx, -colH / 2 + 18);
        });
        ctx.restore();
      }

      const focusId = hoveredId || selectedId;
      const focusNeighbors = focusId ? vaultIndex.undirMap.get(focusId) || new Set() : null;
      const hasBridge = Boolean(bridgePath && bridgePath.length > 1);

      // Draw edges
      for (const e of visibleEdges) {
        const a = byId.get(e.sourceId);
        const b = byId.get(e.targetId);
        if (!a || !b) continue;

        const meta = EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links;
        const isBridgeEdge = hasBridge && bridgeEdgeSet.has(`${e.sourceId}|${e.targetId}`);
        const isFocusEdge = focusId && (e.sourceId === focusId || e.targetId === focusId);

        let alpha = 0.24;
        if (hasBridge) alpha = isBridgeEdge ? 0.96 : 0.06;
        else if (focusId) alpha = isFocusEdge ? 0.88 : 0.05;
        else if (!e.implicit) alpha = 0.48;

        ctx.save();
        ctx.beginPath();
        // Gentle quadratic arc for architectural elegance
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const curve = layoutMode === 'tiers' ? 18 : Math.min(26, len * 0.09);
        const cx = mx - (dy / len) * curve;
        const cy = my + (dx / len) * curve;

        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.strokeStyle = isBridgeEdge ? '#f0c97f' : meta.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = isBridgeEdge ? 2.6 : isFocusEdge ? 1.7 : e.implicit ? 0.85 : 1.3;
        ctx.setLineDash(isBridgeEdge ? [] : meta.dash);
        ctx.stroke();

        // Relationship pill when focused or bridge highlighted
        if ((isFocusEdge || isBridgeEdge) && cam.zoom >= 0.65 && (!e.implicit || isBridgeEdge)) {
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.92;
          const label = isBridgeEdge ? `bridge · ${meta.label}` : meta.label;
          ctx.font = '500 9px Inter, sans-serif';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(15, 12, 10, 0.88)';
          ctx.strokeStyle = isBridgeEdge ? 'rgba(240,201,127,0.55)' : `${meta.color}66`;
          ctx.lineWidth = 0.8;
          const lx = (a.x + 2 * cx + b.x) / 4;
          const ly = (a.y + 2 * cy + b.y) / 4;
          ctx.beginPath();
          ctx.roundRect(lx - tw / 2 - 5, ly - 7, tw + 10, 14, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isBridgeEdge ? '#f5dca4' : meta.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, lx, ly);
        }
        ctx.restore();
      }

      // Draw nodes
      for (const n of nodes) {
        const isSelected = n.id === selectedId;
        const isHovered = n.id === hoveredId;
        const isBridgeNode = hasBridge && bridgeSet.has(n.id);
        const isNeighbor = focusNeighbors ? focusNeighbors.has(n.id) : false;

        let alpha = 1;
        if (hasBridge) alpha = isBridgeNode ? 1 : 0.16;
        else if (focusId) alpha = isSelected || isHovered || isNeighbor ? 1 : 0.17;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Subtle aura for Decrees, pinned hubs, or active nodes
        if (n.note.maturity === 'decree' || n.note.pinned || isSelected || isHovered || isBridgeNode) {
          const glowR = n.radius * (isSelected || isHovered || isBridgeNode ? 2.6 : 2.1);
          const g = ctx.createRadialGradient(n.x, n.y, n.radius * 0.4, n.x, n.y, glowR);
          const col = isBridgeNode ? '240, 201, 127' : isSelected ? '224, 187, 128' : '196, 69, 61';
          g.addColorStop(0, `rgba(${col}, 0.34)`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Core stone bead
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = isBridgeNode ? '#e5be74' : n.domain?.color || '#c89b5a';
        ctx.fill();

        // Dark recessed rim / crown ring
        ctx.lineWidth = isSelected || isHovered ? 2.2 : 1.3;
        ctx.strokeStyle = isSelected || isHovered ? '#f7e9d3' : 'rgba(12, 9, 8, 0.85)';
        ctx.stroke();

        // Inner dark core for Whispers vs solid glow for Decrees
        if (n.note.maturity === 'whisper') {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = '#120e0c';
          ctx.fill();
        } else if (n.note.maturity === 'decree') {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 3.2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(224, 187, 128, 0.52)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }

        // Node title label
        const shouldLabel = showLabels || isSelected || isHovered || isNeighbor || isBridgeNode || n.note.maturity === 'decree';
        if (shouldLabel && cam.zoom >= 0.45) {
          const rawTitle = String(n.note.title || 'Untitled');
          const text = rawTitle.length > 26 ? `${rawTitle.slice(0, 25)}…` : rawTitle;
          ctx.font = `${isSelected || isHovered || isBridgeNode ? '600' : '400'} ${isSelected || isHovered ? 11.5 : 10.5}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
          ctx.fillText(text, n.x + 1, n.y + n.radius + 6);
          ctx.fillStyle = isSelected || isHovered || isBridgeNode ? '#f7ead6' : '#d6c8b6';
          ctx.fillText(text, n.x, n.y + n.radius + 5);
        }

        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [viewDim, layoutMode, visibleEdges, hoveredId, selectedId, showLabels, domains, domainFilter, bridgePath, bridgeSet, bridgeEdgeSet, vaultIndex, MATURITY_STAGES, EDGE_TYPE_MAP]);

  // Pointer helpers (world <-> screen)
  const toWorld = (clientX, clientY) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = camRef.current;
    return {
      x: (sx - rect.width / 2 - cam.x) / cam.zoom,
      y: (sy - rect.height / 2 - cam.y) / cam.zoom,
    };
  };

  const hitTestNode = (wx, wy) => {
    const nodes = simRef.current.nodes;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = wx - n.x;
      const dy = wy - n.y;
      const hitR = Math.max(14, n.radius + 5);
      if (dx * dx + dy * dy <= hitR * hitR) return n;
    }
    return null;
  };

  const handlePointerDown = (e) => {
    const w = toWorld(e.clientX, e.clientY);
    const hit = hitTestNode(w.x, w.y);
    simRef.current.lastMouse = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
    if (hit) {
      simRef.current.draggedId = hit.id;
    } else {
      simRef.current.panning = true;
    }
    canvasRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const sim = simRef.current;
    if (sim.draggedId) {
      const w = toWorld(e.clientX, e.clientY);
      const node = sim.nodeById.get(sim.draggedId);
      if (node) {
        node.x = w.x;
        node.y = w.y;
        node.vx = 0;
        node.vy = 0;
        sim.energy = 0.6;
      }
      if (sim.lastMouse && Math.hypot(e.clientX - sim.lastMouse.startX, e.clientY - sim.lastMouse.startY) > 5) {
        sim.lastMouse.moved = true;
      }
      return;
    }
    if (sim.panning && sim.lastMouse) {
      camRef.current.x += e.clientX - sim.lastMouse.x;
      camRef.current.y += e.clientY - sim.lastMouse.y;
      if (Math.hypot(e.clientX - sim.lastMouse.startX, e.clientY - sim.lastMouse.startY) > 5) {
        sim.lastMouse.moved = true;
      }
      sim.lastMouse.x = e.clientX;
      sim.lastMouse.y = e.clientY;
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    const hit = hitTestNode(w.x, w.y);
    setHoveredId(hit?.id || null);
    if (canvasRef.current) {
      canvasRef.current.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  const handlePointerUp = (e) => {
    const sim = simRef.current;
    const moved = sim.lastMouse?.moved;
    const wasDraggedId = sim.draggedId;
    sim.draggedId = null;
    sim.panning = false;
    sim.lastMouse = null;
    canvasRef.current?.releasePointerCapture?.(e.pointerId);

    if (!moved) {
      const w = toWorld(e.clientX, e.clientY);
      const hit = hitTestNode(w.x, w.y);
      if (hit) {
        setSelectedId(hit.id);
      } else if (!wasDraggedId) {
        setSelectedId(null);
      }
    }
  };

  const handleDoubleClick = (e) => {
    const w = toWorld(e.clientX, e.clientY);
    const hit = hitTestNode(w.x, w.y);
    if (hit) openNote(hit.id);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    camRef.current.zoom = Math.max(0.35, Math.min(2.6, camRef.current.zoom * factor));
  };

  const resetCamera = () => {
    camRef.current = { x: 0, y: 0, zoom: 1 };
    simRef.current.energy = 1;
  };

  const selectedNote = selectedId ? vaultIndex.noteMap.get(selectedId) : null;
  const selectedConnections = useMemo(() => {
    if (!selectedId) return [];
    return vaultIndex.edges
      .filter((e) => e.sourceId === selectedId || e.targetId === selectedId)
      .map((e) => {
        const isOut = e.sourceId === selectedId;
        const otherId = isOut ? e.targetId : e.sourceId;
        return {
          edge: e,
          isOut,
          note: vaultIndex.noteMap.get(otherId),
          meta: EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links,
        };
      })
      .filter((c) => Boolean(c.note));
  }, [selectedId, vaultIndex, EDGE_TYPE_MAP]);

  const selectedRelated = useMemo(() => {
    if (!selectedId) return [];
    return findRelatedNotes(selectedId, notes, vaultIndex, 4).filter((r) => !r.isLinked);
  }, [selectedId, notes, vaultIndex]);

  const decreeCount = notes.filter((n) => n.maturity === 'decree').length;

  return (
    <div ref={containerRef} className="rk-throne-stage">
      {/* 3D Sanctum (WebGL Three.js) vs 2D Constellation Canvas */}
      {viewDim === '3d' ? (
        <ThroneHall3D
          visibleNotes={visibleNotes}
          visibleEdges={visibleEdges}
          domains={domains}
          domainMap={domainMap}
          vaultIndex={vaultIndex}
          maturityMap={MATURITY_MAP}
          edgeTypeMap={EDGE_TYPE_MAP}
          selectedId={selectedId}
          threadDepth={threadDepth}
          onSelectId={setSelectedId}
          onOpenNote={openNote}
          onFocusSector={(domId) => setCameraPreset({ mode: 'sector', domainId: domId, ts: Date.now() })}
          showLabels={showLabels}
          showNodes={showNodes}
          bridgePath={bridgePath}
          bridgeSet={bridgeSet}
          bridgeEdgeSet={bridgeEdgeSet}
          domainFilter={domainFilter}
          cameraPreset={cameraPreset}
          autoDrift={autoDrift}
          onWebGLFallback={handleWebGLFallback}
        />
      ) : (
        <>
          <canvas
            ref={canvasRef}
            className="rk-graph-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            onWheel={handleWheel}
          />
        </>
      )}

      {/* Sleek Top HUD Controls */}
      <div className="rk-throne-hud-top">
        <div className="rk-throne-hud-group">
          <div className="rk-seg rk-hud-panel">
            <button type="button" id="btn-view-3d" className={viewDim === '3d' ? 'active' : ''} onClick={() => setViewDim('3d')}>
              <Box size={12} /> 3D
            </button>
            <button type="button" id="btn-view-2d" className={viewDim === '2d' ? 'active' : ''} onClick={() => setViewDim('2d')}>
              <Network size={12} /> 2D
            </button>
          </div>

          {viewDim === '3d' ? (
            <div className="rk-seg rk-hud-panel">
              <button type="button" id="btn-cam-sanctum" onClick={() => setCameraPreset({ mode: 'sanctum', ts: Date.now() })}>Sanctum</button>
              <button type="button" id="btn-cam-cosmos" onClick={() => setCameraPreset({ mode: 'cosmos', ts: Date.now() })}>Cosmos</button>
              <button type="button" id="btn-cam-throne" onClick={() => setCameraPreset({ mode: 'throne', ts: Date.now() })}>Throne</button>
              <button type="button" id="btn-cam-under" onClick={() => setCameraPreset({ mode: 'under', ts: Date.now() })} title="View from beneath the platform looking up">Under</button>
              <button type="button" className={autoDrift ? 'active' : ''} onClick={() => setAutoDrift((v) => !v)} title="Gentle slow orbital drift">
                <Orbit size={12} /> Drift
              </button>
            </div>
          ) : (
            <div className="rk-seg rk-hud-panel">
              <button type="button" className={layoutMode === 'radial' ? 'active' : ''} onClick={() => setLayoutMode('radial')}>
                <Sparkles size={12} /> Sectors
              </button>
              <button type="button" className={layoutMode === 'force' ? 'active' : ''} onClick={() => setLayoutMode('force')}>
                <Network size={12} /> Force
              </button>
              <button type="button" className={layoutMode === 'tiers' ? 'active' : ''} onClick={() => setLayoutMode('tiers')}>
                <Maximize2 size={12} /> Stages
              </button>
            </div>
          )}

          {viewDim === '3d' && selectedId && (
            <div className="rk-seg rk-hud-panel" style={{ borderColor: 'var(--border-strong)' }}>
              <button
                type="button"
                id="btn-depth-1"
                className={threadDepth === 1 ? 'active' : ''}
                title="Bring direct 1-hop links through the Throne"
                onClick={() => setThreadDepth(1)}
              >
                1-Hop
              </button>
              <button
                type="button"
                id="btn-depth-2"
                className={threadDepth === 2 ? 'active' : ''}
                title="Bring extended 2-hop relationship thread through the Throne"
                onClick={() => setThreadDepth(2)}
              >
                2-Hop
              </button>
              <button
                type="button"
                id="btn-return-cosmos"
                title="Return active thread back to outer-space sectors"
                onClick={() => setSelectedId(null)}
              >
                Return
              </button>
            </div>
          )}

          <div className="rk-seg rk-hud-panel">
            <button type="button" className={edgeTypeFilter === 'all' ? 'active' : ''} onClick={() => setEdgeTypeFilter('all')}>All</button>
            <button type="button" className={edgeTypeFilter === 'typed' ? 'active' : ''} onClick={() => setEdgeTypeFilter('typed')}>Typed</button>
            <button type="button" className={edgeTypeFilter === 'tension' ? 'active' : ''} onClick={() => setEdgeTypeFilter('tension')}>
              Conflicts ({vaultIndex.contradictions.length})
            </button>
          </div>
        </div>

        <div className="rk-throne-hud-group">
          <button
            type="button"
            id="btn-autoweave"
            className="rk-btn rk-hud-panel rk-btn-bronze"
            title="Analyze all notes and auto-create typed semantic relationships"
            onClick={() => autoWeaveVault()}
          >
            <Wand2 size={13} />
            Auto-Link
          </button>

          <button
            type="button"
            id="btn-find-bridge"
            className={`rk-btn rk-hud-panel ${bridgeOpen ? 'rk-btn-bronze' : ''}`}
            onClick={() => {
              setBridgeOpen((v) => !v);
              if (!bridgeOpen && !bridgeA && selectedId) setBridgeA(selectedId);
            }}
          >
            <GitBranch size={13} />
            Bridge
          </button>

          {viewDim === '3d' && (
            <button
              type="button"
              id="btn-toggle-nodes"
              className={`rk-btn rk-hud-panel ${!showNodes ? 'rk-btn-bronze' : ''}`}
              title="Toggle crystal nodes to admire the unobstructed 3D Red Keep Throne Room"
              onClick={() => setShowNodes((v) => !v)}
            >
              {showNodes ? 'Explore Hall' : 'Show Nodes'}
            </button>
          )}

          <button
            type="button"
            className={`rk-btn rk-hud-panel ${showLabels ? 'rk-btn-bronze' : ''}`}
            onClick={() => setShowLabels((v) => !v)}
          >
            Labels
          </button>

          {viewDim === '2d' && (
            <div className="rk-hud-panel" style={{ display: 'flex', alignItems: 'center', padding: 2 }}>
              <button
                type="button"
                className="rk-btn-icon"
                title="Zoom in"
                onClick={() => { camRef.current.zoom = Math.min(2.6, camRef.current.zoom * 1.18); }}
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="rk-btn-icon"
                title="Zoom out"
                onClick={() => { camRef.current.zoom = Math.max(0.35, camRef.current.zoom / 1.18); }}
              >
                <ZoomOut size={14} />
              </button>
              <button type="button" className="rk-btn-icon" title="Reset camera" onClick={resetCamera}>
                <RotateCcw size={13.5} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-left compact vault telemetry (hidden while Bridge bar is open so nothing collides) */}
      {!bridgeOpen && (
        <div className="rk-throne-stats rk-hud-panel">
          <div className="rk-stat-mini">
            <span>Notes</span>
            <strong>{notes.length}</strong>
          </div>
          <div className="rk-stat-mini">
            <span>Links</span>
            <strong>{vaultIndex.edges.length}</strong>
          </div>
          <div className="rk-stat-mini">
            <span>Finals</span>
            <strong style={{ color: 'var(--bronze-light)' }}>{decreeCount}</strong>
          </div>
          <div className="rk-stat-mini">
            <span>Conflicts</span>
            <strong style={{ color: vaultIndex.contradictions.length ? '#df7268' : 'var(--text-primary)' }}>
              {vaultIndex.contradictions.length}
            </strong>
          </div>
        </div>
      )}

      {/* Hidden Bridge Pathfinder Bar */}
      {bridgeOpen && (
        <div className="rk-bridge-bar rk-hud-panel">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', flexWrap: 'nowrap' }}>
            <GitBranch size={14} style={{ color: 'var(--bronze-light)', flexShrink: 0 }} />
            <select value={bridgeA} onChange={(e) => setBridgeA(e.target.value)} style={{ flex: 1, minWidth: 130, maxWidth: 220, padding: '5px 8px', fontSize: 12 }}>
              <option value="">Origin note…</option>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>{n.title}</option>
              ))}
            </select>
            <ArrowRight size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <select value={bridgeB} onChange={(e) => setBridgeB(e.target.value)} style={{ flex: 1, minWidth: 130, maxWidth: 220, padding: '5px 8px', fontSize: 12 }}>
              <option value="">Destination note…</option>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>{n.title}</option>
              ))}
            </select>
            {bridgeA && bridgeB && (
              <span className="rk-chip" style={{ color: bridgePath ? 'var(--bronze-light)' : '#df8078', borderColor: bridgePath ? 'var(--border-strong)' : 'var(--border-crimson)', flexShrink: 0 }}>
                {bridgePath ? `${bridgePath.length - 1} hop${bridgePath.length - 1 === 1 ? '' : 's'}` : 'No path'}
              </span>
            )}
            <button
              type="button"
              className="rk-btn-icon"
              style={{ width: 24, height: 24, flexShrink: 0 }}
              title="Close pathfinder"
              onClick={() => { setBridgeOpen(false); setBridgeA(''); setBridgeB(''); }}
            >
              <X size={13} />
            </button>
          </div>
          {bridgePath && bridgePath.length > 1 && (
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--border-hairline)' }}>
              {bridgePath.map((id, i) => {
                const bn = vaultIndex.noteMap.get(id);
                return (
                  <React.Fragment key={id}>
                    <button
                      type="button"
                      className="rk-wikilink"
                      onClick={() => setSelectedId(id)}
                    >
                      {bn?.title}
                    </button>
                    {i < bridgePath.length - 1 && <ArrowRight size={11} style={{ color: 'var(--bronze)' }} />}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Edge Legend + Maneuverability Hint */}
      {!selectedNote && !bridgeOpen && (
        <div className="rk-legend-strip rk-hud-panel">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 10, height: 2, background: '#6b9a7b', display: 'inline-block' }} /> Supports
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 10, height: 0, borderTop: '2px dashed #c94c44', display: 'inline-block' }} /> Contradicts
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 10, height: 0, borderTop: '2px dotted #d4a359', display: 'inline-block' }} /> Inspires
          </span>
          {viewDim === '3d' ? (
            <span style={{ color: 'var(--text-faint)' }}>Drag 360° · Right-drag pan · WASD + Q/E fly · Click sector to warp</span>
          ) : (
            <span style={{ color: 'var(--text-faint)' }}>Click node for thread · Double-click to open</span>
          )}
        </div>
      )}

      {/* Selected Node Inspector Drawer */}
      {selectedNote && (
        <aside className="rk-node-drawer rk-hud-panel">
          <div className="rk-node-drawer-header">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="rk-domain-dot" style={{ background: domainMap.get(selectedNote.domainId)?.color || 'var(--bronze)' }} />
                <span style={{ fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  {domainMap.get(selectedNote.domainId)?.name}
                  {selectedNote.area ? ` / ${selectedNote.area}` : ''}
                </span>
              </div>
              <button type="button" className="rk-btn-icon" style={{ width: 24, height: 24 }} onClick={() => setSelectedId(null)}>
                <X size={14} />
              </button>
            </div>
            <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 600 }}>
              {selectedNote.title}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <span className="rk-chip" style={{ color: MATURITY_MAP[selectedNote.maturity]?.color }}>
                {MATURITY_MAP[selectedNote.maturity]?.label} · {MATURITY_MAP[selectedNote.maturity]?.sublabel}
              </span>
              <span className="rk-chip rk-chip-mono">
                {selectedConnections.length} links
              </span>
              <span className="rk-chip rk-chip-mono">
                Rank {Math.round((vaultIndex.centrality.get(selectedNote.id) || 0) * 100)}
              </span>
            </div>
          </div>

          <div className="rk-node-drawer-body">
            <div style={{ maxHeight: 165, overflowY: 'auto', paddingRight: 4 }}>
              <MarkdownView
                compact
                content={(selectedNote.content || '').slice(0, 560) + ((selectedNote.content || '').length > 560 ? '…' : '')}
                notes={notes}
                onWikilinkClick={(title, target) => {
                  if (target) setSelectedId(target.id);
                  else openOrForgeByTitle(title);
                }}
                onTagClick={(t) => setTagFilter(t)}
              />
            </div>

            <div className="rk-divider" />

            <div className="rk-section-box">
              <div className="rk-section-title">
                <span>Connected Notes ({selectedConnections.length})</span>
              </div>
              {selectedConnections.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                  No connections yet. Click Auto-Link below or open in Notes Editor to link it.
                </div>
              ) : (
                selectedConnections.slice(0, 10).map((c) => (
                  <button
                    key={`${c.edge.id}-${c.isOut}`}
                    type="button"
                    className="rk-link-card"
                    onClick={() => setSelectedId(c.note.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                        {c.note.title}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, color: c.meta.color, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                        {c.edge.auto && (
                          <span style={{ fontSize: 8.5, padding: '1px 4px', borderRadius: 3, background: 'rgba(200,155,90,0.14)', color: 'var(--bronze-light)', border: '1px solid rgba(200,155,90,0.28)' }}>
                            auto
                          </span>
                        )}
                        {c.isOut ? c.meta.label : c.meta.inverseVerb}
                      </span>
                    </div>
                    {c.edge.rationale && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.edge.rationale}</div>
                    )}
                  </button>
                ))
              )}
            </div>

            {selectedRelated.length > 0 && (
              <div className="rk-section-box">
                <div className="rk-section-title">
                  <span>Related Unlinked Notes</span>
                </div>
                {selectedRelated.map((r) => (
                  <button
                    key={r.note.id}
                    type="button"
                    className="rk-link-card"
                    onClick={() => setSelectedId(r.note.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{r.note.title}</span>
                      <span className="rk-chip rk-chip-mono" style={{ fontSize: 9.5 }}>
                        {Math.round(r.score * 100)}%
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rk-node-drawer-footer">
            <button type="button" className="rk-btn rk-btn-primary" style={{ flex: 1 }} onClick={() => openNote(selectedNote.id)}>
              <BookOpen size={13.5} /> Edit Note
            </button>
            <button
              type="button"
              className="rk-btn"
              title="Auto-Link related notes"
              onClick={() => autoWeaveNote(selectedNote.id)}
            >
              <Wand2 size={13.5} />
            </button>
            <button
              type="button"
              className="rk-btn rk-btn-bronze"
              title="Open in Debate Lab"
              onClick={() =>
                createCouncilSession({
                  title: `Analysis: ${selectedNote.title}`,
                  question: `Stress-test and expand "${selectedNote.title}" across argument, evidence, and counter-case angles.`,
                  focusNoteIds: [selectedNote.id],
                })
              }
            >
              <MessageSquareText size={13.5} />
            </button>
            <button
              type="button"
              className="rk-btn"
              title="Find path to another note"
              onClick={() => {
                if (!bridgeA) setBridgeA(selectedNote.id);
                else setBridgeB(selectedNote.id);
                setBridgeOpen(true);
              }}
            >
              <GitBranch size={13.5} />
            </button>
            <button
              type="button"
              className="rk-btn"
              title="Move note to Trash"
              style={{ color: '#df8078', borderColor: 'rgba(223,128,120,0.35)' }}
              onClick={async () => {
                const title = selectedNote.title;
                await deleteNote(selectedNote.id);
                setSelectedId(null);
                showToast?.(`Moved «${title}» to Trash (Settings → Trash to restore)`);
              }}
            >
              <Trash2 size={13.5} />
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
