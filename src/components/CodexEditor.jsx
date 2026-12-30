import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bold,
  Code,
  Columns2,
  Copy,
  Download,
  Eye,
  FileText,
  Heading2,
  History,
  Italic,
  Link2,
  List,
  Maximize2,
  MessageSquareText,
  Minimize2,
  PanelRight,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Quote,
  Scissors,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  countWords,
  formatRelativeTime,
  readingMinutes,
  stripMarkdownExcerpt,
} from '../db/schema';
import { SCROLL_TEMPLATES } from '../db/templates';
import { downloadSingleNoteMarkdown } from '../db/vaultIO';
import { findRelatedNotes, findUnlinkedMentions } from '../engine/cognitive';
import { computeStageReadiness } from '../engine/autoClassifier';
import { formatFileSize } from '../engine/documentImporter';
import { MarkdownView } from '../engine/markdown';
import { sanitizeTag } from '../engine/wikilinkParser';
import { useVault } from '../state/VaultContext';
import { AttachmentViewerModal } from './AttachmentViewerModal';

export function CodexEditor() {
  const {
    notes,
    domains,
    allTags,
    vaultIndex,
    maturityStages: MATURITY_STAGES,
    maturityMap: MATURITY_MAP,
    edgeTypes: EDGE_TYPES,
    edgeTypeMap: EDGE_TYPE_MAP,
    activeNoteId,
    setActiveNoteId,
    canGoBack,
    canGoForward,
    goBackNote,
    goForwardNote,
    domainFilter,
    areaFilter,
    tagFilter,
    setTagFilter,
    zenMode,
    setZenMode,
    attachmentCountsByNote,
    createNote,
    updateNote,
    deleteNote,
    duplicateNote,
    addAreaToDomain,
    openOrForgeByTitle,
    upsertEdge,
    removeEdge,
    autoWeaveNote,
    createCouncilSession,
    fetchRevisions,
    fetchAttachments,
    attachFileToNote,
    removeAttachment,
    showToast,
  } = useVault();

  const [listQuery, setListQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('all'); // all | whisper | scroll | tome | decree
  const [sortBy, setSortBy] = useState('updated'); // updated | title | maturity | centrality
  const [groupByArea, setGroupByArea] = useState(true);
  const [viewMode, setViewMode] = useState('split'); // write | split | read
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState('links'); // links | echoes | files | history
  const [tagDraft, setTagDraft] = useState('');
  const [tagAcOpen, setTagAcOpen] = useState(false);
  const [editingChipTag, setEditingChipTag] = useState(null);
  const [editingChipDraft, setEditingChipDraft] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [aliasDraft, setAliasDraft] = useState('');
  const [edgeTarget, setEdgeTarget] = useState('');
  const [edgeType, setEdgeType] = useState('supports');
  const [edgeRationale, setEdgeRationale] = useState('');
  const [revisions, setRevisions] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [dropActive, setDropActive] = useState(false);

  // Wikilink autocomplete state
  const [acState, setAcState] = useState({ open: false, query: '', startIdx: 0, endIdx: 0, activeIdx: 0, x: 0, y: 0 });
  const textareaRef = useRef(null);
  const attachInputRef = useRef(null);

  const chipCommittedRef = useRef(false);

  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const baseScopedNotes = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (!n) return false;
      if (domainFilter && n.domainId !== domainFilter) return false;
      if (areaFilter && (n.area || '') !== areaFilter) return false;
      if (tagFilter) {
        const needle = String(tagFilter).toLowerCase();
        const has = (Array.isArray(n.tags) ? n.tags : []).some((t) => String(t || '').toLowerCase() === needle) ||
          String(n.content || '').toLowerCase().includes(`#${needle}`);
        if (!has) return false;
      }
      if (q) {
        return (
          String(n.title || '').toLowerCase().includes(q) ||
          String(n.content || '').toLowerCase().includes(q) ||
          String(n.area || '').toLowerCase().includes(q) ||
          (Array.isArray(n.tags) ? n.tags : []).some((t) => String(t || '').toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [notes, domainFilter, areaFilter, tagFilter, listQuery]);

  const stageCounts = useMemo(() => {
    const counts = { all: baseScopedNotes.length, whisper: 0, scroll: 0, tome: 0, decree: 0 };
    for (const n of baseScopedNotes) {
      const st = n.maturity || 'whisper';
      if (counts[st] !== undefined) counts[st] += 1;
    }
    return counts;
  }, [baseScopedNotes]);

  const filteredNotes = useMemo(() => {
    const list = stageFilter === 'all'
      ? [...baseScopedNotes]
      : baseScopedNotes.filter((n) => (n.maturity || 'whisper') === stageFilter);

    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      if (sortBy === 'title') return String(a.title || '').localeCompare(String(b.title || ''));
      if (sortBy === 'maturity') return (MATURITY_MAP[b.maturity]?.rank || 0) - (MATURITY_MAP[a.maturity]?.rank || 0);
      if (sortBy === 'centrality') return (vaultIndex.centrality.get(b.id) || 0) - (vaultIndex.centrality.get(a.id) || 0);
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return list;
  }, [baseScopedNotes, stageFilter, sortBy, vaultIndex, MATURITY_MAP]);

  const activeNote = useMemo(() => notes.find((n) => n.id === activeNoteId) || filteredNotes[0] || null, [notes, activeNoteId, filteredNotes]);
  const activeId = activeNote?.id || null;

  useEffect(() => {
    if (!activeNoteId && filteredNotes[0]) {
      setActiveNoteId(filteredNotes[0].id);
    }
  }, [activeNoteId, filteredNotes, setActiveNoteId]);

  useEffect(() => {
    if (!activeId || inspectorTab !== 'history') return;
    let alive = true;
    fetchRevisions(activeId)
      .then((list) => { if (alive) setRevisions(Array.isArray(list) ? list : []); })
      .catch(() => { if (alive) setRevisions([]); });
    return () => { alive = false; };
  }, [activeId, inspectorTab, fetchRevisions]);

  useEffect(() => {
    if (!activeId) {
      setAttachments([]);
      return;
    }
    let alive = true;
    fetchAttachments(activeId)
      .then((list) => { if (alive) setAttachments(Array.isArray(list) ? list : []); })
      .catch(() => { if (alive) setAttachments([]); });
    return () => { alive = false; };
  }, [activeId, fetchAttachments, attachmentCountsByNote]);

  const handleAttachFiles = async (fileList) => {
    if (!activeNote || !fileList?.length) return;
    for (const f of Array.from(fileList)) {
      await attachFileToNote(activeNote.id, f);
    }
    const refreshed = await fetchAttachments(activeNote.id);
    setAttachments(refreshed);
    setInspectorTab('files');
    setInspectorOpen(true);
  };

  const handleDownloadAttachment = (att) => {
    if (!att?.data) return;
    const url = URL.createObjectURL(att.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = att.name || 'attachment';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 500);
  };

  // Derived link intelligence
  const outgoing = useMemo(() => {
    if (!activeNote) return [];
    return vaultIndex.edges
      .filter((e) => e.sourceId === activeNote.id)
      .map((e) => ({ edge: e, note: vaultIndex.noteMap.get(e.targetId), meta: EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links }))
      .filter((x) => Boolean(x.note));
  }, [activeNote, vaultIndex, EDGE_TYPE_MAP]);

  const incoming = useMemo(() => {
    if (!activeNote) return [];
    return vaultIndex.edges
      .filter((e) => e.targetId === activeNote.id)
      .map((e) => ({ edge: e, note: vaultIndex.noteMap.get(e.sourceId), meta: EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links }))
      .filter((x) => Boolean(x.note));
  }, [activeNote, vaultIndex, EDGE_TYPE_MAP]);

  const related = useMemo(() => {
    if (!activeNote) return [];
    return findRelatedNotes(activeNote.id, notes, vaultIndex, 7);
  }, [activeNote, notes, vaultIndex]);

  const unlinkedMentions = useMemo(() => {
    if (!activeNote) return [];
    return findUnlinkedMentions(activeNote, notes, vaultIndex);
  }, [activeNote, notes, vaultIndex]);

  const acCandidates = useMemo(() => {
    if (!acState.open) return [];
    const q = acState.query.trim().toLowerCase();
    return notes
      .filter((n) => n.id !== activeNote?.id && (!q || String(n.title || '').toLowerCase().includes(q) || (n.aliases || []).some((a) => String(a || '').toLowerCase().includes(q))))
      .slice(0, 7);
  }, [acState.open, acState.query, notes, activeNote]);

  const insertAtCursor = (before, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el || !activeNote) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const value = activeNote.content || '';
    const selected = value.slice(start, end) || placeholder;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    updateNote(activeNote.id, { content: next });
    setTimeout(() => {
      el.focus();
      const pos = start + before.length + selected.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleBodyChange = (e) => {
    const val = e.target.value;
    const cursor = e.target.selectionStart;
    updateNote(activeNote.id, { content: val });

    // Detect active [[ wikilink trigger before cursor
    const before = val.slice(0, cursor);
    const openIdx = before.lastIndexOf('[[');
    const closeIdx = before.lastIndexOf(']]');
    if (openIdx !== -1 && openIdx > closeIdx && cursor - openIdx <= 54 && !before.slice(openIdx + 2).includes('\n')) {
      const rect = e.target.getBoundingClientRect();
      setAcState({
        open: true,
        query: before.slice(openIdx + 2),
        startIdx: openIdx,
        endIdx: cursor,
        activeIdx: 0,
        x: Math.min(window.innerWidth - 300, rect.left + 32),
        y: Math.min(window.innerHeight - 260, rect.top + 88),
      });
    } else if (acState.open) {
      setAcState((s) => ({ ...s, open: false }));
    }
  };

  const commitAutocomplete = (title) => {
    if (!activeNote) return;
    const val = activeNote.content || '';
    const inserted = `[[${title}]]`;
    const next = val.slice(0, acState.startIdx) + inserted + val.slice(acState.endIdx);
    updateNote(activeNote.id, { content: next });
    const caret = acState.startIdx + inserted.length;
    setAcState((s) => ({ ...s, open: false }));
    setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(caret, caret);
    }, 0);
  };

  const handleTextareaKeyDown = (e) => {
    if (!acState.open || acCandidates.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAcState((s) => ({ ...s, activeIdx: (s.activeIdx + 1) % acCandidates.length }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAcState((s) => ({ ...s, activeIdx: (s.activeIdx - 1 + acCandidates.length) % acCandidates.length }));
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      commitAutocomplete(acCandidates[acState.activeIdx].title);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setAcState((s) => ({ ...s, open: false }));
    }
  };

  const tagSuggestions = useMemo(() => {
    const q = sanitizeTag(tagDraft);
    const existing = new Set(activeNote?.tags || []);
    return allTags
      .filter((t) => !existing.has(t.tag) && (!q || t.tag.includes(q)))
      .slice(0, 7);
  }, [allTags, activeNote, tagDraft]);

  const addTagValue = (raw) => {
    const cleaned = sanitizeTag(raw);
    if (!cleaned || !activeNote) return;
    if (!(activeNote.tags || []).includes(cleaned)) {
      updateNote(activeNote.id, { tags: [...(activeNote.tags || []), cleaned] }, { skipRevision: true });
    }
    setTagDraft('');
    setTagAcOpen(false);
  };

  const handleAddTag = (e) => {
    e.preventDefault();
    addTagValue(tagDraft);
  };

  const commitChipRename = (oldTag) => {
    if (chipCommittedRef.current) {
      chipCommittedRef.current = false;
      return;
    }
    const next = sanitizeTag(editingChipDraft);
    setEditingChipTag(null);
    setEditingChipDraft('');
    if (!next || next === oldTag || !activeNote) return;
    const updated = Array.from(new Set((Array.isArray(activeNote.tags) ? activeNote.tags : []).map((t) => (t === oldTag ? next : t))));
    updateNote(activeNote.id, { tags: updated }, { skipRevision: true });
    showToast(`Changed #${oldTag} → #${next} on this note`);
  };

  const spawnFromTemplate = async (tpl) => {
    setTemplateMenuOpen(false);
    const title = window.prompt(`Title for new "${tpl.name}":`, tpl.name) || '';
    if (!title.trim()) return;
    await createNote({
      title: title.trim(),
      domainId: domainFilter || tpl.domainId || domains[0]?.id,
      maturity: tpl.maturity,
      tags: tpl.tags,
      content: tpl.content(title.trim()),
    });
  };

  const extractSelectionToNote = async () => {
    const el = textareaRef.current;
    if (!el || !activeNote) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = (activeNote.content || '').slice(start, end).trim();
    if (!selected) {
      showToast('Highlight a paragraph first to extract it into a new linked Scroll.', 'warn');
      return;
    }
    const suggested = selected.split('\n')[0].replace(/^#+\s*/, '').replace(/[*_`]/g, '').slice(0, 48).trim() || 'Extracted Note';
    const newTitle = (window.prompt('New atomic Scroll title:', suggested) || '').trim();
    if (!newTitle) return;
    const created = await createNote(
      {
        title: newTitle,
        domainId: activeNote.domainId,
        maturity: 'tome',
        tags: [...(activeNote.tags || [])].slice(0, 2),
        content: `# ${newTitle}\n\n${selected}\n\n---\n*Extracted from [[${activeNote.title}]].*\n`,
      },
      false
    );
    const val = activeNote.content || '';
    const nextContent = `${val.slice(0, start)}[[${newTitle}]]${val.slice(end)}`;
    await updateNote(activeNote.id, { content: nextContent });
    await upsertEdge({
      sourceId: activeNote.id,
      targetId: created.id,
      type: 'derives_from',
      rationale: 'Extracted atomic concept',
    });
    showToast(`Extracted «${newTitle}» and linked it inline`);
  };

  const handleReplaceAll = () => {
    if (!activeNote || !findText) return;
    const src = activeNote.content || '';
    const parts = src.split(findText);
    if (parts.length <= 1) {
      showToast(`No matches for «${findText}»`);
      return;
    }
    updateNote(activeNote.id, { content: parts.join(replaceText) });
    showToast(`Replaced ${parts.length - 1} match${parts.length - 1 === 1 ? '' : 'es'}`);
  };

  const handleAddAlias = (e) => {
    e.preventDefault();
    const cleaned = aliasDraft.trim();
    if (!cleaned || !activeNote) return;
    if (!(activeNote.aliases || []).includes(cleaned)) {
      updateNote(activeNote.id, { aliases: [...(activeNote.aliases || []), cleaned] }, { skipRevision: true });
    }
    setAliasDraft('');
  };

  const handleAddTypedEdge = async (e) => {
    e.preventDefault();
    if (!activeNote || !edgeTarget) return;
    await upsertEdge({
      sourceId: activeNote.id,
      targetId: edgeTarget,
      type: edgeType,
      rationale: edgeRationale.trim(),
    });
    setEdgeTarget('');
    setEdgeRationale('');
    showToast('Forged typed relationship');
  };

  const convertUnlinkedMention = async (mention) => {
    const src = mention.note;
    const raw = src.content || '';
    const idx = raw.toLowerCase().indexOf(mention.term.toLowerCase());
    if (idx === -1) return;
    const matchedText = raw.slice(idx, idx + mention.term.length);
    const safeTitle = String(activeNote?.title || 'Untitled');
    const replacement =
      matchedText.toLowerCase() === safeTitle.toLowerCase()
        ? `[[${safeTitle}]]`
        : `[[${safeTitle}|${matchedText}]]`;
    const nextContent = raw.slice(0, idx) + replacement + raw.slice(idx + mention.term.length);
    await updateNote(src.id, { content: nextContent });
    showToast(`Linked «${src.title}» → «${safeTitle}»`);
  };

  const wordCount = activeNote ? countWords(activeNote.content) : 0;

  return (
    <div className={`rk-codex-layout ${inspectorOpen && !zenMode ? '' : 'inspector-hidden'} ${zenMode ? 'zen' : ''}`}>
      {/* Left Note List Rail */}
      {!zenMode && (
      <aside className="rk-note-list-rail">
        <div className="rk-rail-header">
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--text-faint)' }} />
            <input
              type="text"
              placeholder="Filter notes…"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              style={{ width: '100%', paddingLeft: 28, fontSize: 12.5 }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flexWrap: 'wrap', position: 'relative' }}>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{ fontSize: 11, padding: '4px 5px', flex: '1 1 78px', minWidth: 78 }}
            >
              <option value="updated">Recent</option>
              <option value="centrality">Crown Hubs</option>
              <option value="maturity">Maturity</option>
              <option value="title">A → Z</option>
            </select>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              {domainFilter && !areaFilter && (
                <button
                  type="button"
                  className={`rk-btn ${groupByArea ? 'rk-btn-bronze' : ''}`}
                  style={{ padding: '4px 6px', fontSize: 10.5, flexShrink: 0 }}
                  title="Group Scrolls by Area inside this Room"
                  onClick={() => setGroupByArea((v) => !v)}
                >
                  Grp
                </button>
              )}
              <button
                type="button"
                className="rk-btn"
                style={{ padding: '4px 6px', fontSize: 10.5, flexShrink: 0 }}
                title="New Scroll from template"
                onClick={() => setTemplateMenuOpen((v) => !v)}
              >
                Tpl
              </button>
              <button
                type="button"
                className="rk-btn"
                style={{ padding: '4px 6px', fontSize: 10.5, flexShrink: 0 }}
                onClick={() => createNote({ title: 'Untitled Scroll', maturity: 'whisper' })}
              >
                <Plus size={11.5} /> New
              </button>
            </div>

            {templateMenuOpen && (
              <div
                className="rk-autocomplete"
                style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, width: 'auto', zIndex: 40 }}
              >
                <div style={{ fontSize: 9.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-faint)', padding: '4px 8px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Scroll Templates</span>
                  <button type="button" onClick={() => setTemplateMenuOpen(false)}><X size={11} /></button>
                </div>
                {SCROLL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}
                    onClick={() => spawnFromTemplate(tpl)}
                  >
                    <span style={{ fontSize: 12, fontWeight: 500 }}>{tpl.name}</span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{tpl.subtitle}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Stage pipeline filter pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`rk-chip ${stageFilter === 'all' ? 'active' : ''}`}
              style={{
                fontSize: 10,
                padding: '2px 6px',
                cursor: 'pointer',
                background: stageFilter === 'all' ? 'rgba(200, 155, 90, 0.2)' : 'transparent',
                borderColor: stageFilter === 'all' ? 'var(--bronze)' : 'var(--border-hairline)',
                color: stageFilter === 'all' ? 'var(--bronze-light)' : 'var(--text-muted)',
              }}
              onClick={() => setStageFilter('all')}
            >
              All {stageCounts.all}
            </button>
            {MATURITY_STAGES.map((st) => {
              const active = stageFilter === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  className="rk-chip"
                  title={st.description}
                  style={{
                    fontSize: 10,
                    padding: '2px 6px',
                    cursor: 'pointer',
                    background: active ? `${st.color}28` : 'transparent',
                    borderColor: active ? st.color : 'var(--border-hairline)',
                    color: active ? st.color : 'var(--text-muted)',
                  }}
                  onClick={() => setStageFilter(st.id)}
                >
                  {st.label} {stageCounts[st.id] || 0}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rk-note-list">
          {filteredNotes.length === 0 ? (
            <div className="rk-empty" style={{ padding: 20 }}>
              <div style={{ fontSize: 12 }}>No matching notes.</div>
            </div>
          ) : (() => {
            const renderRow = (n) => {
              const dom = domainMap.get(n.domainId);
              const mat = MATURITY_MAP[n.maturity];
              const deg = vaultIndex.undirMap.get(n.id)?.size || 0;
              return (
                <div
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  className={`rk-note-row ${activeNote?.id === n.id ? 'active' : ''}`}
                  onClick={() => setActiveNoteId(n.id)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      setActiveNoteId(n.id);
                    }
                  }}
                  style={{ position: 'relative' }}
                >
                  <div className="rk-note-row-title" style={{ paddingRight: 22 }}>
                    <span className="rk-domain-dot" style={{ background: dom?.color || 'var(--bronze)', width: 6, height: 6 }} />
                    {n.pinned && <Pin size={10} style={{ color: 'var(--bronze)', flexShrink: 0 }} />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.title}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${n.title}`}
                    title="Move note to Trash"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      deleteNote(n.id);
                    }}
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      width: 20,
                      height: 20,
                      borderRadius: 4,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-faint)',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = '#df8078'; e.currentTarget.style.background = 'rgba(223,128,120,0.12)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-faint)'; e.currentTarget.style.background = 'transparent'; }}
                  >
                    <Trash2 size={11.5} />
                  </button>
                  <div className="rk-note-row-excerpt">
                    {stripMarkdownExcerpt(n.content, 105)}
                  </div>
                  <div className="rk-note-row-meta">
                    <span style={{ color: mat?.color }}>{mat?.label}</span>
                    {n.area && !(domainFilter && groupByArea && !areaFilter) && (
                      <>
                        <span>·</span>
                        <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 80 }}>
                          {n.area}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>{deg} links</span>
                    <span style={{ marginLeft: 'auto' }}>{formatRelativeTime(n.updatedAt)}</span>
                  </div>
                </div>
              );
            };

            const shouldGroup = Boolean(domainFilter && !areaFilter && groupByArea && filteredNotes.some((n) => n.area));
            if (!shouldGroup) return filteredNotes.map(renderRow);

            const buckets = new Map();
            for (const n of filteredNotes) {
              const key = n.area || 'General';
              if (!buckets.has(key)) buckets.set(key, []);
              buckets.get(key).push(n);
            }
            const keys = Array.from(buckets.keys()).sort((a, b) => {
              if (a === 'General') return 1;
              if (b === 'General') return -1;
              return a.localeCompare(b);
            });
            return keys.map((key) => (
              <div key={key} className="rk-rail-group">
                <div className="rk-rail-group-head">
                  <span>{key}</span>
                  <span>{buckets.get(key).length}</span>
                </div>
                {buckets.get(key).map(renderRow)}
              </div>
            ));
          })()}
        </div>
      </aside>
      )}

      {/* Center Writing Canvas */}
      <main className="rk-editor-column">
        {!activeNote ? (
          <div className="rk-empty" style={{ flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 600 }}>No Note Selected</div>
            <button type="button" className="rk-btn rk-btn-primary" onClick={() => createNote({ title: 'Untitled Note' })}>
              <Plus size={14} /> Create New Note
            </button>
          </div>
        ) : (
          <>
            <div className="rk-editor-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className="rk-btn-icon"
                  style={{ width: 25, height: 25, opacity: canGoBack ? 1 : 0.3 }}
                  disabled={!canGoBack}
                  title="Previous Scroll (Alt+←)"
                  onClick={goBackNote}
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  className="rk-btn-icon"
                  style={{ width: 25, height: 25, opacity: canGoForward ? 1 : 0.3, marginRight: 4 }}
                  disabled={!canGoForward}
                  title="Next Scroll (Alt+→)"
                  onClick={goForwardNote}
                >
                  <ArrowRight size={14} />
                </button>
                <input
                  type="text"
                  className="rk-title-input"
                  value={activeNote.title}
                  onChange={(e) => updateNote(activeNote.id, { title: e.target.value }, { skipRevision: true })}
                  placeholder="Scroll title…"
                />
                <button
                  type="button"
                  className={`rk-btn-icon ${activeNote.pinned ? 'active' : ''}`}
                  title={activeNote.pinned ? 'Unpin from Throne inner ring' : 'Pin near the Iron Throne'}
                  onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned }, { skipRevision: true })}
                >
                  <Pin size={14.5} />
                </button>
                <button
                  type="button"
                  className="rk-btn-icon"
                  title="Duplicate scroll"
                  onClick={() => duplicateNote(activeNote.id)}
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  id="btn-copy-cite"
                  className="rk-btn-icon"
                  title="Copy formatted citation (Title — Source · Room / Area)"
                  onClick={async () => {
                    const dom = domainMap.get(activeNote.domainId);
                    const where = [dom?.name, activeNote.area].filter(Boolean).join(' / ');
                    const cite = activeNote.source
                      ? `${activeNote.title} — ${activeNote.source}${where ? ` (${where})` : ''}`
                      : `[[${activeNote.title}]]${where ? ` (${where})` : ''}`;
                    try {
                      await navigator.clipboard.writeText(cite);
                      showToast(`Copied citation: ${cite.slice(0, 48)}${cite.length > 48 ? '…' : ''}`);
                    } catch {
                      showToast('Citation ready — copy from Source field');
                    }
                  }}
                >
                  <Quote size={13.5} />
                </button>
                <button
                  type="button"
                  className="rk-btn-icon"
                  title="Export this scroll as Markdown (.md)"
                  onClick={() => {
                    const dom = domainMap.get(activeNote.domainId);
                    const outTyped = outgoing
                      .filter((o) => !o.edge.implicit)
                      .map((o) => ({ type: o.edge.type, targetTitle: o.note.title, rationale: o.edge.rationale || '' }));
                    downloadSingleNoteMarkdown(activeNote, dom?.name, outTyped);
                    showToast(`Exported ${activeNote.title}.md`);
                  }}
                >
                  <Download size={14} />
                </button>
                <button
                  type="button"
                  className="rk-btn-icon"
                  title="Convene Small Council on this scroll"
                  onClick={() =>
                    createCouncilSession({
                      title: `Council: ${activeNote.title}`,
                      question: `Examine and expand "${activeNote.title}" through all six lenses.`,
                      focusNoteIds: [activeNote.id],
                    })
                  }
                >
                  <MessageSquareText size={14.5} />
                </button>
                <button
                  type="button"
                  className="rk-btn-icon"
                  title="Move scroll to Trash (recoverable in Settings → Trash)"
                  style={{ color: '#c46c64' }}
                  onClick={() => deleteNote(activeNote.id)}
                >
                  <Trash2 size={14.5} />
                </button>
              </div>

              <div className="rk-editor-meta-strip">
                <select
                  aria-label="Scroll room"
                  value={activeNote.domainId}
                  onChange={async (e) => {
                    const nextDomId = e.target.value;
                    await updateNote(activeNote.id, { domainId: nextDomId }, { skipRevision: true });
                    const targetName = domainMap.get(nextDomId)?.name || 'new room';
                    showToast(`Moved «${activeNote.title}» → ${targetName}`);
                  }}
                  style={{ fontSize: 11.5, padding: '3px 7px' }}
                >
                  {domains.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>

                <select
                  aria-label="Scroll area"
                  value={activeNote.area || ''}
                  onChange={async (e) => {
                    const val = e.target.value;
                    if (val === '__new__') {
                      const name = (window.prompt(`New area inside ${domainMap.get(activeNote.domainId)?.name || 'this Room'}:`) || '').trim();
                      if (!name) return;
                      await addAreaToDomain(activeNote.domainId, name);
                      await updateNote(activeNote.id, { area: name }, { skipRevision: true });
                      return;
                    }
                    await updateNote(activeNote.id, { area: val }, { skipRevision: true });
                  }}
                  style={{ fontSize: 11.5, padding: '3px 7px', color: activeNote.area ? 'var(--text-primary)' : 'var(--text-muted)' }}
                >
                  <option value="">Area: General</option>
                  {(domainMap.get(activeNote.domainId)?.areas || []).map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                  {activeNote.area && !(domainMap.get(activeNote.domainId)?.areas || []).includes(activeNote.area) && (
                    <option value={activeNote.area}>{activeNote.area}</option>
                  )}
                  <option value="__new__">+ New Area…</option>
                </select>

                <select
                  aria-label="Note maturity stage"
                  value={activeNote.maturity}
                  onChange={(e) => updateNote(activeNote.id, { maturity: e.target.value }, { skipRevision: true })}
                  style={{ fontSize: 11.5, padding: '3px 7px', color: MATURITY_MAP[activeNote.maturity]?.color }}
                >
                  {MATURITY_STAGES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label} ({m.sublabel})</option>
                  ))}
                </select>

                {(() => {
                  const linkCount = vaultIndex.undirMap.get(activeNote.id)?.size || 0;
                  const rd = computeStageReadiness(activeNote, linkCount, MATURITY_MAP);
                  const nextColor = rd.nextStage ? MATURITY_MAP[rd.nextStage]?.color : MATURITY_MAP.decree?.color;
                  return (
                    <div
                      title={rd.hint}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '2px 7px',
                        borderRadius: 999,
                        border: `1px solid ${rd.ready && rd.nextStage ? `${nextColor}88` : 'var(--border-hairline)'}`,
                        background: rd.ready && rd.nextStage ? `${nextColor}1a` : 'rgba(255,255,255,0.03)',
                        fontSize: 10.5,
                      }}
                    >
                      <div style={{ width: 34, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                        <div style={{ width: `${rd.progressPct}%`, height: '100%', background: nextColor || 'var(--bronze)' }} />
                      </div>
                      <span style={{ color: rd.ready ? nextColor : 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
                        {rd.nextStage ? `${rd.progressPct}%` : 'Final'}
                      </span>
                      {rd.nextStage && (
                        <button
                          type="button"
                          onClick={() => {
                            updateNote(activeNote.id, { maturity: rd.nextStage }, { skipRevision: true });
                            showToast(`Promoted «${activeNote.title}» → ${rd.nextLabel}`);
                          }}
                          style={{
                            color: nextColor,
                            fontSize: 10,
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2,
                            cursor: 'pointer',
                          }}
                        >
                          {rd.ready ? `→ ${rd.nextLabel}` : `Force ${rd.nextLabel}`}
                        </button>
                      )}
                    </div>
                  );
                })()}

                <input
                  type="text"
                  value={activeNote.source || ''}
                  onChange={(e) => updateNote(activeNote.id, { source: e.target.value }, { skipRevision: true })}
                  placeholder="Source, book, or URL…"
                  style={{ fontSize: 11.5, padding: '3px 8px', minWidth: 120, flex: 1, maxWidth: 240 }}
                />

                <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-faint)' }}>
                  {wordCount} words · {readingMinutes(activeNote.content)}m
                </span>
              </div>

              {/* Tags row: click to filter, double-click or pencil to edit inline, + Add tag (existing OR brand new) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', position: 'relative' }}>
                {(activeNote.tags || []).map((tag) =>
                  editingChipTag === tag ? (
                    <form
                      key={tag}
                      style={{ display: 'inline-flex', alignItems: 'center' }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitChipRename(tag);
                        chipCommittedRef.current = true;
                      }}
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingChipDraft}
                        onChange={(e) => setEditingChipDraft(e.target.value)}
                        onBlur={() => commitChipRename(tag)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingChipTag(null);
                            setEditingChipDraft('');
                          }
                        }}
                        style={{ width: 96, fontSize: 11, padding: '1px 6px', fontFamily: 'var(--font-mono)', borderColor: 'var(--bronze)' }}
                      />
                    </form>
                  ) : (
                    <span
                      key={tag}
                      className="rk-chip rk-chip-mono"
                      style={{ gap: 4, padding: '1px 6px' }}
                      onDoubleClick={() => {
                        setEditingChipTag(tag);
                        setEditingChipDraft(tag);
                      }}
                    >
                      <button type="button" onClick={() => setTagFilter(tag)} title="Filter by tag (double-click chip to rename)" style={{ color: 'var(--bronze-light)' }}>
                        #{tag}
                      </button>
                      <button
                        type="button"
                        style={{ color: 'var(--text-faint)' }}
                        title="Rename tag on this scroll"
                        onClick={() => {
                          setEditingChipTag(tag);
                          setEditingChipDraft(tag);
                        }}
                      >
                        <Pencil size={9.5} />
                      </button>
                      <button
                        type="button"
                        style={{ color: 'var(--text-faint)' }}
                        title="Remove tag"
                        onClick={() => updateNote(activeNote.id, { tags: activeNote.tags.filter((t) => t !== tag) }, { skipRevision: true })}
                      >
                        <X size={10} />
                      </button>
                    </span>
                  )
                )}
                <div style={{ position: 'relative', display: 'inline-flex' }}>
                  <form onSubmit={handleAddTag} style={{ display: 'inline-flex' }}>
                    <input
                      type="text"
                      value={tagDraft}
                      onFocus={() => setTagAcOpen(true)}
                      onBlur={() => setTimeout(() => setTagAcOpen(false), 150)}
                      onChange={(e) => { setTagDraft(e.target.value); setTagAcOpen(true); }}
                      placeholder="+ Add / new tag"
                      style={{ width: 114, fontSize: 11, padding: '2px 7px', borderStyle: 'dashed' }}
                    />
                  </form>
                  {tagAcOpen && (() => {
                    const cleanDraft = sanitizeTag(tagDraft);
                    const exactExists = cleanDraft && allTags.some((t) => t.tag.toLowerCase() === cleanDraft.toLowerCase());
                    const showCreate = cleanDraft && !exactExists;
                    if (!showCreate && tagSuggestions.length === 0) return null;
                    return (
                      <div
                        className="rk-autocomplete"
                        style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, width: 196, zIndex: 45 }}
                      >
                        {showCreate && (
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              addTagValue(cleanDraft);
                            }}
                            style={{ borderBottom: tagSuggestions.length ? '1px solid var(--border-hairline)' : 'none' }}
                          >
                            <Plus size={11} style={{ color: 'var(--sage)' }} />
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--sage)' }}>
                              Create #{cleanDraft}
                            </span>
                          </button>
                        )}
                        {tagSuggestions.map((ts) => (
                          <button
                            key={ts.tag}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              addTagValue(ts.tag);
                            }}
                          >
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--bronze-light)' }}>#{ts.tag}</span>
                            <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-faint)' }}>{ts.count}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Formatting & View Toolbar */}
            <div className="rk-editor-toolbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Heading" onClick={() => insertAtCursor('## ', '', 'Section Heading')}>
                  <Heading2 size={13} />
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Bold" onClick={() => insertAtCursor('**', '**', 'bold')}>
                  <Bold size={13} />
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Italic" onClick={() => insertAtCursor('*', '*', 'italic')}>
                  <Italic size={13} />
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Quote" onClick={() => insertAtCursor('> ', '', 'Quoted insight')}>
                  <Quote size={13} />
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Bullet list" onClick={() => insertAtCursor('- ', '', 'Point')}>
                  <List size={13} />
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Code block" onClick={() => insertAtCursor('\n```\n', '\n```\n', 'code')}>
                  <Code size={13} />
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 25, height: 25 }} title="Table" onClick={() => insertAtCursor('\n| Concept | Signal | Tension |\n|---|---|---|\n| ', ' |  |  |\n', 'Row')}>
                  <Table2 size={13} />
                </button>
                <button
                  type="button"
                  className="rk-btn"
                  style={{ padding: '2px 6px', fontSize: 10.5, marginLeft: 3 }}
                  title="Insert wikilink (or type [[)"
                  onClick={() => insertAtCursor('[[', ']]', '')}
                >
                  <Link2 size={11} /> [[Link]]
                </button>
                <button
                  type="button"
                  className="rk-btn-icon"
                  style={{ width: 25, height: 25, marginLeft: 2 }}
                  title="Extract highlighted text into a new linked atomic Scroll"
                  onClick={extractSelectionToNote}
                >
                  <Scissors size={12.5} />
                </button>
                <button
                  type="button"
                  className={`rk-btn-icon ${findOpen ? 'active' : ''}`}
                  style={{ width: 25, height: 25 }}
                  title="Find & replace in this scroll"
                  onClick={() => setFindOpen((v) => !v)}
                >
                  <Search size={12.5} />
                </button>
                <input
                  ref={attachInputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={async (e) => {
                    if (e.target.files?.length) await handleAttachFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="rk-btn-icon"
                  style={{ width: 25, height: 25 }}
                  title="Attach PDF, image, audio, or file to this scroll"
                  onClick={() => attachInputRef.current?.click()}
                >
                  <Paperclip size={12.5} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div className="rk-seg">
                  <button type="button" className={viewMode === 'write' ? 'active' : ''} onClick={() => setViewMode('write')}>Write</button>
                  <button type="button" className={viewMode === 'split' ? 'active' : ''} onClick={() => setViewMode('split')}>
                    <Columns2 size={11.5} /> Split
                  </button>
                  <button type="button" className={viewMode === 'read' ? 'active' : ''} onClick={() => setViewMode('read')}>
                    <Eye size={11.5} /> Read
                  </button>
                </div>
                <button
                  type="button"
                  className={`rk-btn-icon ${zenMode ? 'active' : ''}`}
                  style={{ width: 25, height: 25 }}
                  title="Focus / Zen mode (Cmd/Ctrl+Shift+F)"
                  onClick={() => setZenMode((v) => !v)}
                >
                  {zenMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
                {!zenMode && (
                  <button
                    type="button"
                    className={`rk-btn-icon ${inspectorOpen ? 'active' : ''}`}
                    style={{ width: 25, height: 25 }}
                    title="Toggle Knowledge Inspector"
                    onClick={() => setInspectorOpen((v) => !v)}
                  >
                    <PanelRight size={13.5} />
                  </button>
                )}
              </div>
            </div>

            {findOpen && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 16px', background: 'var(--bg-chamber)', borderBottom: '1px solid var(--border-hairline)', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={findText}
                  onChange={(e) => setFindText(e.target.value)}
                  placeholder="Find text…"
                  style={{ fontSize: 11.5, padding: '3px 7px', width: 150 }}
                />
                <input
                  type="text"
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  placeholder="Replace with…"
                  style={{ fontSize: 11.5, padding: '3px 7px', width: 150 }}
                />
                <button type="button" className="rk-btn rk-btn-bronze" style={{ padding: '3px 9px', fontSize: 11 }} onClick={handleReplaceAll}>
                  Replace All
                </button>
                <button type="button" className="rk-btn-icon" style={{ width: 22, height: 22, marginLeft: 'auto' }} onClick={() => setFindOpen(false)}>
                  <X size={12.5} />
                </button>
              </div>
            )}

            {/* Editor & Preview Panes */}
            <div className={`rk-editor-panes ${viewMode === 'split' ? 'split' : ''}`}>
              {viewMode !== 'read' && (
                <textarea
                  ref={textareaRef}
                  className="rk-markdown-textarea"
                  value={activeNote.content || ''}
                  onChange={handleBodyChange}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder="Write in Markdown… type [[ to weave live links across your Keep."
                  spellCheck
                />
              )}
              {viewMode !== 'write' && (
                <div className="rk-preview-pane">
                  <MarkdownView
                    content={activeNote.content || ''}
                    notes={notes}
                    onWikilinkClick={(title) => openOrForgeByTitle(title)}
                    onTagClick={(tag) => setTagFilter(tag)}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* Right Intelligence Inspector */}
      {inspectorOpen && !zenMode && (
        <aside className="rk-inspector">
          <div className="rk-inspector-tabs">
            <button type="button" className={inspectorTab === 'links' ? 'active' : ''} onClick={() => setInspectorTab('links')}>
              Links ({outgoing.length + incoming.length})
            </button>
            <button type="button" className={inspectorTab === 'echoes' ? 'active' : ''} onClick={() => setInspectorTab('echoes')}>
              Echoes
            </button>
            <button type="button" className={inspectorTab === 'files' ? 'active' : ''} onClick={() => setInspectorTab('files')}>
              Files ({attachments.length})
            </button>
            <button type="button" className={inspectorTab === 'history' ? 'active' : ''} onClick={() => setInspectorTab('history')}>
              History
            </button>
          </div>

          <div className="rk-inspector-body">
            {!activeNote ? null : inspectorTab === 'links' ? (
              <>
                {/* Add typed semantic edge */}
                <form onSubmit={handleAddTypedEdge} className="rk-section-box" style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-hairline)' }}>
                  <div className="rk-section-title">Forge Typed Relation</div>
                  <select value={edgeType} onChange={(e) => setEdgeType(e.target.value)} style={{ fontSize: 12, padding: '5px 7px' }}>
                    {EDGE_TYPES.filter((t) => t.id !== 'links').map((t) => (
                      <option key={t.id} value={t.id}>{t.label} ({t.verb})</option>
                    ))}
                  </select>
                  <select value={edgeTarget} onChange={(e) => setEdgeTarget(e.target.value)} style={{ fontSize: 12, padding: '5px 7px' }}>
                    <option value="">Select target scroll…</option>
                    {notes.filter((n) => n.id !== activeNote.id).map((n) => (
                      <option key={n.id} value={n.id}>{n.title}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={edgeRationale}
                    onChange={(e) => setEdgeRationale(e.target.value)}
                    placeholder="Why does this relation hold?"
                    style={{ fontSize: 11.5, padding: '5px 7px' }}
                  />
                  <button type="submit" disabled={!edgeTarget} className="rk-btn rk-btn-bronze" style={{ padding: '5px 8px', fontSize: 11.5 }}>
                    <Link2 size={12} /> Add Link
                  </button>
                </form>

                <button
                  type="button"
                  id="btn-codex-autoweave"
                  className="rk-btn"
                  style={{ width: '100%', padding: '6px 9px', fontSize: 11.5, borderColor: 'var(--border-strong)', color: 'var(--bronze-light)' }}
                  title="Automatically analyze and link this note to related notes"
                  onClick={() => autoWeaveNote(activeNote.id)}
                >
                  <Wand2 size={12} /> Auto-Link This Note
                </button>

                {/* Outgoing links */}
                <div className="rk-section-box">
                  <div className="rk-section-title">
                    <span>Outgoing ({outgoing.length})</span>
                  </div>
                  {outgoing.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>No outgoing references yet. Type <code>[[</code> or click Auto-Weave.</div>
                  ) : (
                    outgoing.map(({ edge, note, meta }) => (
                      <div key={edge.id} className="rk-link-card" style={{ cursor: 'pointer' }} onClick={() => setActiveNoteId(note.id)}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }}>{note.title}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            {edge.auto && (
                              <span style={{ fontSize: 8.5, padding: '1px 4px', borderRadius: 3, background: 'rgba(200,155,90,0.14)', color: 'var(--bronze-light)', border: '1px solid rgba(200,155,90,0.28)', textTransform: 'uppercase' }}>
                                auto
                              </span>
                            )}
                            <span style={{ fontSize: 9.5, color: meta.color, textTransform: 'uppercase' }}>{meta.label}</span>
                            {!edge.implicit && (
                              <button
                                type="button"
                                style={{ color: 'var(--text-faint)' }}
                                title="Remove typed relation"
                                onClick={(e) => { e.stopPropagation(); removeEdge(edge.id); }}
                              >
                                <X size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                        {edge.rationale && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{edge.rationale}</div>}
                      </div>
                    ))
                  )}
                </div>

                {/* Incoming backlinks */}
                <div className="rk-section-box">
                  <div className="rk-section-title">
                    <span>Backlinks ({incoming.length})</span>
                  </div>
                  {incoming.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>No other scrolls point here yet.</div>
                  ) : (
                    incoming.map(({ edge, note, meta }) => (
                      <button key={edge.id} type="button" className="rk-link-card" onClick={() => setActiveNoteId(note.id)}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }}>{note.title}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 9.5, color: meta.color, textTransform: 'uppercase' }}>
                            {edge.auto && (
                              <span style={{ fontSize: 8.5, padding: '1px 4px', borderRadius: 3, background: 'rgba(200,155,90,0.14)', color: 'var(--bronze-light)', border: '1px solid rgba(200,155,90,0.28)' }}>
                                auto
                              </span>
                            )}
                            {meta.inverseVerb}
                          </span>
                        </div>
                        {edge.rationale && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{edge.rationale}</div>}
                      </button>
                    ))
                  )}
                </div>

                {/* Unlinked mentions */}
                <div className="rk-section-box">
                  <div className="rk-section-title">
                    <span>Unlinked Mentions ({unlinkedMentions.length})</span>
                  </div>
                  {unlinkedMentions.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>All title/alias mentions are woven cleanly.</div>
                  ) : (
                    unlinkedMentions.map((m) => (
                      <div key={m.note.id} className="rk-link-card">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <button type="button" style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }} onClick={() => setActiveNoteId(m.note.id)}>
                            {m.note.title}
                          </button>
                          <button
                            type="button"
                            className="rk-chip"
                            style={{ fontSize: 10, color: 'var(--bronze-light)', borderColor: 'var(--border-strong)' }}
                            onClick={() => convertUnlinkedMention(m)}
                          >
                            Link
                          </button>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.snippet}</div>
                      </div>
                    ))
                  )}
                </div>

                {/* Aliases */}
                <div className="rk-section-box">
                  <div className="rk-section-title">Aliases (For Auto-Linking)</div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {(activeNote.aliases || []).map((a) => (
                      <span key={a} className="rk-chip" style={{ fontSize: 11 }}>
                        {a}
                        <button type="button" onClick={() => updateNote(activeNote.id, { aliases: activeNote.aliases.filter((x) => x !== a) }, { skipRevision: true })}>
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <form onSubmit={handleAddAlias}>
                    <input
                      type="text"
                      value={aliasDraft}
                      onChange={(e) => setAliasDraft(e.target.value)}
                      placeholder="+ alternate title / alias"
                      style={{ width: '100%', fontSize: 11.5, padding: '4px 7px' }}
                    />
                  </form>
                </div>
              </>
            ) : inspectorTab === 'echoes' ? (
              <div className="rk-section-box">
                <div className="rk-section-title">
                  <span>TF-IDF &amp; Graph Echoes</span>
                  <Sparkles size={11} style={{ color: 'var(--bronze)' }} />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Computed locally via TF-IDF cosine similarity, tag affinity, and 2-hop shared neighbors.
                </div>
                {related.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>Add more prose to compute semantic echoes.</div>
                ) : (
                  related.map((r) => (
                    <div key={r.note.id} className="rk-link-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <button type="button" style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)', textAlign: 'left' }} onClick={() => setActiveNoteId(r.note.id)}>
                          {r.note.title}
                        </button>
                        <span className="rk-chip rk-chip-mono" style={{ fontSize: 9.5, color: r.crossDomain ? 'var(--bronze-light)' : 'var(--text-muted)' }}>
                          {Math.round(r.score * 100)}%
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {r.crossDomain ? 'Cross-domain bridge · ' : ''}{domainMap.get(r.note.domainId)?.name}
                        </span>
                        {r.isLinked ? (
                          <span style={{ fontSize: 10, color: 'var(--sage)' }}>Linked</span>
                        ) : (
                          <button
                            type="button"
                            className="rk-chip"
                            style={{ fontSize: 10, color: 'var(--bronze-light)' }}
                            onClick={async () => {
                              await upsertEdge({ sourceId: activeNote.id, targetId: r.note.id, type: r.crossDomain ? 'analogizes' : 'supports', rationale: 'Discovered via local TF-IDF echo' });
                              showToast(`Forged ${r.crossDomain ? 'cross-domain analogy' : 'support link'}`);
                            }}
                          >
                            + Link
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : inspectorTab === 'files' ? (
              <div className="rk-section-box">
                <div className="rk-section-title">
                  <span>Attached Files ({attachments.length})</span>
                  <Paperclip size={11} />
                </div>

                <div
                  onDragOver={(e) => { e.preventDefault(); setDropActive(true); }}
                  onDragLeave={() => setDropActive(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDropActive(false);
                    if (e.dataTransfer?.files?.length) await handleAttachFiles(e.dataTransfer.files);
                  }}
                  style={{
                    border: `1px dashed ${dropActive ? 'var(--bronze-light)' : 'var(--border-strong)'}`,
                    borderRadius: 'var(--radius-sm)',
                    padding: '12px 10px',
                    textAlign: 'center',
                    background: dropActive ? 'rgba(200,155,90,0.09)' : 'var(--bg-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Upload size={15} style={{ color: 'var(--bronze)' }} />
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Drop PDFs, images, audio, or docs here
                  </div>
                  <button
                    type="button"
                    className="rk-btn rk-btn-bronze"
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    onClick={() => attachInputRef.current?.click()}
                  >
                    + Attach File
                  </button>
                </div>

                {attachments.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
                    No files attached to this scroll yet. Stored 100% offline in IndexedDB.
                  </div>
                ) : (
                  attachments.map((att) => (
                    <div key={att.id} className="rk-link-card" style={{ gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <FileText size={14} style={{ color: 'var(--bronze-light)', flexShrink: 0 }} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {att.name}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                            {String(att.kind || 'file').toUpperCase()} · {formatFileSize(att.size)}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="rk-chip"
                          style={{ fontSize: 10.5, color: 'var(--bronze-light)', borderColor: 'var(--border-strong)' }}
                          onClick={() => setPreviewAttachment(att)}
                        >
                          <Eye size={10} /> {att.kind === 'audio' ? 'Play' : 'View'}
                        </button>
                        <button
                          type="button"
                          className="rk-chip"
                          style={{ fontSize: 10.5 }}
                          onClick={() => handleDownloadAttachment(att)}
                        >
                          <Download size={10} /> Save
                        </button>
                        <button
                          type="button"
                          className="rk-chip"
                          style={{ fontSize: 10.5, marginLeft: 'auto', color: '#c46c64' }}
                          title="Delete attachment"
                          onClick={() => removeAttachment(att.id)}
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="rk-section-box">
                <div className="rk-section-title">
                  <span>Saved Revisions ({revisions.length})</span>
                  <History size={11} />
                </div>
                {revisions.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
                    Snapshots appear automatically as you edit this scroll.
                  </div>
                ) : (
                  revisions.map((rev) => (
                    <div key={rev.id} className="rk-link-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--bronze-light)' }}>
                          {formatRelativeTime(rev.createdAt)}
                        </span>
                        <button
                          type="button"
                          className="rk-chip"
                          style={{ fontSize: 10 }}
                          onClick={() => {
                            updateNote(activeNote.id, { content: rev.content });
                            showToast('Restored revision snapshot');
                          }}
                        >
                          Restore
                        </button>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {countWords(rev.content)} words · {(rev.content || '').slice(0, 80)}…
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Inline [[wikilink]] autocomplete popover */}
      {acState.open && acCandidates.length > 0 && (
        <div className="rk-autocomplete" style={{ left: acState.x, top: acState.y }}>
          <div style={{ fontSize: 9.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-faint)', padding: '4px 8px' }}>
            Weave Link
          </div>
          {acCandidates.map((cand, i) => (
            <button
              key={cand.id}
              type="button"
              className={i === acState.activeIdx ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                commitAutocomplete(cand.title);
              }}
            >
              <span className="rk-domain-dot" style={{ background: domainMap.get(cand.domainId)?.color || 'var(--bronze)' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cand.title}</span>
            </button>
          ))}
        </div>
      )}

      <AttachmentViewerModal attachment={previewAttachment} onClose={() => setPreviewAttachment(null)} />
    </div>
  );
}
