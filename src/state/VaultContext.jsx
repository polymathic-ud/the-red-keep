import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  COUNCIL_SEATS,
  createId,
  DEFAULT_DOMAINS,
  EDGE_TYPES,
  LEGACY_GOT_DOMAIN_RENAMES,
  MATURITY_STAGES,
  todayChronicleTitle,
} from '../db/schema';
import { buildSeedVault } from '../db/seedVault';
import {
  deleteAttachmentsForNote,
  deleteRecord,
  getAttachmentsForNote,
  getRevisionsForNote,
  loadVaultData,
  putRecord,
  replaceEntireVault,
} from '../db/vaultDB';
import {
  loadAutoTagConfig,
  matchExistingTagsForUpload,
  saveAutoTagConfig,
} from '../engine/autoTagger';
import {
  auditMisplacedNotes,
  classifySectorAndArea,
  classifyStageOnUpload,
  findNotesMatchingNewTag,
  inferSectorProfileFromTitle,
  proposeSmartNewTags,
  recordClassifierFeedback,
} from '../engine/autoClassifier';
import { loadAIConfig } from '../engine/councilEngine';
import { classifyBatchWithLLM, generateSectorProfileWithLLM, shouldUseAIForSorting } from '../engine/llmRouter';
import {
  computeAutoEdgesForNote,
  computeAutoEdgesForVault,
  loadAutoWeaveConfig,
  saveAutoWeaveConfig,
} from '../engine/autoWeaver';
import { buildVaultIndex } from '../engine/cognitive';
import { buildAttachmentRecord, ingestFiles, MAX_ATTACHMENT_BYTES } from '../engine/documentImporter';
import { extractInlineTags, removeInlineTag, replaceInlineTag, sanitizeTag } from '../engine/wikilinkParser';

const LABEL_OVERRIDES_KEY = 'rk_custom_labels';

function loadLabelOverrides() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LABEL_OVERRIDES_KEY) || '{}');
    return {
      stages: parsed?.stages && typeof parsed.stages === 'object' ? parsed.stages : {},
      edges: parsed?.edges && typeof parsed.edges === 'object' ? parsed.edges : {},
      seats: parsed?.seats && typeof parsed.seats === 'object' ? parsed.seats : {},
    };
  } catch {
    return { stages: {}, edges: {}, seats: {} };
  }
}

function saveLabelOverrides(next) {
  try {
    localStorage.setItem(LABEL_OVERRIDES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

const SORT_AUDIT_DISMISSED_KEY = 'rk_sort_audit_dismissed';

function loadDismissedAudit() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SORT_AUDIT_DISMISSED_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDismissedAudit(next) {
  try {
    localStorage.setItem(SORT_AUDIT_DISMISSED_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

const VaultContext = createContext(null);

export function VaultProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [notes, setNotes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [domains, setDomains] = useState(DEFAULT_DOMAINS);
  const [maps, setMaps] = useState([]);
  const [council, setCouncil] = useState([]);
  const [attachmentMeta, setAttachmentMeta] = useState([]);
  const [trash, setTrash] = useState([]);
  const [oracleThreads, setOracleThreads] = useState([]);
  const [autoWeaveCfg, setAutoWeaveCfg] = useState(() => loadAutoWeaveConfig());
  const [autoTagCfg, setAutoTagCfg] = useState(() => loadAutoTagConfig());
  const [labelOverrides, setLabelOverrides] = useState(() => loadLabelOverrides());

  // Navigation & UI state
  const [activeView, setActiveView] = useState('throne'); // throne | codex | oracle | council | wartable | archive
  const [activeNoteId, setActiveNoteIdState] = useState(null);
  const [navHistory, setNavHistory] = useState({ stack: [], idx: -1 });
  const [domainFilter, setDomainFilterRaw] = useState(null); // null = all rooms
  const [areaFilter, setAreaFilter] = useState(null); // null = all areas within active room
  const [tagFilter, setTagFilter] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('vault'); // vault | tags | domains | labels | trash | ai
  const [settingsFocusDomainId, setSettingsFocusDomainId] = useState(null);
  const [zenMode, setZenMode] = useState(false);
  const [toast, setToast] = useState(null);
  const [activeCouncilId, setActiveCouncilId] = useState(null);
  const [activeMapId, setActiveMapId] = useState(null);
  const [activeOracleId, setActiveOracleId] = useState(null);
  const [pendingSectorPrompts, setPendingSectorPrompts] = useState([]);
  const [misplacedAlerts, setMisplacedAlerts] = useState([]);
  const [lastSortAuditAt, setLastSortAuditAt] = useState(null);
  const dismissedAuditRef = useRef(loadDismissedAudit());

  const setDomainFilter = useCallback((nextDomId) => {
    setDomainFilterRaw(nextDomId);
    setAreaFilter(null);
  }, []);

  const openSettings = useCallback((tab = 'vault', focusDomainId = null) => {
    setSettingsTab(tab);
    setSettingsFocusDomainId(focusDomainId);
    setSettingsOpen(true);
  }, []);

  const setActiveNoteId = useCallback((id) => {
    setActiveNoteIdState(id);
    if (!id) return;
    setNavHistory((prev) => {
      if (prev.stack[prev.idx] === id) return prev;
      const sliced = prev.stack.slice(0, prev.idx + 1);
      const nextStack = [...sliced, id].slice(-40);
      return { stack: nextStack, idx: nextStack.length - 1 };
    });
  }, []);

  const canGoBack = navHistory.idx > 0;
  const canGoForward = navHistory.idx >= 0 && navHistory.idx < navHistory.stack.length - 1;

  const goBackNote = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.idx <= 0) return prev;
      const nextIdx = prev.idx - 1;
      setActiveNoteIdState(prev.stack[nextIdx]);
      setActiveView('codex');
      return { ...prev, idx: nextIdx };
    });
  }, []);

  const goForwardNote = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.idx < 0 || prev.idx >= prev.stack.length - 1) return prev;
      const nextIdx = prev.idx + 1;
      setActiveNoteIdState(prev.stack[nextIdx]);
      setActiveView('codex');
      return { ...prev, idx: nextIdx };
    });
  }, []);

  const toastTimer = useRef(null);
  const revisionTimer = useRef(null);
  const notesRef = useRef([]);
  const edgesRef = useRef([]);
  const domainsRef = useRef(DEFAULT_DOMAINS);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  useEffect(() => {
    domainsRef.current = domains;
  }, [domains]);

  const showToast = useCallback((message, tone = 'default') => {
    setToast({ message, tone, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const resolveDomainId = useCallback((requestedId, domainList) => {
    const list = domainList || domains;
    if (requestedId && list.some((d) => d.id === requestedId)) return requestedId;
    return list[0]?.id || 'strategy';
  }, [domains]);

  // Load vault from IndexedDB (seed once if empty; auto-heal orphaned domainIds)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await loadVaultData();
        if (!data.notes.length && !data.domains.length) {
          const seed = buildSeedVault();
          await replaceEntireVault(seed);
          if (cancelled) return;
          notesRef.current = seed.notes;
          edgesRef.current = seed.edges;
          setDomains(seed.domains);
          setNotes(seed.notes);
          setEdges(seed.edges);
          setMaps(seed.maps);
          setCouncil(seed.council);
          setAttachmentMeta([]);
          setTrash([]);
          setOracleThreads([]);
          const firstId = seed.notes[0]?.id || null;
          setActiveNoteIdState(firstId);
          setNavHistory(firstId ? { stack: [firstId], idx: 0 } : { stack: [], idx: -1 });
          setActiveMapId(seed.maps[0]?.id || null);
          setActiveCouncilId(seed.council[0]?.id || null);
          setActiveOracleId(null);
        } else {
          if (cancelled) return;
          const rawDomains = data.domains.length ? data.domains : DEFAULT_DOMAINS;
          const migratedDomains = [];
          const loadedDomains = rawDomains.map((d) => {
            const rename = LEGACY_GOT_DOMAIN_RENAMES[d.name];
            if (!rename) return d;
            const updated = { ...d, ...rename };
            migratedDomains.push(updated);
            return updated;
          });
          if (migratedDomains.length) {
            for (const md of migratedDomains) {
              await putRecord('domains', md);
            }
          }
          const validDomainIds = new Set(loadedDomains.map((d) => d.id));
          const fallbackDomainId = loadedDomains[0]?.id;
          const healedNotes = [];
          const repairedNotes = data.notes.map((n) => {
            if (validDomainIds.has(n.domainId)) return n;
            const fixed = { ...n, domainId: fallbackDomainId };
            healedNotes.push(fixed);
            return fixed;
          });
          if (healedNotes.length) {
            for (const hn of healedNotes) {
              await putRecord('notes', hn);
            }
          }
          notesRef.current = repairedNotes;
          edgesRef.current = data.edges;
          domainsRef.current = loadedDomains;
          setDomains(loadedDomains);
          setNotes(repairedNotes);
          setEdges(data.edges);
          setMaps(data.maps);
          setCouncil(data.council);
          setAttachmentMeta(data.attachmentMeta || []);
          setTrash(data.trash || []);
          setOracleThreads(data.oracle || []);
          const firstId = repairedNotes[0]?.id || null;
          setActiveNoteIdState(firstId);
          setNavHistory(firstId ? { stack: [firstId], idx: 0 } : { stack: [], idx: -1 });
          setActiveMapId(data.maps[0]?.id || null);
          setActiveCouncilId(data.council[0]?.id || null);
          setActiveOracleId(data.oracle?.[0]?.id || null);
        }
      } catch (err) {
        console.error('Vault load error:', err);
        const seed = buildSeedVault();
        if (!cancelled) {
          setDomains(seed.domains);
          setNotes(seed.notes);
          setEdges(seed.edges);
          setMaps(seed.maps);
          setCouncil(seed.council);
          const firstId = seed.notes[0]?.id || null;
          setActiveNoteIdState(firstId);
          setNavHistory(firstId ? { stack: [firstId], idx: 0 } : { stack: [], idx: -1 });
          setActiveMapId(seed.maps[0]?.id || null);
          setActiveCouncilId(seed.council[0]?.id || null);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Global keyboard shortcuts (Cmd/Ctrl+K, Cmd/Ctrl+Shift+N, Cmd/Ctrl+Shift+F, Alt+Left/Right)
  useEffect(() => {
    const onKeyDown = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setCaptureOpen(true);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setZenMode((v) => !v);
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBackNote();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForwardNote();
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setCaptureOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goBackNote, goForwardNote]);

  // Memoized cognitive & graph index
  const vaultIndex = useMemo(() => buildVaultIndex(notes, edges), [notes, edges]);

  const allTags = useMemo(() => {
    const counts = new Map();
    for (const n of notes) {
      const merged = new Set([...(n.tags || []), ...extractInlineTags(n.content)]);
      for (const t of merged) counts.set(t, (counts.get(t) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }, [notes]);

  // Helper: ensure an area string is registered inside a Room's areas[] list
  const ensureAreaInDomain = useCallback(async (domainId, areaName) => {
    const clean = String(areaName || '').trim();
    if (!clean || !domainId) return;
    const dom = domainsRef.current.find((d) => d.id === domainId);
    if (!dom) return;
    const existingAreas = Array.isArray(dom.areas) ? dom.areas : [];
    if (existingAreas.some((a) => a.toLowerCase() === clean.toLowerCase())) return;
    const updatedDom = { ...dom, areas: [...existingAreas, clean] };
    domainsRef.current = domainsRef.current.map((d) => (d.id === domainId ? updatedDom : d));
    setDomains(domainsRef.current);
    await putRecord('domains', updatedDom);
  }, []);

  // Helper: fast retroactive scan when a brand-new tag is added anywhere in the vault
  const broadcastNewTags = useCallback(async (candidateTags, sourceNoteId, existingTagsLowerSet) => {
    if (!Array.isArray(candidateTags) || !candidateTags.length) return;
    const brandNew = [];
    const seenNew = new Set();
    for (const raw of candidateTags) {
      const clean = sanitizeTag(raw);
      if (!clean || clean.length < 2) continue;
      if (existingTagsLowerSet.has(clean) || seenNew.has(clean)) continue;
      seenNew.add(clean);
      brandNew.push(clean);
    }
    if (!brandNew.length) return;

    const totalTouched = new Set();
    let workingNotes = notesRef.current;
    const updates = [];
    const summaryParts = [];

    for (const newTag of brandNew) {
      const matchedIds = findNotesMatchingNewTag(newTag, workingNotes, sourceNoteId);
      if (!matchedIds.length) continue;
      const matchSet = new Set(matchedIds);
      workingNotes = workingNotes.map((n) => {
        if (!matchSet.has(n.id)) return n;
        const currTags = Array.isArray(n.tags) ? n.tags : [];
        const updatedNote = { ...n, tags: [...currTags, newTag], updatedAt: Date.now() };
        updates.push(updatedNote);
        totalTouched.add(n.id);
        return updatedNote;
      });
      summaryParts.push(`#${newTag} → ${matchedIds.length}`);
    }

    if (updates.length) {
      notesRef.current = workingNotes;
      setNotes(workingNotes);
      const latestById = new Map();
      for (const u of updates) latestById.set(u.id, u);
      for (const u of latestById.values()) await putRecord('notes', u);
      showToast(`Applied new tag${summaryParts.length > 1 ? 's' : ''}: ${summaryParts.join(', ')} (${totalTouched.size} note${totalTouched.size === 1 ? '' : 's'})`);
    }
  }, [showToast]);

  // Note CRUD
  const createNote = useCallback(
    async (partial = {}, openInCodex = true) => {
      const existingTagsLower = new Set();
      for (const n of notesRef.current) {
        for (const t of n.tags || []) existingTagsLower.add(sanitizeTag(t));
      }
      const now = Date.now();
      const title = partial.title?.trim() || 'Untitled Note';
      const targetDomainId = resolveDomainId(partial.domainId || domainFilter, domains);
      const targetArea =
        partial.area !== undefined
          ? String(partial.area || '').trim()
          : areaFilter && (!partial.domainId || partial.domainId === domainFilter)
            ? areaFilter
            : '';
      const note = {
        id: partial.id || createId('n'),
        title,
        domainId: targetDomainId,
        area: targetArea,
        maturity: partial.maturity || 'whisper',
        tags: partial.tags || [],
        aliases: partial.aliases || [],
        source: partial.source || '',
        pinned: Boolean(partial.pinned),
        createdAt: now,
        updatedAt: now,
        content: partial.content ?? `# ${title}\n\n`,
      };
      notesRef.current = [note, ...notesRef.current];
      setNotes((prev) => [note, ...prev]);
      await putRecord('notes', note);
      if (targetArea) await ensureAreaInDomain(targetDomainId, targetArea);
      if (note.tags.length) {
        await broadcastNewTags(note.tags, note.id, existingTagsLower);
      }
      if (openInCodex) {
        setActiveNoteId(note.id);
        setActiveView('codex');
      }
      return note;
    },
    [domainFilter, areaFilter, domains, resolveDomainId, ensureAreaInDomain, broadcastNewTags, setActiveNoteId]
  );

  const updateNote = useCallback(async (id, patch, options = {}) => {
    const current = notesRef.current.find((n) => n.id === id);
    if (!current) return null;

    // Snapshot existing tags BEFORE updating so we detect genuinely brand-new tags
    let existingTagsLower = null;
    if (!options.skipTagBroadcast && Array.isArray(patch.tags)) {
      existingTagsLower = new Set();
      for (const n of notesRef.current) {
        for (const t of n.tags || []) existingTagsLower.add(sanitizeTag(t));
      }
    }

    const nextPatch = { ...patch };
    const nextDomainId = nextPatch.domainId ?? current.domainId;

    // If moving to a different Room without specifying an area, keep area only if destination Room has it
    if (nextPatch.domainId && nextPatch.domainId !== current.domainId && nextPatch.area === undefined) {
      const destDom = domainsRef.current.find((d) => d.id === nextPatch.domainId);
      const destAreas = Array.isArray(destDom?.areas) ? destDom.areas : [];
      if (current.area && !destAreas.some((a) => a.toLowerCase() === current.area.toLowerCase())) {
        nextPatch.area = '';
      }
    }
    if (nextPatch.domainId && nextPatch.domainId !== current.domainId && !options.skipFeedback) {
      recordClassifierFeedback(current, nextPatch.domainId, current.domainId);
    }

    if (nextPatch.area !== undefined) {
      nextPatch.area = String(nextPatch.area || '').trim();
    }

    const updated = { ...current, ...nextPatch, updatedAt: Date.now() };
    notesRef.current = notesRef.current.map((n) => (n.id === id ? updated : n));
    setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
    await putRecord('notes', updated);
    if (nextPatch.area) {
      await ensureAreaInDomain(nextDomainId, nextPatch.area);
    }
    if (existingTagsLower && Array.isArray(nextPatch.tags)) {
      await broadcastNewTags(nextPatch.tags, id, existingTagsLower);
    }
    if (!options.skipRevision && patch.content !== undefined) {
      if (revisionTimer.current) clearTimeout(revisionTimer.current);
      const snap = { ...updated };
      revisionTimer.current = setTimeout(() => {
        putRecord('revisions', {
          id: createId('rev'),
          noteId: snap.id,
          title: snap.title,
          content: snap.content,
          createdAt: Date.now(),
        });
      }, 2800);
    }
    return updated;
  }, [ensureAreaInDomain, broadcastNewTags]);

  const deleteNote = useCallback(
    async (id) => {
      const target = notesRef.current.find((n) => n.id === id);
      const removedEdges = edgesRef.current.filter((e) => e.sourceId === id || e.targetId === id);
      const nextNotes = notesRef.current.filter((n) => n.id !== id);
      const nextEdges = edgesRef.current.filter((e) => e.sourceId !== id && e.targetId !== id);
      notesRef.current = nextNotes;
      edgesRef.current = nextEdges;
      setNotes(nextNotes);
      setEdges(nextEdges);
      await deleteRecord('notes', id);
      for (const e of removedEdges) {
        await deleteRecord('edges', e.id);
      }
      if (target) {
        const trashItem = {
          id: target.id,
          note: target,
          edges: removedEdges,
          deletedAt: Date.now(),
        };
        await putRecord('trash', trashItem);
        setTrash((prev) => [trashItem, ...prev.filter((t) => t.id !== trashItem.id)]);
      }
      if (activeNoteId === id) {
        setActiveNoteId(nextNotes[0]?.id || null);
      }
      if (target) showToast(`Moved «${target.title}» to Trash (recoverable in Settings)`);
    },
    [activeNoteId, setActiveNoteId, showToast]
  );

  const duplicateNote = useCallback(async (id) => {
    const src = notesRef.current.find((n) => n.id === id);
    if (!src) return null;
    const now = Date.now();
    const copy = {
      ...src,
      id: createId('n'),
      title: `${src.title || 'Untitled'} (Copy)`,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    const nextNotes = [copy, ...notesRef.current];
    notesRef.current = nextNotes;
    setNotes(nextNotes);
    await putRecord('notes', copy);
    setActiveNoteId(copy.id);
    setActiveView('codex');
    showToast(`Duplicated «${src.title}»`);
    return copy;
  }, [setActiveNoteId, showToast]);

  const restoreFromTrash = useCallback(async (trashId) => {
    const item = trash.find((t) => t.id === trashId);
    if (!item?.note) return;
    await putRecord('notes', item.note);
    const nextNotes = [item.note, ...notesRef.current.filter((n) => n.id !== item.note.id)];
    notesRef.current = nextNotes;
    setNotes(nextNotes);
    const validIds = new Set(nextNotes.map((n) => n.id));
    const restoredEdges = (item.edges || []).filter((e) => validIds.has(e.sourceId) && validIds.has(e.targetId));
    for (const e of restoredEdges) await putRecord('edges', e);
    if (restoredEdges.length) {
      const nextEdges = [...edgesRef.current, ...restoredEdges];
      edgesRef.current = nextEdges;
      setEdges(nextEdges);
    }
    await deleteRecord('trash', trashId);
    setTrash((prev) => prev.filter((t) => t.id !== trashId));
    setActiveNoteId(item.note.id);
    setActiveView('codex');
    showToast(`Restored «${item.note.title}»`);
  }, [trash, setActiveNoteId, showToast]);

  const deleteTrashForever = useCallback(async (trashId) => {
    await deleteRecord('trash', trashId);
    await deleteAttachmentsForNote(trashId);
    setAttachmentMeta((prev) => prev.filter((a) => a.noteId !== trashId));
    setTrash((prev) => prev.filter((t) => t.id !== trashId));
    showToast('Permanently deleted from Trash');
  }, [showToast]);

  const emptyTrash = useCallback(async () => {
    for (const item of trash) {
      await deleteRecord('trash', item.id);
      await deleteAttachmentsForNote(item.id);
    }
    const ids = new Set(trash.map((t) => t.id));
    setAttachmentMeta((prev) => prev.filter((a) => !ids.has(a.noteId)));
    setTrash([]);
    showToast('Emptied Trash');
  }, [trash, showToast]);

  /**
   * Globally renames or merges a tag across ALL Notes (both note.tags[] and inline #tags).
   */
  const renameTagGlobally = useCallback(async (oldRaw, newRaw) => {
    const oldTag = sanitizeTag(oldRaw);
    const newTag = sanitizeTag(newRaw);
    if (!oldTag || !newTag || oldTag === newTag) return 0;

    let changedCount = 0;
    const updatedNotes = [];
    const nextList = notesRef.current.map((n) => {
      const hasMeta = (Array.isArray(n.tags) ? n.tags : []).some((t) => String(t || '').toLowerCase() === oldTag);
      const nextContent = replaceInlineTag(n.content || '', oldTag, newTag);
      const contentChanged = nextContent !== (n.content || '');
      if (!hasMeta && !contentChanged) return n;

      const nextTags = Array.from(
        new Set((Array.isArray(n.tags) ? n.tags : []).map((t) => (String(t || '').toLowerCase() === oldTag ? newTag : t)))
      );
      const updated = { ...n, tags: nextTags, content: nextContent, updatedAt: Date.now() };
      updatedNotes.push(updated);
      changedCount++;
      return updated;
    });

    if (changedCount > 0) {
      notesRef.current = nextList;
      setNotes(nextList);
      for (const u of updatedNotes) await putRecord('notes', u);
      if (tagFilter === oldTag) setTagFilter(newTag);
      showToast(`Renamed #${oldTag} → #${newTag} across ${changedCount} note${changedCount === 1 ? '' : 's'}`);
    }
    return changedCount;
  }, [tagFilter, showToast]);

  /**
   * Globally removes a tag from ALL Notes (both note.tags[] and inline #tags).
   */
  const deleteTagGlobally = useCallback(async (rawTag) => {
    const target = sanitizeTag(rawTag);
    if (!target) return 0;

    let changedCount = 0;
    const updatedNotes = [];
    const nextList = notesRef.current.map((n) => {
      const hasMeta = (Array.isArray(n.tags) ? n.tags : []).some((t) => String(t || '').toLowerCase() === target);
      const nextContent = removeInlineTag(n.content || '', target);
      const contentChanged = nextContent !== (n.content || '');
      if (!hasMeta && !contentChanged) return n;

      const nextTags = (Array.isArray(n.tags) ? n.tags : []).filter((t) => String(t || '').toLowerCase() !== target);
      const updated = { ...n, tags: nextTags, content: nextContent, updatedAt: Date.now() };
      updatedNotes.push(updated);
      changedCount++;
      return updated;
    });

    if (changedCount > 0) {
      notesRef.current = nextList;
      setNotes(nextList);
      for (const u of updatedNotes) await putRecord('notes', u);
      if (tagFilter === target) setTagFilter(null);
      showToast(`Removed #${target} from ${changedCount} note${changedCount === 1 ? '' : 's'}`);
    }
    return changedCount;
  }, [tagFilter, showToast]);

  const openNote = useCallback((id) => {
    setActiveNoteId(id);
    setActiveView('codex');
  }, [setActiveNoteId]);

  const openOrForgeByTitle = useCallback(
    async (title) => {
      const clean = String(title || '').trim();
      if (!clean) return null;
      const existing = notes.find(
        (n) =>
          String(n.title || '').toLowerCase() === clean.toLowerCase() ||
          (n.aliases || []).some((a) => String(a || '').toLowerCase() === clean.toLowerCase())
      );
      if (existing) {
        setActiveNoteId(existing.id);
        setActiveView('codex');
        return existing;
      }
      const forged = await createNote({
        title: clean,
        maturity: 'whisper',
        content: `# ${clean}\n\nCreated from a link reference. Capture the core claim, evidence, and opposing tension below.\n`,
      });
      showToast(`Created new note «${clean}»`);
      return forged;
    },
    [notes, createNote, showToast, setActiveNoteId]
  );

  const openDailyChronicle = useCallback(async () => {
    const title = todayChronicleTitle();
    const existing = notes.find((n) => n.title === title);
    if (existing) {
      openNote(existing.id);
      return existing;
    }
    const created = await createNote({
      title,
      domainId: resolveDomainId('history', domains),
      maturity: 'whisper',
      tags: ['chronicle', 'daily'],
      content: `# ${title}\n\n## Morning Signal\nWhat single question deserves undivided focus today?\n\n## Sparks & Observations\n- \n\n## Connections\n- \n\n## Evening Audit\nWhat assumption changed today?\n`,
    });
    showToast(`Opened ${title}`);
    return created;
  }, [notes, openNote, createNote, showToast, resolveDomainId, domains]);

  const fetchRevisions = useCallback((noteId) => getRevisionsForNote(noteId), []);
  const fetchAttachments = useCallback((noteId) => getAttachmentsForNote(noteId), []);

  const attachFileToNote = useCallback(async (noteId, file) => {
    if (!noteId || !file) return null;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      showToast(`${file.name} exceeds the 40 MB limit.`, 'warn');
      return null;
    }
    const record = buildAttachmentRecord(noteId, file);
    await putRecord('attachments', record);
    const { data: _data, ...meta } = record;
    setAttachmentMeta((prev) => [meta, ...prev]);
    showToast(`Attached «${file.name}»`);
    return record;
  }, [showToast]);

  const removeAttachment = useCallback(async (attachmentId) => {
    await deleteRecord('attachments', attachmentId);
    setAttachmentMeta((prev) => prev.filter((a) => a.id !== attachmentId));
    showToast('Removed attachment');
  }, [showToast]);

  const updateAutoWeaveConfig = useCallback((patch) => {
    setAutoWeaveCfg((prev) => saveAutoWeaveConfig({ ...prev, ...patch }));
  }, []);

  const autoWeaveNote = useCallback(async (noteId, opts) => {
    const allNotes = notesRef.current;
    const target = allNotes.find((n) => n.id === noteId);
    if (!target) return 0;
    const freshIndex = buildVaultIndex(allNotes, edgesRef.current);
    const created = computeAutoEdgesForNote(target, allNotes, freshIndex, edgesRef.current, opts || autoWeaveCfg);
    if (!created.length) {
      if (!opts?.silent) showToast('No strong new relationships found for this Scroll.');
      return 0;
    }
    edgesRef.current = [...edgesRef.current, ...created];
    setEdges(edgesRef.current);
    for (const e of created) await putRecord('edges', e);
    showToast(`Auto-wove ${created.length} relationship${created.length === 1 ? '' : 's'} for «${target.title}»`);
    return created.length;
  }, [autoWeaveCfg, showToast]);

  const autoWeaveVault = useCallback(async (opts) => {
    const allNotes = notesRef.current;
    if (allNotes.length < 2) {
      showToast('Add at least 2 Scrolls to auto-weave relationships.', 'warn');
      return 0;
    }
    const freshIndex = buildVaultIndex(allNotes, edgesRef.current);
    const created = computeAutoEdgesForVault(allNotes, freshIndex, edgesRef.current, opts || autoWeaveCfg);
    if (!created.length) {
      showToast('Your vault is already richly woven at this threshold.');
      return 0;
    }
    edgesRef.current = [...edgesRef.current, ...created];
    setEdges(edgesRef.current);
    for (const e of created) await putRecord('edges', e);
    showToast(`Auto-wove ${created.length} new typed relationship${created.length === 1 ? '' : 's'} across the Keep`);
    return created.length;
  }, [autoWeaveCfg, showToast]);

  const pruneAutoEdges = useCallback(async () => {
    const autoEdges = edgesRef.current.filter((e) => e.auto);
    if (!autoEdges.length) {
      showToast('No auto-woven links to clear.');
      return 0;
    }
    const kept = edgesRef.current.filter((e) => !e.auto);
    edgesRef.current = kept;
    setEdges(kept);
    for (const e of autoEdges) await deleteRecord('edges', e.id);
    showToast(`Cleared ${autoEdges.length} auto-woven link${autoEdges.length === 1 ? '' : 's'} (manual links preserved)`);
    return autoEdges.length;
  }, [showToast]);

  const updateAutoTagConfig = useCallback((patch) => {
    setAutoTagCfg((prev) => saveAutoTagConfig({ ...prev, ...patch }));
  }, []);

  const importDocumentsBatch = useCallback(async (fileList, targetDomainId, onProgress, targetArea = '') => {
    const autoSort = !targetDomainId || targetDomainId === 'auto';
    const fallbackDomId = (!autoSort && targetDomainId) || domainFilter || domainsRef.current[0]?.id;
    const cleanArea = String(targetArea || '').trim();
    const result = await ingestFiles(fileList, domainsRef.current, fallbackDomId, onProgress, {
      existingNotes: notesRef.current,
      existingAttachmentMeta: attachmentMeta,
    });
    let autoCount = 0;
    let autoTagCount = 0;
    let autoSortedCount = 0;
    const stageCounts = {};
    const newPrompts = [];
    const existingTagsFlat = Array.from(
      new Set(
        notesRef.current.flatMap((n) => (Array.isArray(n.tags) ? n.tags : [])).map((t) => sanitizeTag(t)).filter(Boolean)
      )
    );
    const aiCfg = loadAIConfig();
    const useAI = shouldUseAIForSorting(aiCfg);
    let newTagCount = 0;
    let aiRequestsSent = 0;

    if (result.notes.length) {
      // Snapshot existing notes BEFORE adding uploads so existing-tag matching uses ONLY existing tags
      const existingSnapshot = notesRef.current;
      const workingExistingForSort = [...existingSnapshot];
      const preparedNotes = [];

      // Pass 1: instant local stage + sector classification (<5 ms/file)
      const localClsById = new Map();
      const aiQueue = [];
      for (const imported of result.notes) {
        if (autoSort) {
          onProgress?.(`Analyzing «${imported.title}»…`);
          const cls = classifySectorAndArea(imported, domainsRef.current, workingExistingForSort);
          localClsById.set(imported.id, cls);
          if (useAI && (cls.needsNewSector || cls.confidence < 0.72 || autoTagCfg.allowNewTags)) {
            aiQueue.push(imported);
          }
        }
      }

      // Pass 2: true batching — send up to 10 files per single AI request (with cache reuse + rotation)
      let llmById = new Map();
      if (autoSort && useAI && aiQueue.length > 0) {
        const batchOut = await classifyBatchWithLLM(
          aiQueue,
          domainsRef.current,
          existingTagsFlat,
          aiCfg,
          Boolean(autoTagCfg.allowNewTags),
          { onProgress }
        );
        llmById = batchOut.results;
        aiRequestsSent = batchOut.requestsSent;
      }

      // Pass 3: finalize sectors, stage, tags, and new-sector prompts
      for (const imported of result.notes) {
        const stageInfo = classifyStageOnUpload(imported);
        const maturity = stageInfo.stage;
        stageCounts[maturity] = (stageCounts[maturity] || 0) + 1;

        let domainId = imported.domainId || fallbackDomId;
        let area = cleanArea || imported.area || '';
        const cls = localClsById.get(imported.id) || null;
        const llmRes = llmById.get(imported.id) || null;

        if (autoSort && cls) {
          if (llmRes && !llmRes.needsNewSector && llmRes.domainId) {
            domainId = llmRes.domainId;
            if (!cleanArea && llmRes.area) area = llmRes.area;
            autoSortedCount += 1;
          } else if (llmRes && llmRes.needsNewSector) {
            domainId = cls.bestDomainId || fallbackDomId;
            const nsName = llmRes.newSector?.name || cls.suggestedSectorName;
            newPrompts.push({
              noteId: imported.id,
              title: imported.title,
              stage: maturity,
              bestDomainId: cls.bestDomainId || fallbackDomId,
              ranked: cls.ranked,
              reason: llmRes.reason || (cls.reasons || []).join(' · '),
              suggestedSectorName: nsName,
              suggestedSectorProfile:
                llmRes.newSector?.description
                  ? llmRes.newSector
                  : inferSectorProfileFromTitle(nsName, imported),
              sampleDoc: { title: imported.title, content: String(imported.content || '').slice(0, 1200) },
            });
          } else if (!cls.needsNewSector && cls.bestDomainId) {
            domainId = cls.bestDomainId;
            if (!cleanArea && cls.bestArea) area = cls.bestArea;
            autoSortedCount += 1;
          } else {
            domainId = cls.bestDomainId || fallbackDomId;
            newPrompts.push({
              noteId: imported.id,
              title: imported.title,
              stage: maturity,
              bestDomainId: cls.bestDomainId || fallbackDomId,
              ranked: cls.ranked,
              reason: (cls.reasons || []).join(' · '),
              suggestedSectorName: cls.suggestedSectorName,
              suggestedSectorProfile: cls.suggestedSectorProfile || inferSectorProfileFromTitle(cls.suggestedSectorName, imported),
              sampleDoc: { title: imported.title, content: String(imported.content || '').slice(0, 1200) },
            });
          }
        }

        // 3. Auto-tag: match EXISTING tags first
        let tags = Array.isArray(imported.tags) ? [...imported.tags] : [];
        const seen = new Set(tags.map((t) => sanitizeTag(t)).filter(Boolean));
        if (autoTagCfg.enabled && existingSnapshot.length > 0) {
          onProgress?.(`Tagging «${imported.title}»…`);
          const matched = matchExistingTagsForUpload(imported, existingSnapshot, autoTagCfg);
          for (const m of matched) {
            const cleanM = sanitizeTag(m);
            if (cleanM && !seen.has(cleanM)) {
              tags.push(cleanM);
              seen.add(cleanM);
              autoTagCount += 1;
            }
          }
        }

        // 3b. Optional 5-gate safe NEW tag creation (blocklisted words & junk blocked!)
        if (autoTagCfg.enabled && autoTagCfg.allowNewTags && (autoTagCfg.maxNewTags ?? 2) > 0) {
          const cap = autoTagCfg.maxNewTags ?? 2;
          const blockSet = new Set((autoTagCfg.blocklist || []).map((b) => sanitizeTag(b)));
          const existingSet = new Set(existingTagsFlat);
          let addedNew = 0;

          // Prefer LLM-suggested clean tags if available, always passing through blocklist & sanitizeTag
          const llmTags = Array.isArray(llmRes?.tags) ? llmRes.tags : [];
          for (const lt of llmTags) {
            if (addedNew >= cap) break;
            const c = sanitizeTag(lt);
            if (!c || c.length < 3 || blockSet.has(c) || seen.has(c)) continue;
            tags.push(c);
            seen.add(c);
            if (!existingSet.has(c)) {
              newTagCount += 1;
              addedNew += 1;
            }
          }

          if (addedNew < cap) {
            const safeNew = proposeSmartNewTags(
              { ...imported, tags },
              workingExistingForSort,
              cap - addedNew,
              autoTagCfg.blocklist || []
            );
            for (const nt of safeNew) {
              if (!seen.has(nt)) {
                tags.push(nt);
                seen.add(nt);
                newTagCount += 1;
                addedNew += 1;
              }
            }
          }
        }

        const prepared = {
          ...imported,
          domainId,
          area,
          maturity,
          tags,
        };
        workingExistingForSort.push(prepared);
        preparedNotes.push(prepared);
      }

      result.notes = preparedNotes;
      const nextNotes = [...preparedNotes, ...notesRef.current];
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      for (const n of preparedNotes) {
        await putRecord('notes', n);
        if (n.area) await ensureAreaInDomain(n.domainId, n.area);
      }
      setActiveNoteId(preparedNotes[0].id);

      if (newPrompts.length) {
        setPendingSectorPrompts((prev) => [...prev, ...newPrompts]);
      }

      // 4. Automatically analyze & create typed semantic relationships for newly imported files
      if (autoWeaveCfg.enabled && nextNotes.length >= 2) {
        onProgress?.('Auto-weaving semantic relationships…');
        const workingEdges = [...edgesRef.current];
        const freshIndex = buildVaultIndex(nextNotes, workingEdges);
        const created = [];
        for (const importedNote of preparedNotes) {
          const found = computeAutoEdgesForNote(importedNote, nextNotes, freshIndex, workingEdges, autoWeaveCfg);
          for (const e of found) {
            created.push(e);
            workingEdges.push(e);
          }
        }
        if (created.length) {
          edgesRef.current = workingEdges;
          setEdges(workingEdges);
          for (const e of created) await putRecord('edges', e);
          autoCount = created.length;
        }
      }
    }
    if (result.attachments.length) {
      for (const att of result.attachments) await putRecord('attachments', att);
      const metas = result.attachments.map(({ data: _data, ...meta }) => meta);
      setAttachmentMeta((prev) => [...metas, ...prev]);
    }
    const stageLabels = { whisper: 'Idea', scroll: 'Note', tome: 'Brief', decree: 'Final' };
    const stageSummary = Object.entries(stageCounts).map(([k, v]) => `${v} ${stageLabels[k] || k}`).join(', ');
    const skippedCount = result.skipped?.length || 0;
    const extras = [
      autoSortedCount ? `auto-sorted ${autoSortedCount}` : '',
      aiRequestsSent ? `${aiRequestsSent} AI call${aiRequestsSent === 1 ? '' : 's'}` : '',
      stageSummary ? `staged ${stageSummary}` : '',
      autoTagCount || newTagCount ? `tagged ${autoTagCount + newTagCount}${newTagCount ? ` (${newTagCount} new)` : ''}` : '',
      autoCount ? `auto-linked ${autoCount}` : '',
      newPrompts.length ? `${newPrompts.length} awaiting sector` : '',
      skippedCount ? `skipped ${skippedCount} duplicate${skippedCount === 1 ? '' : 's'}` : '',
    ].filter(Boolean).join(' · ');
    if (result.errors.length) {
      showToast(`Imported ${result.notes.length} (${result.errors.length} failed)${extras ? ` · ${extras}` : ''}`, 'warn');
    } else if (result.notes.length) {
      showToast(`Imported ${result.notes.length} note${result.notes.length === 1 ? '' : 's'}${extras ? ` · ${extras}` : ''}`);
    } else if (skippedCount) {
      showToast(`Skipped ${skippedCount} duplicate file${skippedCount === 1 ? '' : 's'} already in vault`, 'warn');
    }
    return result;
  }, [domainFilter, autoWeaveCfg, autoTagCfg, attachmentMeta, ensureAreaInDomain, setActiveNoteId, showToast]);

  const dismissSectorPrompt = useCallback((noteId) => {
    setPendingSectorPrompts((prev) => prev.filter((p) => p.noteId !== noteId));
  }, []);

  const resolveSectorPrompt = useCallback(async (noteId, {
    createNew,
    newSectorName,
    newSectorSubtitle,
    newSectorDescription,
    newSectorKeywords,
    newSectorColor,
    domainId,
    area,
  }) => {
    let finalDomId = domainId;
    let sectorLabel = '';
    const cleanArea = String(area || '').trim();

    if (createNew && newSectorName?.trim()) {
      const name = newSectorName.trim();
      const inferred = inferSectorProfileFromTitle(name);
      const angle = Math.round((domainsRef.current.length * 52) % 360) - 90;
      const created = {
        id: createId('dom'),
        name,
        subtitle: (newSectorSubtitle || '').trim() || inferred.subtitle,
        description: (newSectorDescription || '').trim() || inferred.description,
        keywords: Array.isArray(newSectorKeywords) && newSectorKeywords.length ? newSectorKeywords : inferred.keywords,
        color: newSectorColor || '#7b97ab',
        angle,
        areas: cleanArea ? [cleanArea] : [],
      };
      const nextList = [...domainsRef.current, created];
      domainsRef.current = nextList;
      setDomains(nextList);
      await putRecord('domains', created);
      finalDomId = created.id;
      sectorLabel = created.name;
    } else {
      const found = domainsRef.current.find((d) => d.id === finalDomId);
      sectorLabel = found?.name || 'Sector';
    }

    if (finalDomId) {
      await updateNote(
        noteId,
        { domainId: finalDomId, ...(cleanArea ? { area: cleanArea } : {}) },
        { skipRevision: true, skipTagBroadcast: true }
      );
    }
    setPendingSectorPrompts((prev) => prev.filter((p) => p.noteId !== noteId));
    showToast(createNew ? `Created sector «${sectorLabel}» & moved note` : `Assigned note to «${sectorLabel}»`);
  }, [updateNote, showToast]);

  const attachmentCountsByNote = useMemo(() => {
    const counts = new Map();
    for (const a of attachmentMeta) {
      counts.set(a.noteId, (counts.get(a.noteId) || 0) + 1);
    }
    return counts;
  }, [attachmentMeta]);

  // Typed Edges CRUD
  const upsertEdge = useCallback(async ({ sourceId, targetId, type = 'supports', rationale = '' }) => {
    if (!sourceId || !targetId || sourceId === targetId) return null;
    const existing = edges.find((e) => e.sourceId === sourceId && e.targetId === targetId);
    const edge = {
      id: existing?.id || createId('e'),
      sourceId,
      targetId,
      type,
      rationale,
    };
    setEdges((prev) => {
      const idx = prev.findIndex((e) => e.id === edge.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = edge;
        return next;
      }
      return [...prev, edge];
    });
    await putRecord('edges', edge);
    return edge;
  }, [edges]);

  const removeEdge = useCallback(async (edgeId) => {
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    await deleteRecord('edges', edgeId);
  }, []);

  // Domains (Rooms) CRUD
  const saveDomain = useCallback(async (domain) => {
    const record = {
      ...domain,
      id: domain.id || createId('dom'),
      areas: Array.isArray(domain.areas) ? domain.areas : [],
    };
    const nextList = domainsRef.current.some((d) => d.id === record.id)
      ? domainsRef.current.map((d) => (d.id === record.id ? record : d))
      : [...domainsRef.current, record];
    domainsRef.current = nextList;
    setDomains(nextList);
    await putRecord('domains', record);
    return record;
  }, []);

  const addAreaToDomain = useCallback(async (domainId, rawName) => {
    const clean = String(rawName || '').trim();
    if (!clean) return false;
    const dom = domainsRef.current.find((d) => d.id === domainId);
    if (!dom) return false;
    const existing = Array.isArray(dom.areas) ? dom.areas : [];
    if (existing.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      showToast(`Area «${clean}» already exists in ${dom.name}`, 'warn');
      return false;
    }
    const updatedDom = { ...dom, areas: [...existing, clean] };
    domainsRef.current = domainsRef.current.map((d) => (d.id === domainId ? updatedDom : d));
    setDomains(domainsRef.current);
    await putRecord('domains', updatedDom);
    showToast(`Added area «${clean}» to ${dom.name}`);
    return true;
  }, [showToast]);

  const renameAreaInDomain = useCallback(async (domainId, oldName, rawNewName) => {
    const cleanNew = String(rawNewName || '').trim();
    if (!cleanNew || cleanNew === oldName) return false;
    const dom = domainsRef.current.find((d) => d.id === domainId);
    if (!dom) return false;
    const existing = Array.isArray(dom.areas) ? dom.areas : [];
    const nextAreas = Array.from(new Set(existing.map((a) => (a === oldName ? cleanNew : a))));
    const updatedDom = { ...dom, areas: nextAreas };
    domainsRef.current = domainsRef.current.map((d) => (d.id === domainId ? updatedDom : d));
    setDomains(domainsRef.current);
    await putRecord('domains', updatedDom);

    const moved = [];
    const nextNotes = notesRef.current.map((n) => {
      if (n.domainId !== domainId || n.area !== oldName) return n;
      const u = { ...n, area: cleanNew, updatedAt: Date.now() };
      moved.push(u);
      return u;
    });
    if (moved.length) {
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      for (const u of moved) await putRecord('notes', u);
    }
    if (areaFilter === oldName && domainFilter === domainId) setAreaFilter(cleanNew);
    showToast(`Renamed area «${oldName}» → «${cleanNew}»`);
    return true;
  }, [areaFilter, domainFilter, showToast]);

  const deleteAreaFromDomain = useCallback(async (domainId, areaName) => {
    const dom = domainsRef.current.find((d) => d.id === domainId);
    if (!dom) return;
    const existing = Array.isArray(dom.areas) ? dom.areas : [];
    const updatedDom = { ...dom, areas: existing.filter((a) => a !== areaName) };
    domainsRef.current = domainsRef.current.map((d) => (d.id === domainId ? updatedDom : d));
    setDomains(domainsRef.current);
    await putRecord('domains', updatedDom);

    const cleared = [];
    const nextNotes = notesRef.current.map((n) => {
      if (n.domainId !== domainId || n.area !== areaName) return n;
      const u = { ...n, area: '', updatedAt: Date.now() };
      cleared.push(u);
      return u;
    });
    if (cleared.length) {
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      for (const u of cleared) await putRecord('notes', u);
    }
    if (areaFilter === areaName && domainFilter === domainId) setAreaFilter(null);
    showToast(`Removed area «${areaName}» (scrolls kept in ${dom.name})`);
  }, [areaFilter, domainFilter, showToast]);

  const deleteDomain = useCallback(async (domainId) => {
    if (domains.length <= 1) {
      showToast('At least one Room must stand.', 'warn');
      return;
    }
    const remaining = domains.filter((d) => d.id !== domainId);
    const fallback = remaining[0];
    domainsRef.current = remaining;
    setDomains(remaining);
    await deleteRecord('domains', domainId);

    const moved = [];
    const nextNotes = notesRef.current.map((n) => {
      if (n.domainId !== domainId) return n;
      const updated = { ...n, domainId: fallback.id, area: '', updatedAt: Date.now() };
      moved.push(updated);
      return updated;
    });
    if (moved.length) {
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      for (const u of moved) {
        await putRecord('notes', u);
      }
      showToast(`Moved ${moved.length} scroll${moved.length === 1 ? '' : 's'} → ${fallback.name}`);
    }
    if (domainFilter === domainId) setDomainFilter(null);
  }, [domains, domainFilter, setDomainFilter, showToast]);

  // War Table Maps CRUD
  const saveMap = useCallback(async (mapObj) => {
    const record = { ...mapObj, updatedAt: Date.now() };
    setMaps((prev) => {
      const idx = prev.findIndex((m) => m.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev];
    });
    await putRecord('maps', record);
    return record;
  }, []);

  const createMap = useCallback(async (title = 'New War Map') => {
    const record = {
      id: createId('map'),
      title,
      description: 'Spatial campaign table for mapping concepts, claims, and tensions.',
      updatedAt: Date.now(),
      viewport: { x: 80, y: 60, zoom: 1 },
      frames: [],
      nodes: [],
      links: [],
    };
    await saveMap(record);
    setActiveMapId(record.id);
    setActiveView('wartable');
    return record;
  }, [saveMap]);

  const deleteMap = useCallback(async (mapId) => {
    setMaps((prev) => prev.filter((m) => m.id !== mapId));
    await deleteRecord('maps', mapId);
    if (activeMapId === mapId) {
      setActiveMapId(maps.find((m) => m.id !== mapId)?.id || null);
    }
  }, [activeMapId, maps]);

  // Small Council CRUD
  const saveCouncilSession = useCallback(async (session) => {
    const record = { ...session, updatedAt: Date.now() };
    setCouncil((prev) => {
      const idx = prev.findIndex((c) => c.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev];
    });
    await putRecord('council', record);
    return record;
  }, []);

  const createCouncilSession = useCallback(async (partial = {}) => {
    const now = Date.now();
    const record = {
      id: createId('cs'),
      title: partial.title || 'New Council Inquiry',
      question: partial.question || '',
      mode: partial.mode || 'council',
      mootFormat: partial.mootFormat || 'debate',
      focusNoteIds: partial.focusNoteIds || [],
      promptSeed: Math.floor(Math.random() * 4),
      createdAt: now,
      updatedAt: now,
      entries: partial.entries || {},
      moot: partial.moot || {},
      synthesis: partial.synthesis || '',
      sealedNoteId: null,
    };
    await saveCouncilSession(record);
    setActiveCouncilId(record.id);
    setActiveView('council');
    return record;
  }, [saveCouncilSession]);

  const deleteCouncilSession = useCallback(async (id) => {
    setCouncil((prev) => prev.filter((c) => c.id !== id));
    await deleteRecord('council', id);
    if (activeCouncilId === id) {
      setActiveCouncilId(council.find((c) => c.id !== id)?.id || null);
    }
  }, [activeCouncilId, council]);

  // Oracle Chat Threads CRUD
  const saveOracleThread = useCallback(async (thread) => {
    const record = { ...thread, updatedAt: Date.now() };
    setOracleThreads((prev) => {
      const idx = prev.findIndex((t) => t.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        return next;
      }
      return [record, ...prev];
    });
    await putRecord('oracle', record);
    return record;
  }, []);

  const createOracleThread = useCallback(async (partial = {}) => {
    const now = Date.now();
    const record = {
      id: createId('orc'),
      title: partial.title || 'New Inquiry',
      scopeDomainId: partial.scopeDomainId || '',
      messages: partial.messages || [],
      createdAt: now,
      updatedAt: now,
    };
    await saveOracleThread(record);
    setActiveOracleId(record.id);
    setActiveView('oracle');
    return record;
  }, [saveOracleThread]);

  const deleteOracleThread = useCallback(async (id) => {
    setOracleThreads((prev) => prev.filter((t) => t.id !== id));
    await deleteRecord('oracle', id);
    if (activeOracleId === id) {
      setActiveOracleId(oracleThreads.find((t) => t.id !== id)?.id || null);
    }
  }, [activeOracleId, oracleThreads]);

  // Bulk import / reset
  const importNotesBatch = useCallback(async (newNotes) => {
    if (!newNotes.length) return;
    const nextNotes = [...newNotes, ...notesRef.current];
    notesRef.current = nextNotes;
    setNotes(nextNotes);
    for (const n of newNotes) {
      await putRecord('notes', n);
    }
    setActiveNoteId(newNotes[0].id);
    if (autoWeaveCfg.enabled && nextNotes.length >= 2) {
      const workingEdges = [...edgesRef.current];
      const freshIndex = buildVaultIndex(nextNotes, workingEdges);
      const created = [];
      for (const importedNote of newNotes) {
        const found = computeAutoEdgesForNote(importedNote, nextNotes, freshIndex, workingEdges, autoWeaveCfg);
        for (const e of found) {
          created.push(e);
          workingEdges.push(e);
        }
      }
      if (created.length) {
        edgesRef.current = workingEdges;
        setEdges(workingEdges);
        for (const e of created) await putRecord('edges', e);
      }
      showToast(`Imported ${newNotes.length} scroll${newNotes.length === 1 ? '' : 's'}${created.length ? ` · auto-wove ${created.length} links` : ''}`);
      return;
    }
    showToast(`Imported ${newNotes.length} scroll${newNotes.length === 1 ? '' : 's'} into the Keep`);
  }, [autoWeaveCfg, setActiveNoteId, showToast]);

  const replaceVaultFromSnapshot = useCallback(async (snapshot) => {
    const normalized = {
      domains: snapshot.domains?.length ? snapshot.domains : DEFAULT_DOMAINS,
      notes: snapshot.notes || [],
      edges: snapshot.edges || [],
      maps: snapshot.maps || [],
      council: snapshot.council || [],
      revisions: snapshot.revisions || [],
      oracle: snapshot.oracle || [],
    };
    await replaceEntireVault(normalized);
    notesRef.current = normalized.notes;
    edgesRef.current = normalized.edges;
    setDomains(normalized.domains);
    setNotes(normalized.notes);
    setEdges(normalized.edges);
    setMaps(normalized.maps);
    setCouncil(normalized.council);
    setOracleThreads(normalized.oracle);
    setActiveNoteId(normalized.notes[0]?.id || null);
    setActiveMapId(normalized.maps[0]?.id || null);
    setActiveCouncilId(normalized.council[0]?.id || null);
    setActiveOracleId(normalized.oracle[0]?.id || null);
    showToast('Vault restored from snapshot');
  }, [setActiveNoteId, showToast]);

  const resetToSeed = useCallback(async () => {
    const seed = buildSeedVault();
    await replaceVaultFromSnapshot(seed);
    showToast('Restored starter Red Keep archive');
  }, [replaceVaultFromSnapshot, showToast]);

  const maturityStages = useMemo(
    () => MATURITY_STAGES.map((s) => ({ ...s, ...(labelOverrides.stages?.[s.id] || {}) })),
    [labelOverrides.stages]
  );
  const maturityMap = useMemo(
    () => Object.fromEntries(maturityStages.map((s) => [s.id, s])),
    [maturityStages]
  );

  const edgeTypes = useMemo(
    () => EDGE_TYPES.map((e) => ({ ...e, ...(labelOverrides.edges?.[e.id] || {}) })),
    [labelOverrides.edges]
  );
  const edgeTypeMap = useMemo(
    () => Object.fromEntries(edgeTypes.map((e) => [e.id, e])),
    [edgeTypes]
  );

  const councilSeats = useMemo(
    () => COUNCIL_SEATS.map((s) => ({ ...s, ...(labelOverrides.seats?.[s.id] || {}) })),
    [labelOverrides.seats]
  );
  const councilSeatMap = useMemo(
    () => Object.fromEntries(councilSeats.map((s) => [s.id, s])),
    [councilSeats]
  );

  const updateLabelOverride = useCallback((category, id, patch) => {
    setLabelOverrides((prev) => {
      const group = prev[category] || {};
      const next = {
        ...prev,
        [category]: {
          ...group,
          [id]: { ...(group[id] || {}), ...patch },
        },
      };
      return saveLabelOverrides(next);
    });
  }, []);

  const resetLabelOverrides = useCallback((category = null) => {
    setLabelOverrides((prev) => {
      const next = category
        ? { ...prev, [category]: {} }
        : { stages: {}, edges: {}, seats: {} };
      return saveLabelOverrides(next);
    });
    showToast(category ? `Reset ${category} labels to defaults` : 'Reset all custom labels to defaults');
  }, [showToast]);

  const createGlobalTag = useCallback(async (rawTag) => {
    const clean = sanitizeTag(rawTag);
    if (!clean || clean.length < 2) {
      showToast('Enter at least 2 characters for a tag', 'warn');
      return { tag: null, matchedCount: 0 };
    }
    const matchedIds = findNotesMatchingNewTag(clean, notesRef.current, null);
    if (!matchedIds.length) {
      showToast(`No notes matched #${clean} strongly enough — add it directly inside any note`, 'warn');
      return { tag: clean, matchedCount: 0 };
    }
    const matchSet = new Set(matchedIds);
    const updatedNotes = [];
    const nextNotes = notesRef.current.map((n) => {
      if (!matchSet.has(n.id)) return n;
      const curr = Array.isArray(n.tags) ? n.tags : [];
      if (curr.some((t) => sanitizeTag(t) === clean)) return n;
      const next = { ...n, tags: [...curr, clean], updatedAt: Date.now() };
      updatedNotes.push(next);
      return next;
    });
    if (updatedNotes.length) {
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      for (const u of updatedNotes) await putRecord('notes', u);
      showToast(`Created #${clean} and applied to ${updatedNotes.length} matching note${updatedNotes.length === 1 ? '' : 's'}`);
    }
    return { tag: clean, matchedCount: updatedNotes.length };
  }, [showToast]);

  const inferSectorDetails = useCallback(async (title, sampleDoc = null) => {
    const aiCfg = loadAIConfig();
    if (shouldUseAIForSorting(aiCfg)) {
      const ctxText = sampleDoc ? `${sampleDoc.title || ''}\n${String(sampleDoc.content || '').slice(0, 500)}` : '';
      const llmProf = await generateSectorProfileWithLLM(title, ctxText, aiCfg);
      if (llmProf && (llmProf.description || llmProf.keywords?.length)) {
        return llmProf;
      }
    }
    return inferSectorProfileFromTitle(title, sampleDoc);
  }, []);

  const runSortAudit = useCallback(({ manual = false } = {}) => {
    const freshIdx = buildVaultIndex(notesRef.current, edgesRef.current);
    const flagged = auditMisplacedNotes(
      notesRef.current,
      domainsRef.current,
      manual ? {} : dismissedAuditRef.current,
      12,
      freshIdx
    );
    setLastSortAuditAt(Date.now());
    setMisplacedAlerts(flagged);
    if (manual) {
      if (flagged.length) {
        showToast(`Sort audit found ${flagged.length} possibly misplaced note${flagged.length === 1 ? '' : 's'}`);
      } else {
        showToast('Sort audit complete — all notes look well-placed');
      }
    }
    return flagged;
  }, [showToast]);

  // Automatic periodic sort analysis (gentle 15s initial check, then every 3 minutes)
  useEffect(() => {
    if (!ready) return;
    const runQuiet = () => {
      const freshIdx = buildVaultIndex(notesRef.current, edgesRef.current);
      const flagged = auditMisplacedNotes(notesRef.current, domainsRef.current, dismissedAuditRef.current, 12, freshIdx);
      setLastSortAuditAt(Date.now());
      if (flagged.length) {
        setMisplacedAlerts((prev) => (prev.length > 0 ? prev : flagged));
      }
    };
    const firstTimer = setTimeout(runQuiet, 15000);
    const interval = setInterval(runQuiet, 180000);
    return () => {
      clearTimeout(firstTimer);
      clearInterval(interval);
    };
  }, [ready]);

  const acceptMisplacedMove = useCallback(async (alert) => {
    if (!alert) return;
    const nextPatch = {
      domainId: alert.suggestedDomainId,
      ...(alert.suggestedArea ? { area: alert.suggestedArea } : {}),
    };
    await updateNote(alert.noteId, nextPatch, { skipRevision: true, skipTagBroadcast: true });
    setMisplacedAlerts((prev) => prev.filter((a) => a.noteId !== alert.noteId));
    showToast(`Moved «${alert.title}» → ${alert.suggestedDomainName}${alert.suggestedArea ? ` / ${alert.suggestedArea}` : ''}`);
  }, [updateNote, showToast]);

  const dismissMisplacedAlert = useCallback((alert) => {
    if (!alert) return;
    const noteObj = notesRef.current.find((n) => n.id === alert.noteId);
    if (noteObj) recordClassifierFeedback(noteObj, alert.currentDomainId, alert.suggestedDomainId);
    const sig = `${alert.currentDomainId}->${alert.suggestedDomainId}`;
    const next = { ...dismissedAuditRef.current, [alert.noteId]: sig };
    dismissedAuditRef.current = saveDismissedAudit(next);
    setMisplacedAlerts((prev) => prev.filter((a) => a.noteId !== alert.noteId));
  }, []);

  const dismissAllMisplacedAlerts = useCallback(() => {
    setMisplacedAlerts((prev) => {
      const next = { ...dismissedAuditRef.current };
      for (const alert of prev) {
        next[alert.noteId] = `${alert.currentDomainId}->${alert.suggestedDomainId}`;
      }
      dismissedAuditRef.current = saveDismissedAudit(next);
      return [];
    });
  }, []);

  const summonRandomNote = useCallback(() => {
    if (!notes.length) return;
    const picked = notes[Math.floor(Math.random() * notes.length)];
    openNote(picked.id);
    showToast(`Serendipity walk → «${picked.title}»`);
  }, [notes, openNote, showToast]);

  const value = {
    ready,
    notes,
    edges,
    domains,
    maps,
    council,
    oracleThreads,
    attachmentMeta,
    attachmentCountsByNote,
    trash,
    autoWeaveCfg,
    autoTagCfg,
    maturityStages,
    maturityMap,
    edgeTypes,
    edgeTypeMap,
    councilSeats,
    councilSeatMap,
    labelOverrides,
    updateLabelOverride,
    resetLabelOverrides,
    vaultIndex,
    allTags,
    activeView,
    setActiveView,
    activeNoteId,
    setActiveNoteId,
    canGoBack,
    canGoForward,
    goBackNote,
    goForwardNote,
    domainFilter,
    setDomainFilter,
    areaFilter,
    setAreaFilter,
    tagFilter,
    setTagFilter,
    searchQuery,
    setSearchQuery,
    paletteOpen,
    setPaletteOpen,
    captureOpen,
    setCaptureOpen,
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    setSettingsTab,
    settingsFocusDomainId,
    setSettingsFocusDomainId,
    openSettings,
    zenMode,
    setZenMode,
    activeCouncilId,
    setActiveCouncilId,
    activeMapId,
    setActiveMapId,
    activeOracleId,
    setActiveOracleId,
    toast,
    showToast,
    createNote,
    updateNote,
    deleteNote,
    duplicateNote,
    restoreFromTrash,
    deleteTrashForever,
    emptyTrash,
    createGlobalTag,
    renameTagGlobally,
    deleteTagGlobally,
    openNote,
    openOrForgeByTitle,
    openDailyChronicle,
    fetchRevisions,
    fetchAttachments,
    attachFileToNote,
    removeAttachment,
    importDocumentsBatch,
    pendingSectorPrompts,
    resolveSectorPrompt,
    dismissSectorPrompt,
    inferSectorDetails,
    misplacedAlerts,
    lastSortAuditAt,
    runSortAudit,
    acceptMisplacedMove,
    dismissMisplacedAlert,
    dismissAllMisplacedAlerts,
    updateAutoTagConfig,
    updateAutoWeaveConfig,
    autoWeaveNote,
    autoWeaveVault,
    pruneAutoEdges,
    upsertEdge,
    removeEdge,
    saveDomain,
    deleteDomain,
    addAreaToDomain,
    renameAreaInDomain,
    deleteAreaFromDomain,
    saveMap,
    createMap,
    deleteMap,
    saveCouncilSession,
    createCouncilSession,
    deleteCouncilSession,
    saveOracleThread,
    createOracleThread,
    deleteOracleThread,
    importNotesBatch,
    replaceVaultFromSnapshot,
    resetToSeed,
    summonRandomNote,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
