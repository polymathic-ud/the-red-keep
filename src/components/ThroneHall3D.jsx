import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EDGE_TYPE_MAP, MATURITY_MAP } from '../db/schema';

/**
 * Interactive 3D Red Keep Throne Room & Knowledge Constellation (Three.js).
 *  - Atmospheric Great Hall: stepped obsidian dais, stylized Iron Throne blade monolith,
 *    soaring stained-glass rose window light, nave pillars, warm flickering braziers,
 *    engraved bronze floor astrolabe rings, and drifting golden dust motes.
 *  - 3D Knowledge Nodes: evenly distributed around 360° by Chamber, elevated by maturity,
 *    scaled by PageRank centrality, ringed with orbital halos for Decrees/pinned Scrolls.
 *  - Curved 3D Relationship Arcs with bright golden Hidden Bridge spotlighting.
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

  // Smooth camera preset transitions
  useEffect(() => {
    if (!cameraPreset) return;
    if (cameraPreset.mode === 'nave') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 7.2, 21.5);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 2.2, -1.5);
    } else if (cameraPreset.mode === 'top') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 26, 4.5);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 0.5, 0);
    } else if (cameraPreset.mode === 'throne') {
      stateRef.current.camTargetPos = new THREE.Vector3(8.5, 3.8, 12.2);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 2.8, -1.5);
    }
  }, [cameraPreset]);

  // Compute deterministic 3D coordinates for every visible node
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

      // Multi-ring staggered arc spread so crowded Chambers stay readable in 3D
      const sector = (Math.PI * 2) / domCount;
      const maxArc = Math.min(sector * 0.78, Math.max(0.45, members.length * 0.24));
      const rows = members.length > 6 ? 3 : members.length > 3 ? 2 : 1;
      const row = pos % rows;
      const col = Math.floor(pos / rows);
      const colCount = Math.ceil(members.length / rows);
      const offset = colCount <= 1 ? 0 : ((col / (colCount - 1)) - 0.5) * maxArc;

      const matRank = MATURITY_MAP[note.maturity]?.rank || 1;
      const baseRadius = note.pinned ? 4.3 : Math.max(4.6, 10.2 - matRank * 1.15);
      const radius = baseRadius + (row - (rows - 1) / 2) * 1.95;

      const x = Math.cos(baseAngle + offset) * radius;
      const z = Math.sin(baseAngle + offset) * radius;
      const y = 1.65 + matRank * 1.12 + (row * 0.62) + (note.pinned ? 0.55 : 0);

      const cent = vaultIndex.centrality.get(note.id) || 0.2;
      const deg = vaultIndex.undirMap.get(note.id)?.size || 0;
      const size = 0.28 + Math.min(0.42, cent * 0.28 + deg * 0.025);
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
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c0908, 0.024);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 140);
    camera.position.set(0, 7.2, 21.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.maxDistance = 42;
    controls.minDistance = 4.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(0, 2.2, -1.5);
    controls.update();

    // Stop camera glide whenever the user drags
    const cancelGlide = () => {
      stateRef.current.camTargetPos = null;
      stateRef.current.camTargetLook = null;
    };
    controls.addEventListener('start', cancelGlide);

    // ===== Lighting (warm torchlit chiaroscuro + rose-window twilight) =====
    scene.add(new THREE.AmbientLight(0x3a2e25, 1.35));

    const roseKeyLight = new THREE.DirectionalLight(0xf2ba6b, 2.1);
    roseKeyLight.position.set(0, 14, -18);
    scene.add(roseKeyLight);

    const fillLight = new THREE.HemisphereLight(0xc89b5a, 0x1a120f, 0.72);
    scene.add(fillLight);

    const throneGlow = new THREE.PointLight(0xc4453d, 3.2, 20, 1.5);
    throneGlow.position.set(0, 3.2, -0.5);
    scene.add(throneGlow);

    const braziers = [];
    const brazierPositions = [
      [-6.5, 2.4, -7],
      [6.5, 2.4, -7],
      [-8.5, 2.4, 3],
      [8.5, 2.4, 3],
    ];
    for (const [bx, by, bz] of brazierPositions) {
      const pLight = new THREE.PointLight(0xe59648, 2.2, 16, 1.6);
      pLight.position.set(bx, by, bz);
      scene.add(pLight);
      braziers.push({ light: pLight, phase: Math.random() * Math.PI * 2 });
    }

    // ===== Architectural Red Keep Great Hall Geometry =====
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x15110e,
      roughness: 0.78,
      metalness: 0.18,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(32, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);

    // Engraved bronze concentric astrolabe floor rings
    for (const [r, op] of [[4.2, 0.42], [7.8, 0.24], [11.6, 0.16], [15.4, 0.08]]) {
      const ringGeo = new THREE.RingGeometry(r - 0.035, r + 0.035, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xc89b5a,
        transparent: true,
        opacity: op,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01;
      scene.add(ring);
    }

    // Radial chamber floor spokes + glowing chamber plinth beacons
    const domCount = Math.max(1, domains.length);
    const domainLabelAnchors = [];
    domains.forEach((dom, i) => {
      const angle = (i / domCount) * Math.PI * 2 - Math.PI / 2;
      const sx = Math.cos(angle) * 14.2;
      const sz = Math.sin(angle) * 14.2;
      const spokeGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(angle) * 2.4, 0.03, Math.sin(angle) * 2.4),
        new THREE.Vector3(sx, 0.03, sz),
      ]);
      const spoke = new THREE.Line(
        spokeGeo,
        new THREE.LineBasicMaterial({ color: new THREE.Color(dom.color || '#c89b5a'), transparent: true, opacity: 0.22 })
      );
      scene.add(spoke);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.34, 0.24, 16),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(dom.color || '#c89b5a'),
          emissive: new THREE.Color(dom.color || '#c89b5a'),
          emissiveIntensity: 0.65,
          roughness: 0.4,
        })
      );
      beacon.position.set(Math.cos(angle) * 12.6, 0.12, Math.sin(angle) * 12.6);
      scene.add(beacon);

      domainLabelAnchors.push({
        id: `dom_${dom.id}`,
        text: dom.name.toUpperCase(),
        color: dom.color,
        isDomain: true,
        pos: new THREE.Vector3(Math.cos(angle) * 13.4, 0.55, Math.sin(angle) * 13.4),
        dimmed: Boolean(domainFilter && domainFilter !== dom.id),
      });
    });

    // Stepped Obsidian Dais & Stylized Iron Throne Blade Monolith at (0,0,0)
    const daisMat = new THREE.MeshStandardMaterial({ color: 0x1c1613, roughness: 0.68, metalness: 0.28 });
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.32, 8), daisMat);
    step1.position.y = 0.16;
    scene.add(step1);
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.0, 0.34, 8), daisMat);
    step2.position.y = 0.48;
    scene.add(step2);

    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x2f2a28, metalness: 0.85, roughness: 0.32 });
    const throneGroup = new THREE.Group();
    throneGroup.position.set(0, 0.65, 0);
    // Fan of forged blades rising from the seat
    const bladeCount = 13;
    for (let i = 0; i < bladeCount; i++) {
      const t = (i / (bladeCount - 1)) - 0.5;
      const bh = 2.9 - Math.abs(t) * 1.35 + (i % 2 === 0 ? 0.28 : 0);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, bh, 4), bladeMat);
      blade.position.set(t * 1.25, bh / 2 + 0.35, -0.35 + Math.abs(t) * 0.25);
      blade.rotation.z = -t * 0.38;
      blade.rotation.x = -0.14;
      throneGroup.add(blade);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.82), bladeMat);
    seat.position.set(0, 0.36, 0.05);
    throneGroup.add(seat);
    scene.add(throneGroup);

    // Towering Nave Pillars framing the throne room
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x241a16, roughness: 0.88, metalness: 0.12 });
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const px = side * 15.5;
      const pz = -10 + row * 9;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.9, 17, 10), pillarMat);
      pillar.position.set(px, 8.5, pz);
      scene.add(pillar);
    }

    // Soaring Stained-Glass Rose Window halo far down the central nave
    const roseWindow = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xdca158, transparent: true, opacity: 0.18 })
    );
    roseWindow.position.set(0, 8.5, -24);
    scene.add(roseWindow);
    const roseFrame = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.35, 32),
      new THREE.MeshBasicMaterial({ color: 0x8f2c26, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
    );
    roseFrame.position.set(0, 8.5, -23.9);
    scene.add(roseFrame);

    // Drifting golden ember/dust motes in 3D space
    const moteCount = 240;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 34;
      motePos[i * 3 + 1] = 0.6 + Math.random() * 14;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xe6be7e,
      size: 0.11,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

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

      // Flicker warm torchlight braziers gently
      for (const b of braziers) {
        b.light.intensity = 2.0 + Math.sin(t * 5.2 + b.phase) * 0.25 + Math.cos(t * 11.4 + b.phase) * 0.1;
      }

      // Gently drift dust motes upward
      const posAttr = moteGeo.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        let my = posAttr.getY(i) + 0.004;
        if (my > 14.6) my = 0.6;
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
