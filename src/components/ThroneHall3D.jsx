import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EDGE_TYPE_MAP as DEFAULT_EDGE_TYPE_MAP, MATURITY_MAP as DEFAULT_MATURITY_MAP } from '../db/schema';
import { buildRedKeepHall, createHallEnvironment } from '../engine/redKeepScene';

const COSMIC_CENTER_Z = -2.5;
const THRONE_CROWN_POS = new THREE.Vector3(0, 8.0, -10.2);
const MAX_THREAD_NODES = 32;
const MAX_REST_LABELS = 56;

// Simple fast screen-space vertical de-collision so active thread labels stay razor readable
function resolveLabelCollisions(labels) {
  const sorted = [...labels].sort((a, b) => a.y - b.y);
  const placed = [];
  for (const lbl of sorted) {
    if (lbl.isDomain) {
      placed.push(lbl);
      continue;
    }
    let y = lbl.y;
    for (let attempt = 0; attempt < 6; attempt++) {
      const hit = placed.find(
        (p) => !p.isDomain && Math.abs(p.x - lbl.x) < 150 && Math.abs(p.y - y) < 24
      );
      if (!hit) break;
      y = hit.y + 26;
    }
    placed.push({ ...lbl, y });
  }
  return placed;
}

/**
 * Interactive 3D Red Keep Sanctum & Expanding Outer-Space Sectoral Observatory.
 *  - Full 360° lateral AND vertical orbit/pan (can soar above, around, and beneath the Sanctum)
 *  - WASD / Arrow / Q & E free flight across deep space
 *  - Auto-expanding outer-space radius (zero clumping even with thousands of sources)
 *  - Click any source to pull its relationship thread wide & readable right across the Throne
 *  - Click any Sector label to warp smoothly out into that Sector cluster
 */
export function ThroneHall3D({
  visibleNotes,
  visibleEdges,
  domains,
  domainMap,
  vaultIndex,
  maturityMap: MATURITY_MAP = DEFAULT_MATURITY_MAP,
  edgeTypeMap: EDGE_TYPE_MAP = DEFAULT_EDGE_TYPE_MAP,
  selectedId,
  threadDepth = 1,
  onSelectId,
  onOpenNote,
  onFocusSector,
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
    threadDepth,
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
    sectorAnchors: [],
  });

  useEffect(() => {
    stateRef.current.selectedId = selectedId;
    stateRef.current.threadDepth = threadDepth;
    stateRef.current.showLabels = showLabels;
    stateRef.current.showNodes = showNodes;
    stateRef.current.bridgePath = bridgePath;
    stateRef.current.bridgeSet = bridgeSet;
    stateRef.current.bridgeEdgeSet = bridgeEdgeSet;
    stateRef.current.vaultIndex = vaultIndex;
    stateRef.current.autoDrift = autoDrift;
  }, [selectedId, threadDepth, showLabels, showNodes, bridgePath, bridgeSet, bridgeEdgeSet, vaultIndex, autoDrift]);

  // Dynamic universe scale so hundreds/thousands of sources expand organically with generous spacing!
  const outerRadius = useMemo(() => {
    return Math.max(96, Math.round(62 + Math.sqrt(Math.max(1, visibleNotes.length)) * 8.2));
  }, [visibleNotes.length]);

  // Camera presets including full vertical Under view & Warp-to-Sector!
  useEffect(() => {
    if (!cameraPreset) return;
    if (cameraPreset.mode === 'sanctum' || cameraPreset.mode === 'nave') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 14.5, 42.0);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 4.8, -10.5);
    } else if (cameraPreset.mode === 'cosmos' || cameraPreset.mode === 'top') {
      const dist = Math.max(72, outerRadius * 0.85);
      stateRef.current.camTargetPos = new THREE.Vector3(0, dist * 0.72, dist * 0.84);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 1.5, COSMIC_CENTER_Z);
    } else if (cameraPreset.mode === 'under') {
      stateRef.current.camTargetPos = new THREE.Vector3(18, -22, 46);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 4.5, -6);
    } else if (cameraPreset.mode === 'throne') {
      stateRef.current.camTargetPos = new THREE.Vector3(0, 5.2, 6.5);
      stateRef.current.camTargetLook = new THREE.Vector3(0, 6.2, -11.5);
    } else if (cameraPreset.mode === 'sector' && cameraPreset.domainId) {
      const anchor = stateRef.current.sectorAnchors.find((a) => a.id === `dom_${cameraPreset.domainId}`);
      if (anchor) {
        const dir = new THREE.Vector3(anchor.pos.x, 0, anchor.pos.z - COSMIC_CENTER_Z).normalize();
        stateRef.current.camTargetPos = new THREE.Vector3(
          anchor.pos.x + dir.x * 24,
          anchor.pos.y + 18,
          anchor.pos.z + dir.z * 24
        );
        stateRef.current.camTargetLook = anchor.pos.clone();
      }
    }
  }, [cameraPreset, outerRadius]);

  // Auto-expanding 3D Sectoral Constellation layout with zero clumping!
  const layout3D = useMemo(() => {
    const domGroups = new Map();
    for (const d of domains) domGroups.set(d.id, []);
    for (const n of visibleNotes) {
      if (!domGroups.has(n.domainId)) domGroups.set(n.domainId, []);
      domGroups.get(n.domainId).push(n);
    }

    const domCount = Math.max(1, domains.length);
    const sectorStep = (Math.PI * 2) / domCount;
    const nodeIndexMap = new Map();
    const sectorCounts = new Map();
    for (const d of domains) sectorCounts.set(d.id, (domGroups.get(d.id) || []).length);

    const nodes = visibleNotes.map((note, idx) => {
      const rawIdx = domains.findIndex((d) => d.id === note.domainId);
      const domIdx = rawIdx >= 0 ? rawIdx : 0;
      const centerAngle = (domIdx / domCount) * Math.PI * 2 - Math.PI / 2;
      const members = domGroups.get(rawIdx >= 0 ? note.domainId : domains[0]?.id) || [note];
      const posInSector = Math.max(0, members.indexOf(note));
      const count = Math.max(1, members.length);

      const seed = (posInSector + 1) * 127.1 + (domIdx + 1) * 311.7;
      const hash = (k) => {
        const v = Math.sin(seed + k * 74.7) * 43758.5453;
        return v - Math.floor(v);
      };

      // Golden-angle Fibonacci spacing across radial + vertical shells (scales cleanly to thousands!)
      const bandT = count <= 1 ? 0.3 : (posInSector + 0.5) / count;
      const goldenFrac = (posInSector * 0.61803398875) % 1;
      const arcSpread = sectorStep * 0.8;
      const angle = centerAngle + (goldenFrac - 0.5) * arcSpread;
      const minR = 30;
      const maxR = Math.max(66, outerRadius * 0.92);
      const radius = minR + Math.sqrt(bandT) * (maxR - minR);

      // Generous 3D vertical layering so neighboring sources never stick side-by-side
      const matRank = MATURITY_MAP[note.maturity]?.rank || 1;
      const shellSpread = count > 24 ? Math.min(34, 8 + Math.sqrt(count) * 2.2) : 9;
      const y = (hash(2) - 0.5) * shellSpread + (matRank - 2) * 2.8 + 4.5;

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius + COSMIC_CENTER_Z;

      const cent = vaultIndex.centrality.get(note.id) || 0.2;
      const deg = vaultIndex.undirMap.get(note.id)?.size || 0;
      const baseSize = 0.32 + Math.min(0.46, cent * 0.26 + deg * 0.022) + (note.maturity === 'decree' ? 0.14 : 0);
      const domain = domainMap.get(note.domainId) || domains[0];

      const restPos = new THREE.Vector3(x, y, z);
      nodeIndexMap.set(note.id, idx);
      return {
        id: note.id,
        idx,
        note,
        domain,
        restPos,
        currPos: restPos.clone(),
        targetPos: restPos.clone(),
        baseSize,
        currSize: baseSize,
        baseColor: new THREE.Color(domain?.color || '#c89b5a'),
        cent,
        deg,
        phase: hash(3) * Math.PI * 2,
      };
    });

    return { nodes, nodeIndexMap, sectorCounts };
  }, [visibleNotes, domains, domainMap, vaultIndex, outerRadius, MATURITY_MAP]);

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
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);
    scene.fog = new THREE.FogExp2(0x050712, Math.max(0.0018, 0.42 / outerRadius));

    const envRT = createHallEnvironment(renderer);
    scene.environment = envRT.texture;

    const farClip = Math.max(480, outerRadius * 5.2);
    const camera = new THREE.PerspectiveCamera(48, w / h, 0.2, farClip);
    camera.position.set(0, 14.5, 42.0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.screenSpacePanning = true; // True lateral + vertical panning!
    controls.maxDistance = outerRadius * 1.45;
    controls.minDistance = 4.2;
    // FULL 360° lateral AND vertical orbit (can fly over top AND underneath!)
    controls.minPolarAngle = 0.04;
    controls.maxPolarAngle = Math.PI - 0.06;
    controls.target.set(0, 4.8, -10.5);
    controls.update();

    const cancelGlide = () => {
      stateRef.current.camTargetPos = null;
      stateRef.current.camTargetLook = null;
    };
    controls.addEventListener('start', cancelGlide);

    // ===== Keyboard Free-Flight (WASD / Arrows / Q & E vertical / R reset) =====
    const keysDown = new Set();
    const isTypingTarget = (el) =>
      el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

    const onKeyDown = (ev) => {
      if (isTypingTarget(document.activeElement)) return;
      const k = ev.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysDown.add(k);
        cancelGlide();
      } else if (k === 'r') {
        stateRef.current.camTargetPos = new THREE.Vector3(0, 14.5, 42.0);
        stateRef.current.camTargetLook = new THREE.Vector3(0, 4.8, -10.5);
      } else if (k === 'escape') {
        onSelectId?.(null);
      }
    };
    const onKeyUp = (ev) => keysDown.delete(ev.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // ===== Cinematic Sanctuary + Cosmic Rim Lighting =====
    scene.add(new THREE.AmbientLight(0x524658, 0.85));

    const sunKey = new THREE.DirectionalLight(0xffd592, 2.5);
    sunKey.position.set(22, 32, 10);
    scene.add(sunKey);

    const coolRim = new THREE.DirectionalLight(0x9ab4e2, 1.05);
    coolRim.position.set(-18, 22, 36);
    scene.add(coolRim);

    scene.add(new THREE.HemisphereLight(0xaec4e8, 0x261510, 0.65));

    const throneBack = new THREE.PointLight(0xffcf88, 5.8, 30, 1.25);
    throneBack.position.set(0, 6.4, -15.5);
    scene.add(throneBack);

    const throneFront = new THREE.PointLight(0xffe0b8, 5.4, 24, 1.3);
    throneFront.position.set(0.8, 5.6, -7.2);
    scene.add(throneFront);

    const throneRimLeft = new THREE.PointLight(0xb8cbe0, 3.2, 18, 1.4);
    throneRimLeft.position.set(-4.2, 4.8, -9.2);
    scene.add(throneRimLeft);

    // ===== Build Grand Celestial Red Keep Sanctum =====
    const hall = buildRedKeepHall(scene, domains, domainFilter, { outerRadius });
    const { braziers, chandeliers, banners, moteGeo, moteCount, starField, domainLabelAnchors, flameTex } = hall;
    stateRef.current.sectorAnchors = domainLabelAnchors;

    // ===== High-Performance GPU Instanced Nodes =====
    const graphGroup = new THREE.Group();
    scene.add(graphGroup);

    const nodeCount = Math.max(0, layout3D.nodes.length);
    const crystalGeo = new THREE.OctahedronGeometry(1, 0);
    const crystalMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      fog: false,
    });
    const instancedNodes = nodeCount > 0 ? new THREE.InstancedMesh(crystalGeo, crystalMat, nodeCount) : null;
    if (instancedNodes) {
      instancedNodes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      instancedNodes.frustumCulled = false;
      graphGroup.add(instancedNodes);
    }

    // Soft additive star-glow halo for every source (1 Points draw call)
    const glowPos = new Float32Array(Math.max(1, nodeCount) * 3);
    const glowCols = new Float32Array(Math.max(1, nodeCount) * 3);
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
    glowGeo.setAttribute('color', new THREE.BufferAttribute(glowCols, 3));
    const glowMat = new THREE.PointsMaterial({
      size: 2.5,
      map: flameTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const glowPoints = nodeCount > 0 ? new THREE.Points(glowGeo, glowMat) : null;
    if (glowPoints) {
      glowPoints.frustumCulled = false;
      graphGroup.add(glowPoints);
    }

    // ===== Resting Outer-Space Edges =====
    const segPositions = [];
    const segColors = [];
    const restingPairs = [];
    for (const e of visibleEdges) {
      const si = layout3D.nodeIndexMap.get(e.sourceId);
      const ti = layout3D.nodeIndexMap.get(e.targetId);
      if (si === undefined || ti === undefined) continue;
      const na = layout3D.nodes[si];
      const nb = layout3D.nodes[ti];
      const meta = EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links;
      const ec = new THREE.Color(meta.color);
      segPositions.push(na.restPos.x, na.restPos.y, na.restPos.z, nb.restPos.x, nb.restPos.y, nb.restPos.z);
      segColors.push(ec.r, ec.g, ec.b, ec.r, ec.g, ec.b);
      restingPairs.push({ si, ti, e });
    }
    const restEdgeGeo = new THREE.BufferGeometry();
    if (segPositions.length > 0) {
      restEdgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(segPositions, 3));
      restEdgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(segColors, 3));
    }
    const restEdgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      fog: false,
    });
    const restEdgeMesh = segPositions.length > 0 ? new THREE.LineSegments(restEdgeGeo, restEdgeMat) : null;
    if (restEdgeMesh) graphGroup.add(restEdgeMesh);

    // ===== Active Thread Conduit Lines (spread wide & readable across the Throne!) =====
    const threadGroup = new THREE.Group();
    graphGroup.add(threadGroup);
    let activeThreadKey = '';
    let activeThreadLines = [];
    let activeThreadSet = new Set();
    let activeFocusId = null;

    const clearThreadLines = () => {
      for (const tl of activeThreadLines) {
        threadGroup.remove(tl.line);
        tl.geo.dispose();
        tl.mat.dispose();
      }
      activeThreadLines = [];
    };

    const goldColor = new THREE.Color(0xf6d388);
    const dimStarColor = new THREE.Color(0x52607a);
    const tmpColor = new THREE.Color();
    const dummy = new THREE.Object3D();

    const rebuildActiveThread = (st) => {
      const hasBridge = Boolean(st.bridgePath && st.bridgePath.length > 1);
      const focusId = st.selectedId;
      const key = hasBridge
        ? `B:${st.bridgePath.join('|')}`
        : focusId
          ? `F:${focusId}:${st.threadDepth}`
          : 'NONE';

      if (key === activeThreadKey) return;
      activeThreadKey = key;
      clearThreadLines();
      activeThreadSet = new Set();
      activeFocusId = focusId;

      for (const n of layout3D.nodes) n.targetPos.copy(n.restPos);

      if (hasBridge) {
        const ordered = st.bridgePath
          .map((id) => layout3D.nodeIndexMap.get(id))
          .filter((i) => i !== undefined);

        const spanX = Math.min(18, Math.max(9.5, ordered.length * 4.4));
        ordered.forEach((ni, k) => {
          const nd = layout3D.nodes[ni];
          activeThreadSet.add(nd.id);
          const u = ordered.length <= 1 ? 0 : (k / (ordered.length - 1)) * 2 - 1;
          nd.targetPos.set(
            u * spanX,
            6.8 + (1 - Math.abs(u)) * 2.1 + (k % 2 === 0 ? 0.6 : -0.6),
            -9.4 + Math.abs(u) * 4.2
          );
        });

        for (let k = 0; k < ordered.length - 1; k++) {
          const a = layout3D.nodes[ordered[k]];
          const b = layout3D.nodes[ordered[k + 1]];
          const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 24 }, () => new THREE.Vector3()));
          const mat = new THREE.LineBasicMaterial({ color: goldColor, transparent: true, opacity: 0.96, fog: false });
          const line = new THREE.Line(geo, mat);
          threadGroup.add(line);
          activeThreadLines.push({ a, b, geo, mat });
        }
        return;
      }

      if (!focusId || !layout3D.nodeIndexMap.has(focusId)) return;

      const focalNode = layout3D.nodes[layout3D.nodeIndexMap.get(focusId)];
      activeThreadSet.add(focusId);
      focalNode.targetPos.copy(THRONE_CROWN_POS);

      const visited = new Map([[focusId, 0]]);
      const queue = [focusId];
      const hop1 = [];
      const hop2 = [];

      while (queue.length > 0 && visited.size < MAX_THREAD_NODES) {
        const curr = queue.shift();
        const depth = visited.get(curr);
        if (depth >= st.threadDepth) continue;
        const nbs = st.vaultIndex.undirMap.get(curr) || new Set();
        for (const nb of nbs) {
          if (visited.has(nb) || !layout3D.nodeIndexMap.has(nb)) continue;
          if (visited.size >= MAX_THREAD_NODES) break;
          visited.set(nb, depth + 1);
          activeThreadSet.add(nb);
          queue.push(nb);
          if (depth + 1 === 1) hop1.push(nb);
          else hop2.push(nb);
        }
      }

      // Generous wide amphitheater spacing for 1-Hop neighbors (super easy to read & click!)
      const h1rx = Math.min(24, Math.max(13, hop1.length * 2.5));
      const h1rz = Math.min(14, Math.max(8, hop1.length * 1.4));
      hop1.forEach((id, k) => {
        const nd = layout3D.nodes[layout3D.nodeIndexMap.get(id)];
        const u = hop1.length === 1 ? 0 : (k / (hop1.length - 1)) * 2 - 1;
        const angle = u * 1.24;
        const rowOffset = k % 3 === 0 ? 0 : k % 3 === 1 ? 2.6 : -2.2;
        nd.targetPos.set(
          Math.sin(angle) * h1rx,
          6.8 + rowOffset + (1 - Math.abs(u)) * 1.2,
          -9.5 + Math.cos(angle) * h1rz
        );
      });

      // Wide outer halo for 2-Hop neighbors so nothing crowds the inner council arc!
      const h2rx = Math.min(34, h1rx + 10);
      hop2.forEach((id, k) => {
        const nd = layout3D.nodes[layout3D.nodeIndexMap.get(id)];
        const u = hop2.length === 1 ? 0 : (k / (hop2.length - 1)) * 2 - 1;
        const angle = u * 1.38;
        nd.targetPos.set(
          Math.sin(angle) * h2rx,
          8.4 + (k % 2 === 0 ? 3.2 : -3.0),
          -8.2 + Math.cos(angle) * (h1rz + 7)
        );
      });

      for (const pair of restingPairs) {
        if (!activeThreadSet.has(pair.e.sourceId) || !activeThreadSet.has(pair.e.targetId)) continue;
        const a = layout3D.nodes[pair.si];
        const b = layout3D.nodes[pair.ti];
        const meta = EDGE_TYPE_MAP[pair.e.type] || EDGE_TYPE_MAP.links;
        const touchesFocal = pair.e.sourceId === focusId || pair.e.targetId === focusId;
        const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 24 }, () => new THREE.Vector3()));
        const mat = new THREE.LineBasicMaterial({
          color: touchesFocal ? goldColor : new THREE.Color(meta.color),
          transparent: true,
          opacity: touchesFocal ? 0.94 : 0.65,
          fog: false,
        });
        const line = new THREE.Line(geo, mat);
        threadGroup.add(line);
        activeThreadLines.push({ a, b, geo, mat });
      }
    };

    // ===== Raycasting over GPU InstancedMesh =====
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const setPointerFromEvent = (ev) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickNodeAt = (ev) => {
      if (!instancedNodes || !stateRef.current.showNodes) return null;
      setPointerFromEvent(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(instancedNodes, false);
      if (!hits.length || hits[0].instanceId === undefined) return null;
      return layout3D.nodes[hits[0].instanceId] || null;
    };

    const onPointerDown = (ev) => { downPos = { x: ev.clientX, y: ev.clientY }; };
    const onPointerMove = (ev) => {
      const hit = pickNodeAt(ev);
      if (hit) {
        stateRef.current.hoveredId = hit.id;
        renderer.domElement.style.cursor = 'pointer';
        const rect = container.getBoundingClientRect();
        setHoveredLabel({
          id: hit.id,
          title: hit.note.title,
          chamber: hit.domain?.name || '',
          color: hit.domain?.color || '#c89b5a',
          deg: hit.deg,
          x: ev.clientX - rect.left,
          y: ev.clientY - rect.top,
        });
      } else {
        stateRef.current.hoveredId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
      }
    };
    const onPointerUp = (ev) => {
      if (!stateRef.current.showNodes) return;
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      const hit = pickNodeAt(ev);
      onSelectId?.(hit ? hit.id : null);
    };
    const onDoubleClick = (ev) => {
      const hit = pickNodeAt(ev);
      if (hit) onOpenNote?.(hit.id);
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
    const curveMid = new THREE.Vector3();
    const curvePt = new THREE.Vector3();
    const fwdVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();
    const moveVec = new THREE.Vector3();
    let frameCount = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.getElapsedTime();
      const st = stateRef.current;

      // Apply smooth WASD / Arrows / Q & E 3D lateral + vertical free-flight
      if (keysDown.size > 0) {
        const speed = (keysDown.has('shift') ? 48 : 26) * dt * Math.max(1, camera.position.length() / 42);
        camera.getWorldDirection(fwdVec);
        rightVec.crossVectors(fwdVec, camera.up).normalize();
        moveVec.set(0, 0, 0);
        if (keysDown.has('w') || keysDown.has('arrowup')) moveVec.addScaledVector(fwdVec, speed);
        if (keysDown.has('s') || keysDown.has('arrowdown')) moveVec.addScaledVector(fwdVec, -speed);
        if (keysDown.has('d') || keysDown.has('arrowright')) moveVec.addScaledVector(rightVec, speed);
        if (keysDown.has('a') || keysDown.has('arrowleft')) moveVec.addScaledVector(rightVec, -speed);
        if (keysDown.has('e')) moveVec.y += speed;
        if (keysDown.has('q')) moveVec.y -= speed;
        camera.position.add(moveVec);
        controls.target.add(moveVec);
      }

      graphGroup.visible = Boolean(st.showNodes);
      rebuildActiveThread(st);

      const hasThread = activeThreadSet.size > 0;
      const hasBridge = Boolean(st.bridgePath && st.bridgePath.length > 1);

      controls.autoRotate = Boolean(st.autoDrift && !st.selectedId && !hasBridge && keysDown.size === 0);
      controls.autoRotateSpeed = 0.2;

      if (st.camTargetPos && st.camTargetLook) {
        camera.position.lerp(st.camTargetPos, 0.08);
        controls.target.lerp(st.camTargetLook, 0.08);
        if (camera.position.distanceTo(st.camTargetPos) < 0.16) {
          st.camTargetPos = null;
          st.camTargetLook = null;
        }
      }
      controls.update();

      // Generous spherical containment inside the massive cosmic dome (above AND below!)
      const maxOrbitR = outerRadius * 1.48;
      const camLen = camera.position.length();
      if (camLen > maxOrbitR) {
        camera.position.multiplyScalar(maxOrbitR / camLen);
      }
      camera.position.y = Math.max(-outerRadius * 0.72, Math.min(outerRadius * 0.96, camera.position.y));

      if (starField) starField.rotation.y = t * 0.003;
      for (const b of braziers) {
        const flick = Math.sin(t * 6.4 + b.phase) * 0.14 + Math.cos(t * 13.7 + b.phase) * 0.07;
        if (b.light) b.light.intensity = 3.6 + flick * 2.6;
        for (const fs of b.sprites) {
          fs.sprite.scale.set(
            fs.baseS * (0.82 + Math.sin(t * 8.2 + b.phase + fs.offset) * 0.12),
            fs.baseS * (1.3 + flick * 0.9),
            1
          );
        }
      }
      for (const ch of chandeliers) {
        ch.light.intensity = 2.2 + Math.sin(t * 4.2 + ch.phase) * 0.2;
        if (ch.group) ch.group.rotation.y = t * 0.06;
      }
      for (const bn of banners) {
        bn.group.rotation.x = Math.sin(t * 0.78 + bn.phase) * 0.032;
      }
      const posAttr = moteGeo.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        let my = posAttr.getY(i) + 0.005;
        if (my > 20.5) my = 0.6;
        posAttr.setY(i, my);
      }
      posAttr.needsUpdate = true;

      // Update instanced nodes & glow sprites
      if (instancedNodes && glowPoints) {
        const gp = glowGeo.getAttribute('position');
        const gc = glowGeo.getAttribute('color');

        for (let i = 0; i < layout3D.nodes.length; i++) {
          const nd = layout3D.nodes[i];
          const inThread = activeThreadSet.has(nd.id);
          const isFocal = nd.id === activeFocusId;
          const isHov = nd.id === st.hoveredId;

          nd.currPos.lerp(nd.targetPos, 0.085);
          const bob = Math.sin(t * (inThread ? 1.4 : 0.9) + nd.phase) * (inThread ? 0.12 : 0.22);

          let targetScale = nd.baseSize;
          if (hasThread) {
            if (isFocal) targetScale = 1.05;
            else if (inThread) targetScale = hasBridge ? 0.78 : 0.68;
            else targetScale = nd.baseSize * 0.56;
          } else if (isHov) {
            targetScale = nd.baseSize * 1.5;
          }
          nd.currSize += (targetScale - nd.currSize) * 0.14;

          dummy.position.set(nd.currPos.x, nd.currPos.y + bob, nd.currPos.z);
          dummy.rotation.set(t * 0.22 + nd.phase, t * 0.45 + nd.phase, 0);
          dummy.scale.setScalar(nd.currSize);
          dummy.updateMatrix();
          instancedNodes.setMatrixAt(i, dummy.matrix);

          if (hasBridge && inThread) {
            tmpColor.copy(goldColor);
          } else if (isFocal) {
            tmpColor.copy(goldColor).lerp(new THREE.Color(0xffffff), 0.35);
          } else if (hasThread && !inThread) {
            tmpColor.copy(dimStarColor);
          } else {
            tmpColor.copy(nd.baseColor);
          }
          instancedNodes.setColorAt(i, tmpColor);

          gp.setXYZ(i, nd.currPos.x, nd.currPos.y + bob, nd.currPos.z);
          const gBoost = isFocal ? 1.45 : inThread ? 1.08 : hasThread ? 0.14 : 0.74;
          gc.setXYZ(i, tmpColor.r * gBoost, tmpColor.g * gBoost, tmpColor.b * gBoost);
        }

        instancedNodes.instanceMatrix.needsUpdate = true;
        if (instancedNodes.instanceColor) instancedNodes.instanceColor.needsUpdate = true;
        gp.needsUpdate = true;
        gc.needsUpdate = true;
      }

      if (restEdgeMesh) {
        const targetEdgeOp = hasThread ? 0.03 : 0.22;
        restEdgeMat.opacity += (targetEdgeOp - restEdgeMat.opacity) * 0.1;
      }

      for (const tl of activeThreadLines) {
        const pAttr = tl.geo.getAttribute('position');
        const a = tl.a.currPos;
        const b = tl.b.currPos;
        curveMid.addVectors(a, b).multiplyScalar(0.5);
        curveMid.y += Math.max(1.8, a.distanceTo(b) * 0.16);
        for (let k = 0; k < 24; k++) {
          const s = k / 23;
          const inv = 1 - s;
          curvePt.set(
            inv * inv * a.x + 2 * inv * s * curveMid.x + s * s * b.x,
            inv * inv * a.y + 2 * inv * s * curveMid.y + s * s * b.y,
            inv * inv * a.z + 2 * inv * s * curveMid.z + s * s * b.z
          );
          pAttr.setXYZ(k, curvePt.x, curvePt.y, curvePt.z);
        }
        pAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (frameCount++ % 3 === 0) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const rawLabels = [];

        if (st.showNodes) {
          for (const da of domainLabelAnchors) {
            const p = da.pos.clone().project(camera);
            if (p.z < -1 || p.z > 1) continue;
            const domId = da.id.replace(/^dom_/, '');
            rawLabels.push({
              id: da.id,
              domainId: domId,
              text: da.text,
              count: layout3D.sectorCounts.get(domId) || 0,
              color: da.color,
              isDomain: true,
              dimmed: da.dimmed,
              x: (p.x * 0.5 + 0.5) * cw,
              y: (-p.y * 0.5 + 0.5) * ch,
            });
          }

          let shownCount = 0;
          for (const nd of layout3D.nodes) {
            const inThread = activeThreadSet.has(nd.id);
            const isFocal = nd.id === activeFocusId || nd.id === st.hoveredId;
            const show = isFocal || inThread || (!hasThread && st.showLabels && shownCount < MAX_REST_LABELS);
            if (!show) continue;
            const p = nd.currPos.clone();
            p.y += nd.currSize + 0.65;
            p.project(camera);
            if (p.z < -1 || p.z > 1) continue;
            const sx = (p.x * 0.5 + 0.5) * cw;
            const sy = (-p.y * 0.5 + 0.5) * ch;
            if (sx < 30 || sx > cw - 30 || sy < 62 || sy > ch - 46) continue;
            shownCount += 1;
            const rawTitle = String(nd.note.title || 'Untitled');
            rawLabels.push({
              id: nd.id,
              text: rawTitle.length > 28 ? `${rawTitle.slice(0, 27)}…` : rawTitle,
              color: isFocal ? '#ffe2a0' : hasBridge && inThread ? '#f6d892' : '#ece0ce',
              active: isFocal || (hasBridge && inThread),
              x: sx,
              y: sy,
            });
          }
        }
        setProjectedLabels(resolveLabelCollisions(rawLabels));
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', cancelGlide);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      clearThreadLines();
      controls.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      restEdgeGeo.dispose();
      restEdgeMat.dispose();
      hall.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [layout3D, visibleEdges, domains, domainFilter, outerRadius, onSelectId, onOpenNote, onWebGLFallback, EDGE_TYPE_MAP]);

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />

      {/* Interactive floating 3D labels (clickable sectors + clickable thread notes!) */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {projectedLabels.map((lbl) =>
          lbl.isDomain ? (
            <button
              key={lbl.id}
              type="button"
              title={`Fly into ${lbl.text} (${lbl.count} notes)`}
              onClick={() => onFocusSector?.(lbl.domainId)}
              style={{
                pointerEvents: 'auto',
                cursor: 'pointer',
                position: 'absolute',
                left: lbl.x,
                top: lbl.y,
                transform: 'translate(-50%, -50%)',
                fontFamily: 'var(--font-sans)',
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: '0.14em',
                color: lbl.color,
                background: 'rgba(8, 10, 18, 0.56)',
                border: `1px solid ${lbl.color}44`,
                borderRadius: 999,
                padding: '2px 9px',
                opacity: lbl.dimmed ? 0.2 : 0.9,
                textShadow: '0 1px 6px rgba(0,0,0,0.95)',
                whiteSpace: 'nowrap',
              }}
            >
              {lbl.text} · {lbl.count}
            </button>
          ) : (
            <button
              key={lbl.id}
              type="button"
              onClick={() => onSelectId?.(lbl.id)}
              onDoubleClick={() => onOpenNote?.(lbl.id)}
              title="Click to focus thread · Double-click to edit"
              style={{
                pointerEvents: 'auto',
                cursor: 'pointer',
                position: 'absolute',
                left: lbl.x,
                top: lbl.y,
                transform: 'translate(-50%, -100%)',
                fontSize: lbl.active ? 11.5 : 10.5,
                fontWeight: lbl.active ? 600 : 500,
                color: lbl.color,
                background: lbl.active ? 'rgba(22,16,12,0.94)' : 'rgba(8,10,18,0.82)',
                border: lbl.active ? '1px solid rgba(200,155,90,0.72)' : '1px solid rgba(255,255,255,0.16)',
                padding: '3px 9px',
                borderRadius: 5,
                boxShadow: '0 4px 14px rgba(0,0,0,0.55)',
                whiteSpace: 'nowrap',
              }}
            >
              {lbl.text}
            </button>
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
              <span style={{ color: 'var(--text-faint)' }}>· {hoveredLabel.deg} links · click for thread</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
