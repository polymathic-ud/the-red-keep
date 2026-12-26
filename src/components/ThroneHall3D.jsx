import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EDGE_TYPE_MAP, MATURITY_MAP } from '../db/schema';
import { buildRedKeepHall } from '../engine/redKeepScene';

/**
 * Interactive 3D Red Keep Throne Room & Knowledge Constellation (Three.js).
 *  - Modeled Red Keep Great Hall (via redKeepScene.js): 188-sword Iron Throne on
 *    a tiered dais with front staircase, royal crimson carpet runner, soaring
 *    Gothic ribbed arches, giant stained-glass rose window, volumetric god-rays,
 *    swaying crimson-gold banners, flickering tripod braziers & chandeliers.
 *  - 3D Knowledge Nodes orbiting around the Iron Throne cleanly without clipping.
 */
export function ThroneHall3D({
  visibleNotes,
  visibleEdges,
  domains,
  domainMap,
  vaultIndex,
  selectedId,
  onSelectId,
  onOpenNote,
  showLabels,
  bridgePath,
  bridgeSet,
  bridgeEdgeSet,
  domainFilter,
  cameraPreset,
  autoDrift,
  onWebGLFallback,
}) {
  const mountRef = useRef(null);
  const [hoveredLabel, setHoveredLabel] = useState(null);
  const [projectedLabels, setProjectedLabels] = useState([]);

  // Mutable refs accessed inside 60fps animation loop without rebuilding the WebGL scene
  const stateRef = useRef({
    selectedId,
    hoveredId: null,
    showLabels,
    bridgePath,
    bridgeSet,
    bridgeEdgeSet,
    vaultIndex,
    nodeMeshes: [],
    nodeData: [],
    edgeLines: [],
    labelNodes: [],
    camTargetPos: null,
    camTargetLook: null,
    autoDrift,
  });

  useEffect(() => {
    stateRef.current.selectedId = selectedId;
    stateRef.current.showLabels = showLabels;
    stateRef.current.bridgePath = bridgePath;
    stateRef.current.bridgeSet = bridgeSet;
    stateRef.current.bridgeEdgeSet = bridgeEdgeSet;
    stateRef.current.vaultIndex = vaultIndex;
    stateRef.current.autoDrift = autoDrift;
  }, [selectedId, showLabels, bridgePath, bridgeSet, bridgeEdgeSet, vaultIndex, autoDrift]);

  // Smooth camera preset transitions framed strictly inside the Great Hall
  useEffect(() => {
    if (!cameraPreset) return;
    if (cameraPreset.mode === 'nave') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 5.2, 21.2);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 4.6, -4.5);
    } else if (cameraPreset.mode === 'top') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 21.6, 5.2);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 1.2, -1.2);
    } else if (cameraPreset.mode === 'throne') {
      stateRef.current.camTargetPos = new THREE.Vector3(7.4, 4.2, 10.6);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 3.6, -0.8);
    }
  }, [cameraPreset]);

  // Compute deterministic 3D coordinates for every visible node (safely orbiting the Iron Throne)
  const layout3D = useMemo(() => {
    const domGroups = new Map();
    for (const d of domains) domGroups.set(d.id, []);
    for (const n of visibleNotes) {
      if (!domGroups.has(n.domainId)) domGroups.set(n.domainId, []);
      domGroups.get(n.domainId).push(n);
    }

    const posMap = new Map();
    const domCount = Math.max(1, domains.length);

    const nodes = visibleNotes.map((note) => {
      const rawIdx = domains.findIndex((d) => d.id === note.domainId);
      const domIdx = rawIdx >= 0 ? rawIdx : 0;
      const baseAngle = (domIdx / domCount) * Math.PI * 2 - Math.PI / 2;
      const members = domGroups.get(rawIdx >= 0 ? note.domainId : domains[0]?.id) || [note];
      const pos = Math.max(0, members.indexOf(note));

      // Multi-ring staggered arc spread so crowded Rooms stay readable in 3D
      const sector = (Math.PI * 2) / domCount;
      const maxArc = Math.min(sector * 0.78, Math.max(0.45, members.length * 0.24));
      const rows = members.length > 6 ? 3 : members.length > 3 ? 2 : 1;
      const row = pos % rows;
      const col = Math.floor(pos / rows);
      const colCount = Math.ceil(members.length / rows);
      const offset = colCount <= 1 ? 0 : ((col / (colCount - 1)) - 0.5) * maxArc;

      const matRank = MATURITY_MAP[note.maturity]?.rank || 1;
      // Inner clearance >= 5.5 so nodes orbit around the towering 188-sword Iron Throne
      const baseRadius = note.pinned ? 5.6 : Math.max(6.2, 11.4 - matRank * 1.1);
      const radius = baseRadius + (row - (rows - 1) / 2) * 1.8;

      const x = Math.cos(baseAngle + offset) * radius;
      const z = Math.sin(baseAngle + offset) * radius;
      const y = 2.6 + matRank * 1.15 + (row * 0.6) + (note.pinned ? 0.55 : 0);

      const cent = vaultIndex.centrality.get(note.id) || 0.2;
      const deg = vaultIndex.undirMap.get(note.id)?.size || 0;
      const size = 0.28 + Math.min(0.4, cent * 0.26 + deg * 0.022);
      const domain = domainMap.get(note.domainId) || domains[0];

      const vec = new THREE.Vector3(x, y, z);
      posMap.set(note.id, vec);
      return { id: note.id, note, domain, pos: vec, size, cent, deg };
    });

    return { nodes, posMap };
  }, [visibleNotes, domains, domainMap, vaultIndex]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      onWebGLFallback?.();
      return;
    }

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0806);
    scene.fog = new THREE.FogExp2(0x110a08, 0.0175);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 150);
    camera.position.set(0, 5.2, 21.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    // Strictly lock zoom-out & orbit angle inside the enclosed Great Hall
    controls.maxDistance = 23.5;
    controls.minDistance = 5.0;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(0, 4.6, -4.5);
    controls.update();

    // Stop camera glide whenever the user drags
    const cancelGlide = () => {
      stateRef.current.camTargetPos = null;
      stateRef.current.camTargetLook = null;
    };
    controls.addEventListener('start', cancelGlide);

    // ===== Dramatic Chiaroscuro Torch & Rose-Window Lighting =====
    scene.add(new THREE.AmbientLight(0x4c3728, 1.45));

    const roseKeyLight = new THREE.DirectionalLight(0xffcb7a, 2.8);
    roseKeyLight.position.set(0, 14, -20);
    scene.add(roseKeyLight);

    const frontRim = new THREE.DirectionalLight(0xd99e5b, 0.9);
    frontRim.position.set(6, 10, 22);
    scene.add(frontRim);

    const fillLight = new THREE.HemisphereLight(0xd4a264, 0x22140e, 0.85);
    scene.add(fillLight);

    const throneGlow = new THREE.PointLight(0xd94e3f, 4.4, 22, 1.4);
    throneGlow.position.set(0, 5.0, -2.6);
    scene.add(throneGlow);

    const throneRimLight = new THREE.PointLight(0xf6be6c, 2.8, 18, 1.5);
    throneRimLight.position.set(0, 5.4, 3.2);
    scene.add(throneRimLight);

    // ===== Build Detailed Red Keep Architecture =====
    const hall = buildRedKeepHall(scene, domains, domainFilter);
    const { braziers, chandeliers, banners, moteGeo, moteCount, domainLabelAnchors } = hall;

    // ===== 3D Knowledge Graph Nodes =====
    const graphGroup = new THREE.Group();
    scene.add(graphGroup);
    const nodeMeshes = [];
    const nodeData = [];

    const sphereGeo = new THREE.IcosahedronGeometry(1, 2);
    const haloGeo = new THREE.TorusGeometry(1.48, 0.055, 8, 36);

    for (const n of layout3D.nodes) {
      const col = new THREE.Color(n.domain?.color || '#c89b5a');
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: n.note.maturity === 'decree' ? 0.85 : n.note.maturity === 'tome' ? 0.55 : 0.35,
        roughness: 0.25,
        metalness: 0.52,
        transparent: true,
        opacity: 0.96,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(n.pos);
      mesh.scale.setScalar(n.size);
      mesh.userData = { noteId: n.id, baseColor: col, baseSize: n.size };
      graphGroup.add(mesh);

      let halo = null;
      if (n.note.maturity === 'decree' || n.note.pinned) {
        const hMat = new THREE.MeshBasicMaterial({
          color: 0xe8c484,
          transparent: true,
          opacity: 0.65,
        });
        halo = new THREE.Mesh(haloGeo, hMat);
        halo.rotation.x = Math.PI / 2.2;
        mesh.add(halo);
      }

      nodeMeshes.push(mesh);
      nodeData.push({ ...n, mesh, halo, basePos: n.pos.clone(), phase: Math.random() * Math.PI * 2 });
    }

    // ===== 3D Curved Relationship Arcs =====
    const edgeLines = [];
    for (const e of visibleEdges) {
      const a = layout3D.posMap.get(e.sourceId);
      const b = layout3D.posMap.get(e.targetId);
      if (!a || !b) continue;

      const meta = EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links;
      const dist = a.distanceTo(b);
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y += Math.min(3.8, dist * 0.24 + 0.6);

      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const points = curve.getPoints(24);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(meta.color),
        transparent: true,
        opacity: e.implicit ? 0.22 : 0.48,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      graphGroup.add(line);
      edgeLines.push({ edge: e, line, mat: lineMat, baseColor: new THREE.Color(meta.color), baseOpacity: e.implicit ? 0.22 : 0.48 });
    }

    stateRef.current.nodeMeshes = nodeMeshes;
    stateRef.current.nodeData = nodeData;
    stateRef.current.edgeLines = edgeLines;
    stateRef.current.labelNodes = domainLabelAnchors;

    // ===== Pointer Raycasting (hover / click / double-click) =====
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const setPointerFromEvent = (ev) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerMove = (ev) => {
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.noteId;
        stateRef.current.hoveredId = hitId;
        renderer.domElement.style.cursor = 'pointer';
        const info = nodeData.find((d) => d.id === hitId);
        if (info) {
          setHoveredLabel({
            id: info.id,
            title: info.note.title,
            chamber: info.domain?.name || '',
            color: info.domain?.color || '#c89b5a',
            deg: info.deg,
            x: ev.clientX - container.getBoundingClientRect().left,
            y: ev.clientY - container.getBoundingClientRect().top,
          });
        }
      } else {
        stateRef.current.hoveredId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
      }
    };

    const onPointerUp = (ev) => {
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) {
        onSelectId?.(hits[0].object.userData.noteId);
      } else {
        onSelectId?.(null);
      }
    };

    const onDoubleClick = (ev) => {
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) {
        onOpenNote?.(hits[0].object.userData.noteId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    const onResize = () => {
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // ===== 60fps Animation Loop =====
    let rafId = 0;
    const clock = new THREE.Clock();
    const goldColor = new THREE.Color(0xf0c97f);
    let frameCount = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const st = stateRef.current;

      // Subtle architectural auto-drift when enabled and no user drag
      controls.autoRotate = Boolean(st.autoDrift && !st.selectedId);
      controls.autoRotateSpeed = 0.42;

      if (st.camTargetPos && st.camTargetLook) {
        camera.position.lerp(st.camTargetPos, 0.08);
        controls.target.lerp(st.camTargetLook, 0.08);
        if (camera.position.distanceTo(st.camTargetPos) < 0.08) {
          st.camTargetPos = null;
          st.camTargetLook = null;
        }
      }
      controls.update();

      // Guarantee camera & orbit target can NEVER leave the Great Hall walls/ceiling
      controls.target.x = Math.max(-8.0, Math.min(8.0, controls.target.x));
      controls.target.y = Math.max(1.0, Math.min(10.5, controls.target.y));
      controls.target.z = Math.max(-10.0, Math.min(10.0, controls.target.z));

      camera.position.x = Math.max(-14.6, Math.min(14.6, camera.position.x));
      camera.position.y = Math.max(1.4, Math.min(21.8, camera.position.y));
      camera.position.z = Math.max(-20.8, Math.min(21.8, camera.position.z));

      // Flicker warm torchlight braziers & animated flame tongues
      for (const b of braziers) {
        const flick = Math.sin(t * 5.6 + b.phase) * 0.14 + Math.cos(t * 12.1 + b.phase) * 0.08;
        if (b.light) b.light.intensity = 2.9 + flick * 2.4;
        b.flameOuter.scale.set(1 - flick * 0.25, 1 + flick * 0.9, 1 - flick * 0.25);
        b.flameOuter.rotation.y = t * 1.4 + b.phase;
        b.flameCore.scale.set(1, 1 + flick * 0.65, 1);
      }

      // Subtle chandelier candle flicker
      for (const ch of chandeliers) {
        ch.light.intensity = 1.55 + Math.sin(t * 4.2 + ch.phase) * 0.16;
      }

      // Gentle draft sway on hanging crimson & gold banners
      for (const bn of banners) {
        bn.group.rotation.x = Math.sin(t * 0.85 + bn.phase) * 0.035;
      }

      // Gently drift dust motes upward through golden god-rays
      const posAttr = moteGeo.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        let my = posAttr.getY(i) + 0.005;
        if (my > 16.5) my = 0.5;
        posAttr.setY(i, my);
      }
      posAttr.needsUpdate = true;

      // Highlight active ego-network or Hidden Bridge shortest path
      const focusId = st.hoveredId || st.selectedId;
      const focusNeighbors = focusId ? st.vaultIndex.undirMap.get(focusId) || new Set() : null;
      const hasBridge = Boolean(st.bridgePath && st.bridgePath.length > 1);

      for (const nd of nodeData) {
        const isSel = nd.id === st.selectedId;
        const isHov = nd.id === st.hoveredId;
        const isBr = hasBridge && st.bridgeSet.has(nd.id);
        const isNb = focusNeighbors ? focusNeighbors.has(nd.id) : false;

        // Subtle vertical levitation
        nd.mesh.position.y = nd.basePos.y + Math.sin(t * 1.15 + nd.phase) * 0.08;
        if (nd.halo) {
          nd.halo.rotation.z = t * 0.45 + nd.phase;
        }

        let targetOp = 0.94;
        let targetEmissive = nd.note.maturity === 'decree' ? 0.85 : nd.note.maturity === 'tome' ? 0.55 : 0.35;
        let targetScale = nd.size;

        if (hasBridge) {
          targetOp = isBr ? 1 : 0.14;
          targetEmissive = isBr ? 1.4 : 0.12;
          targetScale = isBr ? nd.size * 1.24 : nd.size * 0.9;
        } else if (focusId) {
          const lit = isSel || isHov || isNb;
          targetOp = lit ? 1 : 0.16;
          targetEmissive = isSel || isHov ? 1.45 : isNb ? 0.82 : 0.08;
          targetScale = isSel || isHov ? nd.size * 1.32 : nd.size;
        }

        nd.mesh.material.opacity += (targetOp - nd.mesh.material.opacity) * 0.18;
        nd.mesh.material.emissiveIntensity += (targetEmissive - nd.mesh.material.emissiveIntensity) * 0.18;
        nd.mesh.material.color.copy(isBr ? goldColor : nd.mesh.userData.baseColor);
        nd.mesh.material.emissive.copy(isBr ? goldColor : nd.mesh.userData.baseColor);
        const s = nd.mesh.scale.x + (targetScale - nd.mesh.scale.x) * 0.18;
        nd.mesh.scale.setScalar(s);
      }

      for (const el of edgeLines) {
        const isBr = hasBridge && st.bridgeEdgeSet.has(`${el.edge.sourceId}|${el.edge.targetId}`);
        const isFocus = focusId && (el.edge.sourceId === focusId || el.edge.targetId === focusId);

        let targetOp = el.baseOpacity;
        if (hasBridge) targetOp = isBr ? 0.98 : 0.03;
        else if (focusId) targetOp = isFocus ? 0.92 : 0.035;

        el.mat.opacity += (targetOp - el.mat.opacity) * 0.18;
        el.mat.color.copy(isBr ? goldColor : el.baseColor);
      }

      renderer.render(scene, camera);

      // Update projected 2D HUD labels every 3 frames (silky smooth, low CPU)
      if (frameCount++ % 3 === 0) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nextLabels = [];

        // Domain floor anchors
        for (const da of domainLabelAnchors) {
          const p = da.pos.clone().project(camera);
          if (p.z < -1 || p.z > 1) continue;
          nextLabels.push({
            id: da.id,
            text: da.text,
            color: da.color,
            isDomain: true,
            dimmed: da.dimmed,
            x: (p.x * 0.5 + 0.5) * cw,
            y: (-p.y * 0.5 + 0.5) * ch,
          });
        }

        // Node labels when enabled or spotlighted
        for (const nd of nodeData) {
          const isImportant =
            st.showLabels ||
            nd.id === st.selectedId ||
            nd.id === st.hoveredId ||
            (hasBridge && st.bridgeSet.has(nd.id)) ||
            nd.note.maturity === 'decree';
          if (!isImportant) continue;
          const p = nd.mesh.position.clone();
          p.y += nd.size + 0.42;
          p.project(camera);
          if (p.z < -1 || p.z > 1) continue;
          const sx = (p.x * 0.5 + 0.5) * cw;
          const sy = (-p.y * 0.5 + 0.5) * ch;
          if (sx < 10 || sx > cw - 10 || sy < 56 || sy > ch - 28) continue;
          nextLabels.push({
            id: nd.id,
            text: nd.note.title.length > 22 ? `${nd.note.title.slice(0, 21)}…` : nd.note.title,
            color: hasBridge && st.bridgeSet.has(nd.id) ? '#f5dca4' : '#e4d8c6',
            active: nd.id === st.selectedId || nd.id === st.hoveredId || (hasBridge && st.bridgeSet.has(nd.id)),
            x: sx,
            y: sy,
          });
        }
        setProjectedLabels(nextLabels);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', cancelGlide);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      controls.dispose();
      hall.dispose();
      renderer.dispose();
    };
  }, [layout3D, visibleEdges, domains, domainFilter, onSelectId, onOpenNote, onWebGLFallback]);

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />

      {/* Projected crisp 3D HUD labels */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {projectedLabels.map((lbl) =>
          lbl.isDomain ? (
            <div
              key={lbl.id}
              style={{
                position: 'absolute',
                left: lbl.x,
                top: lbl.y,
                transform: 'translate(-50%, -50%)',
                fontFamily: 'var(--font-display)',
                fontSize: 9.5,
                letterSpacing: '0.13em',
                color: lbl.color,
                opacity: lbl.dimmed ? 0.2 : 0.78,
                textShadow: '0 1px 8px rgba(0,0,0,0.95)',
                whiteSpace: 'nowrap',
              }}
            >
              {lbl.text}
            </div>
          ) : (
            <div
              key={lbl.id}
              style={{
                position: 'absolute',
                left: lbl.x,
                top: lbl.y,
                transform: 'translate(-50%, -100%)',
                fontSize: lbl.active ? 11 : 9.8,
                fontWeight: lbl.active ? 600 : 400,
                color: lbl.color,
                background: lbl.active ? 'rgba(18,14,12,0.88)' : 'rgba(12,9,8,0.52)',
                border: lbl.active ? '1px solid rgba(200,155,90,0.45)' : '1px solid transparent',
                padding: '1px 5px',
                borderRadius: 3,
                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
                whiteSpace: 'nowrap',
              }}
            >
              {lbl.text}
            </div>
          )
        )}

        {/* Crisp pointer tooltip on hover */}
        {hoveredLabel && (
          <div
            className="rk-hud-panel"
            style={{
              position: 'absolute',
              left: Math.min(window.innerWidth - 260, hoveredLabel.x + 14),
              top: Math.max(60, hoveredLabel.y - 12),
              padding: '6px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              zIndex: 9,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{hoveredLabel.title}</div>
            <div style={{ fontSize: 10, color: hoveredLabel.color, display: 'flex', gap: 6 }}>
              <span>{hoveredLabel.chamber}</span>
              <span style={{ color: 'var(--text-faint)' }}>· {hoveredLabel.deg} links · dbl-click to open</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
