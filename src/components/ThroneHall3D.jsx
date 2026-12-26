import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EDGE_TYPE_MAP, MATURITY_MAP } from '../db/schema';
import { buildRedKeepHall, createHallEnvironment } from '../engine/redKeepScene';

/**
 * Interactive 3D Red Keep Throne Room & Knowledge Constellation (Three.js).
 *  - Authentic HBO-inspired Red Keep Great Hall (via redKeepScene.js) with real
 *    PMREM metallic reflections, faithful North-dais overlapping-broadblade Iron Throne,
 *    clustered Gothic piers, stained-glass lancets, diagonal sunbeams & floor light pools,
 *    soft flickering flame sprites, swaying banners, and 360° enclosed South Great Doors.
 *  - Jewel-like luminous knowledge crystal nodes floating cleanly in the nave air in
 *    front of the Iron Throne so the room always shines unobstructed.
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
  showNodes = true,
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

  const stateRef = useRef({
    selectedId,
    hoveredId: null,
    showLabels,
    showNodes,
    bridgePath,
    bridgeSet,
    bridgeEdgeSet,
    vaultIndex,
    camTargetPos: null,
    camTargetLook: null,
    autoDrift,
  });

  useEffect(() => {
    stateRef.current.selectedId = selectedId;
    stateRef.current.showLabels = showLabels;
    stateRef.current.showNodes = showNodes;
    stateRef.current.bridgePath = bridgePath;
    stateRef.current.bridgeSet = bridgeSet;
    stateRef.current.bridgeEdgeSet = bridgeEdgeSet;
    stateRef.current.vaultIndex = vaultIndex;
    stateRef.current.autoDrift = autoDrift;
  }, [selectedId, showLabels, showNodes, bridgePath, bridgeSet, bridgeEdgeSet, vaultIndex, autoDrift]);

  // Camera presets framed specifically for the North-dais Iron Throne & enclosed nave
  useEffect(() => {
    if (!cameraPreset) return;
    if (cameraPreset.mode === 'nave') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 5.8, 17.5);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 5.2, -13.5);
    } else if (cameraPreset.mode === 'top') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 21.4, 7.5);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 1.8, -5.5);
    } else if (cameraPreset.mode === 'throne') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 4.45, -7.8);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 4.95, -16.4);
    }
  }, [cameraPreset]);

  // Compute sleek arc constellation coordinates hovering gracefully in the central nave
  // (leaving the central sightline to the Iron Throne completely clear!)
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

      const sector = (Math.PI * 2) / domCount;
      const maxArc = Math.min(sector * 0.78, Math.max(0.45, members.length * 0.24));
      const rows = members.length > 6 ? 3 : members.length > 3 ? 2 : 1;
      const row = pos % rows;
      const col = Math.floor(pos / rows);
      const colCount = Math.ceil(members.length / rows);
      const offset = colCount <= 1 ? 0 : ((col / (colCount - 1)) - 0.5) * maxArc;

      const matRank = MATURITY_MAP[note.maturity]?.rank || 1;
      // Wide elliptical halo hovering cleanly in the open nave air in front of the Iron Throne
      const radiusX = (note.pinned ? 6.2 : 9.4 - matRank * 0.65) + (row - (rows - 1) / 2) * 1.5;
      const radiusZ = (note.pinned ? 4.4 : 6.8 - matRank * 0.45) + (row - (rows - 1) / 2) * 1.1;

      const x = Math.cos(baseAngle + offset) * radiusX;
      const z = Math.sin(baseAngle + offset) * radiusZ - 1.2;
      const y = 3.2 + matRank * 0.95 + (row * 0.55) + (note.pinned ? 0.45 : 0);

      const cent = vaultIndex.centrality.get(note.id) || 0.2;
      const deg = vaultIndex.undirMap.get(note.id)?.size || 0;
      // Crisp luminous jewel sizes (no giant pastel beach balls!)
      const size = 0.2 + Math.min(0.24, cent * 0.16 + deg * 0.015);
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
    renderer.toneMappingExposure = 1.22;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f0907);
    scene.fog = new THREE.FogExp2(0x160d09, 0.0155);

    // Crucial: real procedural PMREM reflection map so Iron Throne steel gleams!
    const envRT = createHallEnvironment(renderer);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 150);
    camera.position.set(0, 5.8, 17.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.maxDistance = 23.5;
    controls.minDistance = 4.5;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(0, 5.2, -13.5);
    controls.update();

    const cancelGlide = () => {
      stateRef.current.camTargetPos = null;
      stateRef.current.camTargetLook = null;
    };
    controls.addEventListener('start', cancelGlide);

    // ===== Rich Cinematic Lighting =====
    scene.add(new THREE.AmbientLight(0x523929, 0.95));

    // Strong King's Landing golden sunlight angled from the high right lancets onto the Throne!
    const sunKey = new THREE.DirectionalLight(0xffcf7a, 2.8);
    sunKey.position.set(16, 18, -2);
    scene.add(sunKey);

    // Subtle cool moonlight fill from the South doors carving razor edges on dark steel
    const coolRim = new THREE.DirectionalLight(0xa3bad4, 0.85);
    coolRim.position.set(-10, 12, 22);
    scene.add(coolRim);

    scene.add(new THREE.HemisphereLight(0xd9a664, 0x24130d, 0.7));

    // Warm golden backlight directly behind the Iron Throne blades
    const throneBack = new THREE.PointLight(0xffcf88, 5.4, 24, 1.25);
    throneBack.position.set(0, 6.4, -19.2);
    scene.add(throneBack);

    const throneFront = new THREE.PointLight(0xffe0b8, 5.2, 18, 1.3);
    throneFront.position.set(0.8, 5.6, -11.4);
    scene.add(throneFront);

    // Subtle cool side edge light revealing the forged steel blade bevels & X-crossed skirt
    const throneRimLeft = new THREE.PointLight(0xb8cbe0, 3.0, 14, 1.4);
    throneRimLeft.position.set(-4.2, 4.8, -13.2);
    scene.add(throneRimLeft);

    // ===== Build Authentic Red Keep Great Hall =====
    const hall = buildRedKeepHall(scene, domains, domainFilter);
    const { braziers, chandeliers, banners, moteGeo, moteCount, domainLabelAnchors, flameTex } = hall;

    // ===== Floating Luminous Crystal / Star Knowledge Nodes =====
    const graphGroup = new THREE.Group();
    scene.add(graphGroup);
    const nodeMeshes = [];
    const nodeData = [];

    const crystalGeo = new THREE.OctahedronGeometry(1, 1);
    const haloGeo = new THREE.TorusGeometry(1.65, 0.055, 8, 32);

    for (const n of layout3D.nodes) {
      const col = new THREE.Color(n.domain?.color || '#c89b5a');
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: n.note.maturity === 'decree' ? 1.15 : n.note.maturity === 'tome' ? 0.78 : 0.55,
        roughness: 0.16,
        metalness: 0.65,
        transparent: true,
        opacity: 0.94,
      });
      const mesh = new THREE.Mesh(crystalGeo, mat);
      mesh.position.copy(n.pos);
      mesh.scale.setScalar(n.size);
      mesh.userData = { noteId: n.id, baseColor: col, baseSize: n.size };
      graphGroup.add(mesh);

      // Soft magical star-glow sprite halo
      const glowMat = new THREE.SpriteMaterial({
        map: flameTex,
        color: col,
        transparent: true,
        opacity: n.note.maturity === 'decree' ? 0.55 : 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar(3.6);
      mesh.add(glow);

      let halo = null;
      if (n.note.maturity === 'decree' || n.note.pinned) {
        const hMat = new THREE.MeshBasicMaterial({
          color: 0xf4cf86,
          transparent: true,
          opacity: 0.78,
        });
        halo = new THREE.Mesh(haloGeo, hMat);
        halo.rotation.x = Math.PI / 2.2;
        mesh.add(halo);
      }

      nodeMeshes.push(mesh);
      nodeData.push({ ...n, mesh, halo, glow, basePos: n.pos.clone(), phase: Math.random() * Math.PI * 2 });
    }

    // ===== Delicate Curved 3D Relationship Arcs =====
    const edgeLines = [];
    for (const e of visibleEdges) {
      const a = layout3D.posMap.get(e.sourceId);
      const b = layout3D.posMap.get(e.targetId);
      if (!a || !b) continue;

      const meta = EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links;
      const dist = a.distanceTo(b);
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y += Math.min(3.2, dist * 0.18 + 0.45);

      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const points = curve.getPoints(24);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(meta.color),
        transparent: true,
        opacity: e.implicit ? 0.16 : 0.42,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      graphGroup.add(line);
      edgeLines.push({ edge: e, line, mat: lineMat, baseColor: new THREE.Color(meta.color), baseOpacity: e.implicit ? 0.16 : 0.42 });
    }

    // ===== Pointer Raycasting =====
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
      if (!stateRef.current.showNodes) {
        setHoveredLabel(null);
        return;
      }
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
      if (!stateRef.current.showNodes) return;
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) onSelectId?.(hits[0].object.userData.noteId);
      else onSelectId?.(null);
    };

    const onDoubleClick = (ev) => {
      if (!stateRef.current.showNodes) return;
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) onOpenNote?.(hits[0].object.userData.noteId);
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
    const goldColor = new THREE.Color(0xf6d388);
    let frameCount = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const st = stateRef.current;

      graphGroup.visible = Boolean(st.showNodes);

      controls.autoRotate = Boolean(st.autoDrift && !st.selectedId);
      controls.autoRotateSpeed = 0.34;

      if (st.camTargetPos && st.camTargetLook) {
        camera.position.lerp(st.camTargetPos, 0.08);
        controls.target.lerp(st.camTargetLook, 0.08);
        if (camera.position.distanceTo(st.camTargetPos) < 0.08) {
          st.camTargetPos = null;
          st.camTargetLook = null;
        }
      }
      controls.update();

      // Strict per-frame bounding-box lock so camera NEVER leaves the Red Keep Great Hall
      controls.target.x = Math.max(-8.0, Math.min(8.0, controls.target.x));
      controls.target.y = Math.max(1.2, Math.min(10.5, controls.target.y));
      controls.target.z = Math.max(-17.5, Math.min(8.0, controls.target.z));

      camera.position.x = Math.max(-13.8, Math.min(13.8, camera.position.x));
      camera.position.y = Math.max(1.6, Math.min(21.8, camera.position.y));
      camera.position.z = Math.max(-20.2, Math.min(21.6, camera.position.z));

      // Animate soft additive flame sprites inside every brazier
      for (const b of braziers) {
        const flick = Math.sin(t * 6.4 + b.phase) * 0.14 + Math.cos(t * 13.7 + b.phase) * 0.07;
        if (b.light) b.light.intensity = 3.5 + flick * 2.8;
        for (const fs of b.sprites) {
          const sx = fs.baseS * (0.82 + Math.sin(t * 8.2 + b.phase + fs.offset) * 0.12);
          const sy = fs.baseS * (1.3 + flick * 0.9);
          fs.sprite.scale.set(sx, sy, 1);
        }
      }

      for (const ch of chandeliers) {
        ch.light.intensity = 2.1 + Math.sin(t * 4.5 + ch.phase) * 0.2;
      }

      for (const bn of banners) {
        bn.group.rotation.x = Math.sin(t * 0.8 + bn.phase) * 0.032;
      }

      const posAttr = moteGeo.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        let my = posAttr.getY(i) + 0.005;
        if (my > 17.5) my = 0.6;
        posAttr.setY(i, my);
      }
      posAttr.needsUpdate = true;

      // Spotlight active ego-network / Hidden Bridge
      const focusId = st.hoveredId || st.selectedId;
      const focusNeighbors = focusId ? st.vaultIndex.undirMap.get(focusId) || new Set() : null;
      const hasBridge = Boolean(st.bridgePath && st.bridgePath.length > 1);

      for (const nd of nodeData) {
        const isSel = nd.id === st.selectedId;
        const isHov = nd.id === st.hoveredId;
        const isBr = hasBridge && st.bridgeSet.has(nd.id);
        const isNb = focusNeighbors ? focusNeighbors.has(nd.id) : false;

        nd.mesh.position.y = nd.basePos.y + Math.sin(t * 1.1 + nd.phase) * 0.09;
        nd.mesh.rotation.y = t * 0.4 + nd.phase;
        if (nd.halo) nd.halo.rotation.z = t * 0.5 + nd.phase;

        let targetOp = 0.94;
        let targetEm = nd.note.maturity === 'decree' ? 1.15 : nd.note.maturity === 'tome' ? 0.78 : 0.55;
        let targetScale = nd.size;

        if (hasBridge) {
          targetOp = isBr ? 1 : 0.14;
          targetEm = isBr ? 1.65 : 0.12;
          targetScale = isBr ? nd.size * 1.3 : nd.size * 0.85;
        } else if (focusId) {
          const lit = isSel || isHov || isNb;
          targetOp = lit ? 1 : 0.16;
          targetEm = isSel || isHov ? 1.7 : isNb ? 0.95 : 0.1;
          targetScale = isSel || isHov ? nd.size * 1.42 : nd.size;
        }

        nd.mesh.material.opacity += (targetOp - nd.mesh.material.opacity) * 0.18;
        nd.mesh.material.emissiveIntensity += (targetEm - nd.mesh.material.emissiveIntensity) * 0.18;
        nd.mesh.material.color.copy(isBr ? goldColor : nd.mesh.userData.baseColor);
        nd.mesh.material.emissive.copy(isBr ? goldColor : nd.mesh.userData.baseColor);
        nd.glow.material.opacity = targetOp * (isSel || isHov || isBr ? 0.78 : nd.note.maturity === 'decree' ? 0.5 : 0.28);
        const s = nd.mesh.scale.x + (targetScale - nd.mesh.scale.x) * 0.18;
        nd.mesh.scale.setScalar(s);
      }

      for (const el of edgeLines) {
        const isBr = hasBridge && st.bridgeEdgeSet.has(`${el.edge.sourceId}|${el.edge.targetId}`);
        const isFocus = focusId && (el.edge.sourceId === focusId || el.edge.targetId === focusId);

        let targetOp = el.baseOpacity;
        if (hasBridge) targetOp = isBr ? 0.98 : 0.025;
        else if (focusId) targetOp = isFocus ? 0.92 : 0.03;

        el.mat.opacity += (targetOp - el.mat.opacity) * 0.18;
        el.mat.color.copy(isBr ? goldColor : el.baseColor);
      }

      renderer.render(scene, camera);

      if (frameCount++ % 3 === 0) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nextLabels = [];

        if (st.showNodes) {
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

          for (const nd of nodeData) {
            const isImportant =
              st.showLabels ||
              nd.id === st.selectedId ||
              nd.id === st.hoveredId ||
              (hasBridge && st.bridgeSet.has(nd.id));
            if (!isImportant) continue;
            const p = nd.mesh.position.clone();
            p.y += nd.size + 0.38;
            p.project(camera);
            if (p.z < -1 || p.z > 1) continue;
            const sx = (p.x * 0.5 + 0.5) * cw;
            const sy = (-p.y * 0.5 + 0.5) * ch;
            if (sx < 10 || sx > cw - 10 || sy < 56 || sy > ch - 28) continue;
            nextLabels.push({
              id: nd.id,
              text: nd.note.title.length > 22 ? `${nd.note.title.slice(0, 21)}…` : nd.note.title,
              color: hasBridge && st.bridgeSet.has(nd.id) ? '#f6d892' : '#ece0ce',
              active: nd.id === st.selectedId || nd.id === st.hoveredId || (hasBridge && st.bridgeSet.has(nd.id)),
              x: sx,
              y: sy,
            });
          }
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
      envRT.dispose();
      renderer.dispose();
    };
  }, [layout3D, visibleEdges, domains, domainFilter, onSelectId, onOpenNote, onWebGLFallback]);

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />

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
                opacity: lbl.dimmed ? 0.18 : 0.72,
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
                background: lbl.active ? 'rgba(18,14,12,0.9)' : 'rgba(12,9,8,0.58)',
                border: lbl.active ? '1px solid rgba(200,155,90,0.45)' : '1px solid transparent',
                padding: '1px 6px',
                borderRadius: 3,
                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
                whiteSpace: 'nowrap',
              }}
            >
              {lbl.text}
            </div>
          )
        )}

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
