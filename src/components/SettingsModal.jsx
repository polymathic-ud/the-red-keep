import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  FileArchive,
  FileUp,
  Hash,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../db/schema';
import { downloadVaultJSON, downloadVaultMarkdownZip } from '../db/vaultIO';
import { ACCEPTED_FILE_EXTENSIONS } from '../engine/documentImporter';
import { loadAIConfig, saveAIConfig } from '../engine/councilEngine';
import {
  AI_PRESETS,
  ROTATION_SLOTS,
  clearAllCooldowns,
  defaultRotationPool,
  getRotationStatus,
  testAIConnection,
  testAllProviders,
} from '../engine/llmRouter';
import { sanitizeTag } from '../engine/wikilinkParser';
import { useVault } from '../state/VaultContext';

const PRESET_COLORS = ['#c89b5a', '#c95c48', '#7b97ab', '#6e9a82', '#b8845e', '#a38976', '#c4453d', '#8fa399'];

export function SettingsModal() {
  const {
    notes,
    domains,
    edges,
    attachmentMeta,
    allTags,
    trash,
    autoWeaveCfg,
    updateAutoWeaveConfig,
    autoTagCfg,
    updateAutoTagConfig,
    autoWeaveVault,
    pruneAutoEdges,
    maturityStages,
    edgeTypes,
    councilSeats,
    labelOverrides,
    updateLabelOverride,
    resetLabelOverrides,
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    setSettingsTab,
    settingsFocusDomainId,
    setSettingsFocusDomainId,
    setActiveView,
    setTagFilter,
    saveDomain,
    deleteDomain,
    addAreaToDomain,
    renameAreaInDomain,
    deleteAreaFromDomain,
    inferSectorDetails,
    runSortAudit,
    lastSortAuditAt,
    createGlobalTag,
    renameTagGlobally,
    deleteTagGlobally,
    restoreFromTrash,
    deleteTrashForever,
    emptyTrash,
    importDocumentsBatch,
    replaceVaultFromSnapshot,
    resetToSeed,
    showToast,
  } = useVault();

  const tab = settingsTab || 'vault';
  const setTab = setSettingsTab;

  const [newDomName, setNewDomName] = useState('');
  const [newDomSub, setNewDomSub] = useState('');
  const [newDomDesc, setNewDomDesc] = useState('');
  const [newDomKeywords, setNewDomKeywords] = useState('');
  const [newDomColor, setNewDomColor] = useState(PRESET_COLORS[0]);
  const [editingDomId, setEditingDomId] = useState(null);
  const [editingDomDraft, setEditingDomDraft] = useState({ name: '', subtitle: '', description: '', keywords: '', color: PRESET_COLORS[0] });
  const [sectorFillBusy, setSectorFillBusy] = useState(false);
  const [areaDrafts, setAreaDrafts] = useState({});
  const [editingArea, setEditingArea] = useState(null); // { domId, name }
  const [editingAreaDraft, setEditingAreaDraft] = useState('');
  const [aiCfg, setAiCfg] = useState(() => loadAIConfig());
  const [aiTestBusy, setAiTestBusy] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);
  const [poolTestBusy, setPoolTestBusy] = useState(false);
  const [poolTestResults, setPoolTestResults] = useState([]);
  const [cooldownTick, setCooldownTick] = useState(0);
  const [importBusy, setImportBusy] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const [importErrors, setImportErrors] = useState([]);
  const [importDomainId, setImportDomainId] = useState('auto');
  const [importArea, setImportArea] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Tag Manager state
  const [tagSearch, setTagSearch] = useState('');
  const [newTagDraft, setNewTagDraft] = useState('');
  const [blocklistDraft, setBlocklistDraft] = useState(() => (autoTagCfg?.blocklist || []).join(', '));
  const [editingTag, setEditingTag] = useState(null);
  const [editingTagDraft, setEditingTagDraft] = useState('');

  React.useEffect(() => {
    if (!settingsOpen || settingsTab !== 'domains' || !settingsFocusDomainId) return;
    const target = domains.find((d) => d.id === settingsFocusDomainId);
    if (target) {
      setEditingDomId(target.id);
      setEditingDomDraft({
        name: target.name || '',
        subtitle: target.subtitle || '',
        description: target.description || '',
        keywords: Array.isArray(target.keywords) ? target.keywords.join(', ') : '',
        color: target.color || PRESET_COLORS[0],
      });
    }
    setSettingsFocusDomainId(null);
  }, [settingsOpen, settingsTab, settingsFocusDomainId, domains, setSettingsFocusDomainId]);

  const startEditDomain = (d) => {
    setEditingDomId(d.id);
    setEditingDomDraft({
      name: d.name || '',
      subtitle: d.subtitle || '',
      description: d.description || '',
      keywords: Array.isArray(d.keywords) ? d.keywords.join(', ') : '',
      color: d.color || PRESET_COLORS[0],
    });
  };

  const commitEditDomain = async (e, dom) => {
    e.preventDefault();
    const cleanName = editingDomDraft.name.trim();
    if (!cleanName) return;
    const keywords = String(editingDomDraft.keywords || '')
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    await saveDomain({
      ...dom,
      name: cleanName,
      subtitle: editingDomDraft.subtitle.trim() || 'Custom Sector',
      description: editingDomDraft.description.trim(),
      keywords,
      color: editingDomDraft.color || dom.color,
    });
    setEditingDomId(null);
    showToast(`Updated sector «${cleanName}»`);
  };

  const fileInputRef = useRef(null);
  const jsonInputRef = useRef(null);

  if (!settingsOpen) return null;

  const filteredTags = allTags.filter((t) =>
    !tagSearch.trim() || t.tag.toLowerCase().includes(tagSearch.trim().toLowerCase())
  );

  const commitTagRename = async (oldTag) => {
    const clean = sanitizeTag(editingTagDraft);
    setEditingTag(null);
    setEditingTagDraft('');
    if (!clean || clean === oldTag) return;
    await renameTagGlobally(oldTag, clean);
  };

  const processFiles = async (fileList) => {
    if (!fileList?.length) return;
    setImportBusy(true);
    setImportErrors([]);
    setImportStatus('Preparing files…');
    try {
      const targetDom = importDomainId || 'auto';
      const result = await importDocumentsBatch(
        fileList,
        targetDom,
        (msg) => setImportStatus(msg),
        targetDom === 'auto' ? '' : importArea
      );
      if (result.errors.length) {
        setImportErrors(result.errors);
      }
      if (result.notes.length && !result.errors.length) {
        setActiveView('codex');
        setSettingsOpen(false);
      }
    } catch (err) {
      setImportErrors([err?.message || 'Import failed']);
      showToast(`Import failed: ${err.message}`, 'warn');
    } finally {
      setImportBusy(false);
      setImportStatus('');
    }
  };

  const handleImportFiles = async (e) => {
    const files = e.target.files;
    if (files?.length) await processFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer?.files?.length) {
      await processFiles(e.dataTransfer.files);
    }
  };

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text);
      if (!snapshot.notes) throw new Error('Invalid Red Keep snapshot format.');
      await replaceVaultFromSnapshot(snapshot);
    } catch (err) {
      showToast(`Snapshot restore failed: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleAddDomain = async (e) => {
    e.preventDefault();
    if (!newDomName.trim()) return;
    const angle = Math.round((domains.length * 52) % 360) - 90;
    const keywords = String(newDomKeywords || '')
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    await saveDomain({
      name: newDomName.trim(),
      subtitle: newDomSub.trim() || 'Custom Sector',
      description: newDomDesc.trim(),
      keywords,
      color: newDomColor,
      angle,
    });
    setNewDomName('');
    setNewDomSub('');
    setNewDomDesc('');
    setNewDomKeywords('');
    showToast('Added new Sector');
  };

  const handleSaveAI = (e) => {
    e.preventDefault();
    saveAIConfig(aiCfg);
    showToast('Saved AI Bridge locally in browser');
  };

  return (
    <div className="rk-modal-backdrop" onMouseDown={() => setSettingsOpen(false)}>
      <div
        className="rk-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Settings and Vault I/O"
        style={{ width: 730 }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="rk-modal-header">
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            Settings, Labels &amp; Backups
          </div>
          <button type="button" className="rk-btn-icon" onClick={() => setSettingsOpen(false)}>
            <X size={15} />
          </button>
        </div>

        <div className="rk-inspector-tabs" style={{ padding: '0 10px' }}>
          <button type="button" className={tab === 'vault' ? 'active' : ''} onClick={() => setTab('vault')}>
            Uploads &amp; Backups
          </button>
          <button type="button" className={tab === 'domains' ? 'active' : ''} onClick={() => setTab('domains')}>
            Sectors ({domains.length})
          </button>
          <button type="button" className={tab === 'tags' ? 'active' : ''} onClick={() => setTab('tags')}>
            Tags ({allTags.length})
          </button>
          <button type="button" className={tab === 'labels' ? 'active' : ''} onClick={() => setTab('labels')}>
            Labels
          </button>
          <button type="button" className={tab === 'trash' ? 'active' : ''} onClick={() => setTab('trash')}>
            Trash ({trash.length})
          </button>
          <button type="button" className={tab === 'ai' ? 'active' : ''} onClick={() => setTab('ai')}>
            AI Bridge
          </button>
        </div>

        <div className="rk-modal-body">
          {tab === 'vault' && (
            <>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Your entire second brain persists locally inside your browser’s <strong>IndexedDB</strong>—offline, instant, and private. Currently holding <strong>{notes.length} scrolls</strong> and <strong>{attachmentMeta.length} stored attachment{attachmentMeta.length === 1 ? '' : 's'}</strong>.
              </div>

              {/* Multi-Format Drag & Drop Document Importer */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                style={{
                  border: `1.5px dashed ${dragActive ? 'var(--bronze-light)' : 'var(--border-strong)'}`,
                  borderRadius: 'var(--radius-md)',
                  background: dragActive ? 'rgba(200, 155, 90, 0.08)' : 'var(--bg-chamber)',
                  padding: '18px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 10,
                  transition: 'background-color 140ms ease, border-color 140ms ease',
                }}
              >
                <FileUp size={22} style={{ color: 'var(--bronze-light)' }} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                    Drop PDFs, Word Docs, Markdown, CSV, HTML, Images or Audio
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    Files are parsed offline into searchable notes with smart titles, auto-assigned stage (Idea / Note / Brief / Final), auto-sorting into the best Sector, existing-tag matching &amp; Auto-Link.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <select
                    value={importDomainId || 'auto'}
                    onChange={(e) => { setImportDomainId(e.target.value); setImportArea(''); }}
                    style={{ fontSize: 12, padding: '5px 8px' }}
                    aria-label="Target sector for imported files"
                  >
                    <option value="auto">Auto-detect best sector (prompt if none fits)</option>
                    {domains.map((d) => (
                      <option key={d.id} value={d.id}>Sector: {d.name}</option>
                    ))}
                  </select>
                  {importDomainId !== 'auto' && (
                    <select
                      value={importArea}
                      onChange={(e) => setImportArea(e.target.value)}
                      style={{ fontSize: 12, padding: '5px 8px' }}
                      aria-label="Target area for imported files"
                    >
                      <option value="">Area: Auto / General</option>
                      {(domains.find((d) => d.id === importDomainId)?.areas || []).map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_EXTENSIONS}
                    multiple
                    hidden
                    onChange={handleImportFiles}
                  />
                  <button
                    type="button"
                    className="rk-btn rk-btn-primary"
                    disabled={importBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {importBusy ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                    {importBusy ? 'Importing…' : 'Choose Files'}
                  </button>
                </div>
                {importStatus && (
                  <div style={{ fontSize: 11.5, color: 'var(--bronze-light)', fontFamily: 'var(--font-mono)' }}>
                    {importStatus}
                  </div>
                )}
                {importErrors.length > 0 && (
                  <div style={{ width: '100%', textAlign: 'left', fontSize: 11.5, color: '#e69b94', background: 'rgba(196,69,61,0.10)', border: '1px solid var(--border-crimson)', borderRadius: 5, padding: '8px 10px' }}>
                    {importErrors.map((err, i) => (
                      <div key={i}>• {err}</div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rk-diag-grid">
                <div className="rk-panel-card" style={{ padding: 14 }}>
                  <div className="rk-section-title">Export Archive</div>
                  <button
                    type="button"
                    className="rk-btn rk-btn-bronze"
                    onClick={() => downloadVaultMarkdownZip(notes, domains, edges)}
                  >
                    <FileArchive size={14} /> Obsidian Markdown (.zip)
                  </button>
                  <button type="button" className="rk-btn" onClick={() => downloadVaultJSON()}>
                    <Download size={14} /> Full JSON Snapshot
                  </button>
                  <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                    JSON snapshots capture all text, links, maps &amp; an attachment manifest (binary PDFs/media remain in IndexedDB; download originals via each Scroll’s Files tab).
                  </div>
                </div>

                <div className="rk-panel-card" style={{ padding: 14 }}>
                  <div className="rk-section-title">Restore Snapshot</div>
                  <input ref={jsonInputRef} type="file" accept=".json" hidden onChange={handleImportJson} />
                  <button type="button" className="rk-btn" onClick={() => jsonInputRef.current?.click()}>
                    <Upload size={14} /> Restore JSON Snapshot
                  </button>
                  <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                    Restores notes, typed edges, chambers, War Table maps, and Small Council sessions from a previous backup.
                  </div>
                </div>
              </div>

              {/* Upload-Only Auto-Tagging Controls */}
              <div className="rk-panel-card" style={{ padding: 14 }}>
                <div className="rk-section-title">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Hash size={12} style={{ color: 'var(--sage)' }} />
                    Auto-Tag New Uploads
                  </span>
                  <span className="rk-chip rk-chip-mono" style={{ fontSize: 10 }}>
                    existing tags only
                  </span>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(autoTagCfg?.enabled)}
                    onChange={(e) => updateAutoTagConfig({ enabled: e.target.checked })}
                    style={{ width: 15, height: 15, accentColor: 'var(--sage)' }}
                  />
                  Automatically match &amp; apply existing tags <strong>only when new files are uploaded</strong>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'center' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Max Existing Tags / Upload</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--bronze-light)' }}>
                        {autoTagCfg?.maxTags ?? 5}
                      </strong>
                    </span>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      step="1"
                      value={autoTagCfg?.maxTags ?? 5}
                      onChange={(e) => updateAutoTagConfig({ maxTags: parseInt(e.target.value, 10) })}
                      style={{ padding: 0, accentColor: 'var(--sage)' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Max New Tags (5-Gate Filter)</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--bronze-light)' }}>
                        {autoTagCfg?.allowNewTags ? (autoTagCfg?.maxNewTags ?? 2) : 0}
                      </strong>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="4"
                      step="1"
                      value={autoTagCfg?.allowNewTags ? (autoTagCfg?.maxNewTags ?? 2) : 0}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        updateAutoTagConfig({ allowNewTags: v > 0, maxNewTags: v });
                      }}
                      style={{ padding: 0, accentColor: 'var(--bronze)' }}
                    />
                  </label>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-faint)', lineHeight: 1.4 }}>
                  Matches existing tags first. New tags only pass when they are real 1–2 word title/heading concepts (boilerplate, filler &amp; blocklisted words rejected). Manually adding a brand-new tag scans all notes retroactively.
                </div>
              </div>

              {/* Auto-Weave Relationship Engine Controls */}
              <div className="rk-panel-card" style={{ padding: 14 }}>
                <div className="rk-section-title">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Wand2 size={12} style={{ color: 'var(--bronze-light)' }} />
                    Auto-Weave Intelligence
                  </span>
                  <span className="rk-chip rk-chip-mono" style={{ fontSize: 10 }}>
                    {edges.filter((e) => e.auto).length} auto-woven
                  </span>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(autoWeaveCfg?.enabled)}
                    onChange={(e) => updateAutoWeaveConfig({ enabled: e.target.checked })}
                    style={{ width: 15, height: 15, accentColor: 'var(--bronze)' }}
                  />
                  Automatically weave typed relationships when importing PDFs, docs, or capturing Whispers
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Similarity Threshold</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--bronze-light)' }}>
                        {Math.round((autoWeaveCfg?.threshold ?? 0.13) * 100)}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min="0.05"
                      max="0.45"
                      step="0.01"
                      value={autoWeaveCfg?.threshold ?? 0.13}
                      onChange={(e) => updateAutoWeaveConfig({ threshold: parseFloat(e.target.value) })}
                      style={{ padding: 0, accentColor: 'var(--bronze)' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Max Auto-Links / Scroll</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--bronze-light)' }}>
                        {autoWeaveCfg?.maxPerNote ?? 4}
                      </strong>
                    </span>
                    <input
                      type="range"
                      min="1"
                      max="8"
                      step="1"
                      value={autoWeaveCfg?.maxPerNote ?? 4}
                      onChange={(e) => updateAutoWeaveConfig({ maxPerNote: parseInt(e.target.value, 10) })}
                      style={{ padding: 0, accentColor: 'var(--bronze)' }}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    id="btn-settings-weave"
                    className="rk-btn rk-btn-bronze"
                    onClick={() => autoWeaveVault()}
                  >
                    <Wand2 size={13} /> Weave Entire Vault Now
                  </button>
                  <button
                    type="button"
                    className="rk-btn"
                    disabled={edges.filter((e) => e.auto).length === 0}
                    style={{ color: '#df8078', borderColor: 'var(--border-crimson)' }}
                    onClick={() => {
                      const count = edges.filter((e) => e.auto).length;
                      if (count > 0 && window.confirm(`Remove all ${count} auto-woven links? Your manual links remain untouched.`)) {
                        pruneAutoEdges();
                      }
                    }}
                  >
                    <Trash2 size={13} /> Clear Auto-Links ({edges.filter((e) => e.auto).length})
                  </button>
                </div>
              </div>

              <div className="rk-divider" />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Reset back to the curated 20-scroll Red Keep starter archive.
                </div>
                <button
                  type="button"
                  className="rk-btn"
                  style={{ color: '#df8078', borderColor: 'var(--border-crimson)' }}
                  onClick={() => {
                    if (window.confirm('Replace current vault with the starter archive? Export first to keep your edits.')) {
                      resetToSeed();
                      setSettingsOpen(false);
                    }
                  }}
                >
                  <RotateCcw size={13} /> Reset Seed
                </button>
              </div>
            </>
          )}

          {tab === 'tags' && (
            <>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Create, rename, merge, or delete any <code>#tag</code> across <strong>every note</strong>—updating both metadata tags and inline <code>#tags</code> (code blocks untouched). Renaming a tag to one that already exists cleanly merges them.
              </div>

              <form
                style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const draft = newTagDraft.trim();
                  if (!draft) return;
                  await createGlobalTag(draft);
                  setNewTagDraft('');
                }}
              >
                <div style={{ position: 'relative', flex: 1 }}>
                  <Hash size={13.5} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--bronze)' }} />
                  <input
                    type="text"
                    placeholder="Create new tag & auto-apply to matching notes…"
                    value={newTagDraft}
                    onChange={(e) => setNewTagDraft(e.target.value)}
                    style={{ width: '100%', paddingLeft: 28, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
                  />
                </div>
                <button type="submit" className="rk-btn rk-btn-bronze" style={{ flexShrink: 0 }}>
                  <Plus size={13} /> Add &amp; Scan
                </button>
              </form>

              <form
                style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const nextList = blocklistDraft.split(',').map((s) => sanitizeTag(s)).filter(Boolean);
                  updateAutoTagConfig({ blocklist: nextList });
                  setBlocklistDraft(nextList.join(', '));
                  showToast(`Saved auto-tag blocklist (${nextList.length} term${nextList.length === 1 ? '' : 's'})`);
                }}
              >
                <input
                  type="text"
                  placeholder="Never auto-create these tags (comma-separated)…"
                  value={blocklistDraft}
                  onChange={(e) => setBlocklistDraft(e.target.value)}
                  style={{ flex: 1, fontSize: 11.5, fontFamily: 'var(--font-mono)' }}
                />
                <button type="submit" className="rk-btn" style={{ flexShrink: 0, fontSize: 11 }}>
                  Save Blocklist
                </button>
              </form>

              <div style={{ position: 'relative' }}>
                <Search size={13.5} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-faint)' }} />
                <input
                  type="text"
                  placeholder="Filter tags…"
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  style={{ width: '100%', paddingLeft: 30 }}
                />
              </div>

              {filteredTags.length === 0 ? (
                <div className="rk-empty" style={{ padding: 24, fontSize: 12.5 }}>
                  No tags match.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto', paddingRight: 2 }}>
                  {filteredTags.map((t) => {
                    const isEditing = editingTag === t.tag;
                    return (
                      <div
                        key={t.tag}
                        className="rk-link-card"
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                      >
                        {isEditing ? (
                          <form
                            style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitTagRename(t.tag);
                            }}
                          >
                            <Hash size={13} style={{ color: 'var(--bronze)' }} />
                            <input
                              type="text"
                              autoFocus
                              value={editingTagDraft}
                              onChange={(e) => setEditingTagDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingTag(null);
                                  setEditingTagDraft('');
                                }
                              }}
                              style={{ flex: 1, fontSize: 12.5, padding: '4px 8px', fontFamily: 'var(--font-mono)' }}
                            />
                            <button type="submit" className="rk-btn rk-btn-bronze" style={{ padding: '4px 8px', fontSize: 11 }}>
                              <Check size={12} /> Save
                            </button>
                            <button type="button" className="rk-btn-icon" style={{ width: 24, height: 24 }} onClick={() => setEditingTag(null)}>
                              <X size={13} />
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1, textAlign: 'left' }}
                              title="Filter Codex by this Sigil"
                              onClick={() => {
                                setTagFilter(t.tag);
                                setActiveView('codex');
                                setSettingsOpen(false);
                              }}
                            >
                              <Hash size={13} style={{ color: 'var(--bronze)' }} />
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--text-primary)' }}>
                                {t.tag}
                              </span>
                              <span className="rk-chip rk-chip-mono" style={{ fontSize: 10 }}>
                                {t.count} scroll{t.count === 1 ? '' : 's'}
                              </span>
                            </button>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                className="rk-btn"
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                title="Rename or merge this tag across all Scrolls"
                                onClick={() => {
                                  setEditingTag(t.tag);
                                  setEditingTagDraft(t.tag);
                                }}
                              >
                                <Pencil size={11} /> Rename
                              </button>
                              <button
                                type="button"
                                className="rk-btn-icon"
                                style={{ width: 26, height: 26, color: '#c46c64' }}
                                title={`Remove #${t.tag} from all Scrolls`}
                                onClick={() => {
                                  if (window.confirm(`Remove #${t.tag} from all ${t.count} scroll(s)?`)) {
                                    deleteTagGlobally(t.tag);
                                  }
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'trash' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Deleted Scrolls rest safely here with their relationship links intact so nothing is ever lost by accident.
                </div>
                {trash.length > 0 && (
                  <button
                    type="button"
                    className="rk-btn"
                    style={{ color: '#df8078', borderColor: 'var(--border-crimson)', flexShrink: 0 }}
                    onClick={() => {
                      if (window.confirm(`Permanently empty all ${trash.length} scroll(s) from Trash?`)) {
                        emptyTrash();
                      }
                    }}
                  >
                    <Trash2 size={13} /> Empty Trash
                  </button>
                )}
              </div>

              {trash.length === 0 ? (
                <div className="rk-empty" style={{ padding: 28, fontSize: 12.5 }}>
                  Trash is empty.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 340, overflowY: 'auto' }}>
                  {trash.map((item) => (
                    <div
                      key={item.id}
                      className="rk-link-card"
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.note?.title || 'Untitled Scroll'}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                          deleted {formatRelativeTime(item.deletedAt)} · {(item.edges || []).length} link{(item.edges || []).length === 1 ? '' : 's'} preserved
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="rk-btn rk-btn-bronze"
                          style={{ padding: '4px 9px', fontSize: 11.5 }}
                          onClick={() => restoreFromTrash(item.id)}
                        >
                          <Undo2 size={12} /> Restore
                        </button>
                        <button
                          type="button"
                          className="rk-btn-icon"
                          style={{ width: 28, height: 28, color: '#c46c64' }}
                          title="Delete permanently"
                          onClick={() => {
                            if (window.confirm(`Permanently delete «${item.note?.title}»? This cannot be undone.`)) {
                              deleteTrashForever(item.id);
                            }
                          }}
                        >
                          <Trash2 size={13.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'domains' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, flex: 1, minWidth: 240 }}>
                  Edit any <strong>Sector</strong>’s name, subtitle, description, or color—and organize each Sector into neat <strong>Areas</strong>. Periodic sort checks run automatically every 3 minutes.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, flexShrink: 0 }}>
                  <button
                    type="button"
                    id="btn-run-sort-audit"
                    className="rk-btn rk-btn-bronze"
                    style={{ fontSize: 11.5, padding: '5px 10px' }}
                    onClick={() => {
                      const flagged = runSortAudit({ manual: true });
                      if (flagged.length) setSettingsOpen(false);
                    }}
                  >
                    <Sparkles size={12} /> Check Sorting Now
                  </button>
                  <span style={{ fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                    {lastSortAuditAt ? `Last checked ${formatRelativeTime(lastSortAuditAt)}` : 'Auto-checks every 3 min'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {domains.map((d) => {
                  const areas = Array.isArray(d.areas) ? d.areas : [];
                  const isEditingDom = editingDomId === d.id;
                  return (
                    <div key={d.id} className="rk-panel-card" style={{ padding: 12, gap: 9 }}>
                      {isEditingDom ? (
                        <form onSubmit={(e) => commitEditDomain(e, d)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                            <input
                              type="text"
                              autoFocus
                              placeholder="Sector name…"
                              value={editingDomDraft.name}
                              onChange={(e) => setEditingDomDraft((p) => ({ ...p, name: e.target.value }))}
                              style={{ fontSize: 12.5, flex: 1 }}
                            />
                            <input
                              type="text"
                              placeholder="Subtitle / focus…"
                              value={editingDomDraft.subtitle}
                              onChange={(e) => setEditingDomDraft((p) => ({ ...p, subtitle: e.target.value }))}
                              style={{ fontSize: 12.5, flex: 1 }}
                            />
                            <button
                              type="button"
                              className="rk-btn"
                              style={{ fontSize: 10.5, padding: '5px 8px', flexShrink: 0 }}
                              title="Infer subtitle, description & keywords from Sector title"
                              disabled={sectorFillBusy}
                              onClick={async () => {
                                if (!editingDomDraft.name.trim()) return;
                                setSectorFillBusy(true);
                                try {
                                  const prof = await inferSectorDetails(editingDomDraft.name.trim());
                                  if (prof) {
                                    setEditingDomDraft((p) => ({
                                      ...p,
                                      subtitle: prof.subtitle || p.subtitle,
                                      description: prof.description || p.description,
                                      keywords: prof.keywords?.length ? prof.keywords.join(', ') : p.keywords,
                                    }));
                                  }
                                } finally {
                                  setSectorFillBusy(false);
                                }
                              }}
                            >
                              {sectorFillBusy ? <Loader2 size={11} className="spin" /> : <Wand2 size={11} />}
                              Auto-fill
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Description (used by auto-sort classifier)…"
                            value={editingDomDraft.description}
                            onChange={(e) => setEditingDomDraft((p) => ({ ...p, description: e.target.value }))}
                            style={{ fontSize: 12 }}
                          />
                          <input
                            type="text"
                            placeholder="Signal keywords (comma-separated, e.g. unclos, precedent, judicial review)…"
                            value={editingDomDraft.keywords}
                            onChange={(e) => setEditingDomDraft((p) => ({ ...p, keywords: e.target.value }))}
                            style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)' }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              {PRESET_COLORS.map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => setEditingDomDraft((p) => ({ ...p, color: c }))}
                                  style={{
                                    width: 18,
                                    height: 18,
                                    borderRadius: '50%',
                                    background: c,
                                    border: editingDomDraft.color === c ? '2px solid #fff' : '2px solid transparent',
                                    cursor: 'pointer',
                                  }}
                                />
                              ))}
                              <input
                                type="color"
                                value={editingDomDraft.color || '#c89b5a'}
                                onChange={(e) => setEditingDomDraft((p) => ({ ...p, color: e.target.value }))}
                                title="Custom color"
                                style={{ width: 24, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                              />
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="button" className="rk-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => setEditingDomId(null)}>
                                Cancel
                              </button>
                              <button type="submit" className="rk-btn rk-btn-bronze" style={{ padding: '4px 9px', fontSize: 11.5 }}>
                                <Check size={12} /> Save
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                            <span className="rk-domain-dot" style={{ background: d.color, width: 10, height: 10, flexShrink: 0 }} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-primary)' }}>{d.name}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {d.subtitle}
                                {d.description ? ` · ${d.description}` : ''}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="rk-btn"
                              style={{ padding: '3px 8px', fontSize: 11 }}
                              title={`Edit ${d.name}`}
                              onClick={() => startEditDomain(d)}
                            >
                              <Pencil size={11} /> Edit
                            </button>
                            {domains.length > 1 && (
                              <button type="button" className="rk-btn-icon" title={`Remove ${d.name}`} style={{ color: '#c46c64' }} onClick={() => deleteDomain(d.id)}>
                                <Trash2 size={13.5} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Areas inside this Sector */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingLeft: 19 }}>
                        {areas.length === 0 && (
                          <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>No areas yet</span>
                        )}
                        {areas.map((a) => {
                          const isEditing = editingArea?.domId === d.id && editingArea?.name === a;
                          if (isEditing) {
                            return (
                              <form
                                key={a}
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  await renameAreaInDomain(d.id, a, editingAreaDraft);
                                  setEditingArea(null);
                                  setEditingAreaDraft('');
                                }}
                                style={{ display: 'inline-flex', alignItems: 'center' }}
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingAreaDraft}
                                  onChange={(e) => setEditingAreaDraft(e.target.value)}
                                  onBlur={() => { setEditingArea(null); setEditingAreaDraft(''); }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') { setEditingArea(null); setEditingAreaDraft(''); }
                                  }}
                                  style={{ width: 110, fontSize: 11, padding: '2px 6px', borderColor: 'var(--bronze)' }}
                                />
                              </form>
                            );
                          }
                          return (
                            <span key={a} className="rk-chip" style={{ fontSize: 11, gap: 4 }}>
                              <span>{a}</span>
                              <button
                                type="button"
                                title="Rename area"
                                style={{ color: 'var(--text-faint)' }}
                                onClick={() => { setEditingArea({ domId: d.id, name: a }); setEditingAreaDraft(a); }}
                              >
                                <Pencil size={9.5} />
                              </button>
                              <button
                                type="button"
                                title="Remove area"
                                style={{ color: 'var(--text-faint)' }}
                                onClick={() => deleteAreaFromDomain(d.id, a)}
                              >
                                <X size={10} />
                              </button>
                            </span>
                          );
                        })}

                        <form
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const draft = (areaDrafts[d.id] || '').trim();
                            if (!draft) return;
                            const ok = await addAreaToDomain(d.id, draft);
                            if (ok) setAreaDrafts((prev) => ({ ...prev, [d.id]: '' }));
                          }}
                        >
                          <input
                            type="text"
                            placeholder="+ Add area"
                            value={areaDrafts[d.id] || ''}
                            onChange={(e) => setAreaDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))}
                            style={{ width: 100, fontSize: 11, padding: '2px 6px', borderStyle: 'dashed' }}
                          />
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleAddDomain} className="rk-panel-card" style={{ padding: 14 }}>
                <div className="rk-section-title">
                  <span>Create New Sector</span>
                  <button
                    type="button"
                    className="rk-chip"
                    style={{ fontSize: 10.5, color: 'var(--bronze-light)' }}
                    disabled={sectorFillBusy || !newDomName.trim()}
                    onClick={async () => {
                      if (!newDomName.trim()) return;
                      setSectorFillBusy(true);
                      try {
                        const prof = await inferSectorDetails(newDomName.trim());
                        if (prof) {
                          if (prof.subtitle) setNewDomSub(prof.subtitle);
                          if (prof.description) setNewDomDesc(prof.description);
                          if (prof.keywords?.length) setNewDomKeywords(prof.keywords.join(', '));
                        }
                      } finally {
                        setSectorFillBusy(false);
                      }
                    }}
                  >
                    {sectorFillBusy ? <Loader2 size={10} className="spin" /> : <Wand2 size={10} />} Auto-fill from Title
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input type="text" placeholder="Sector name…" value={newDomName} onChange={(e) => setNewDomName(e.target.value)} />
                  <input type="text" placeholder="Subtitle / focus…" value={newDomSub} onChange={(e) => setNewDomSub(e.target.value)} />
                </div>
                <input type="text" placeholder="Description (auto-filled from title or edit freely)…" value={newDomDesc} onChange={(e) => setNewDomDesc(e.target.value)} style={{ fontSize: 12 }} />
                <input type="text" placeholder="Signal keywords (comma-separated, helps auto-sort match accurately)…" value={newDomKeywords} onChange={(e) => setNewDomKeywords(e.target.value)} style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)' }} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewDomColor(c)}
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: c,
                          border: newDomColor === c ? '2px solid #fff' : '2px solid transparent',
                          cursor: 'pointer',
                        }}
                      />
                    ))}
                    <input
                      type="color"
                      value={newDomColor}
                      onChange={(e) => setNewDomColor(e.target.value)}
                      title="Custom color"
                      style={{ width: 24, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                    />
                  </div>
                  <button type="submit" className="rk-btn rk-btn-bronze">
                    <Plus size={13} /> Add Sector
                  </button>
                </div>
              </form>
            </>
          )}

          {tab === 'labels' && (
            <>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Customize every built-in designation across the app—<strong>Stages</strong>, <strong>Link Types</strong>, and <strong>Debate Roles</strong>. Changes apply immediately everywhere and never break existing notes or links.
              </div>

              {/* 1. Stages */}
              <div className="rk-panel-card" style={{ padding: 14, gap: 10 }}>
                <div className="rk-section-title">
                  <span>Note Stages</span>
                  {Object.keys(labelOverrides?.stages || {}).length > 0 && (
                    <button type="button" className="rk-chip" style={{ fontSize: 10 }} onClick={() => resetLabelOverrides('stages')}>
                      <RotateCcw size={10} /> Reset Stages
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {maturityStages.map((st) => (
                    <div key={st.id} style={{ display: 'grid', gridTemplateColumns: '28px 110px 95px 1fr', gap: 7, alignItems: 'center' }}>
                      <input
                        type="color"
                        value={st.color}
                        title={`${st.label} color`}
                        onChange={(e) => updateLabelOverride('stages', st.id, { color: e.target.value })}
                        style={{ width: 26, height: 26, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      />
                      <input
                        type="text"
                        aria-label={`Stage label for ${st.id}`}
                        value={st.label}
                        placeholder="Label"
                        onChange={(e) => updateLabelOverride('stages', st.id, { label: e.target.value })}
                        style={{ fontSize: 12 }}
                      />
                      <input
                        type="text"
                        aria-label={`Stage sublabel for ${st.id}`}
                        value={st.sublabel}
                        placeholder="Sublabel"
                        onChange={(e) => updateLabelOverride('stages', st.id, { sublabel: e.target.value })}
                        style={{ fontSize: 12 }}
                      />
                      <input
                        type="text"
                        aria-label={`Stage description for ${st.id}`}
                        value={st.description}
                        placeholder="Description"
                        onChange={(e) => updateLabelOverride('stages', st.id, { description: e.target.value })}
                        style={{ fontSize: 11.5 }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Link / Relationship Types */}
              <div className="rk-panel-card" style={{ padding: 14, gap: 10 }}>
                <div className="rk-section-title">
                  <span>Link Types</span>
                  {Object.keys(labelOverrides?.edges || {}).length > 0 && (
                    <button type="button" className="rk-chip" style={{ fontSize: 10 }} onClick={() => resetLabelOverrides('edges')}>
                      <RotateCcw size={10} /> Reset Links
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {edgeTypes.map((et) => (
                    <div key={et.id} style={{ display: 'grid', gridTemplateColumns: '28px 125px 1fr 1fr', gap: 7, alignItems: 'center' }}>
                      <input
                        type="color"
                        value={et.color}
                        title={`${et.label} color`}
                        onChange={(e) => updateLabelOverride('edges', et.id, { color: e.target.value })}
                        style={{ width: 26, height: 26, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      />
                      <input
                        type="text"
                        aria-label={`Link label for ${et.id}`}
                        value={et.label}
                        placeholder="Label"
                        onChange={(e) => updateLabelOverride('edges', et.id, { label: e.target.value })}
                        style={{ fontSize: 12 }}
                      />
                      <input
                        type="text"
                        aria-label={`Link verb for ${et.id}`}
                        value={et.verb}
                        placeholder="Forward verb"
                        onChange={(e) => updateLabelOverride('edges', et.id, { verb: e.target.value })}
                        style={{ fontSize: 11.5 }}
                      />
                      <input
                        type="text"
                        aria-label={`Link inverse verb for ${et.id}`}
                        value={et.inverseVerb}
                        placeholder="Inverse verb"
                        onChange={(e) => updateLabelOverride('edges', et.id, { inverseVerb: e.target.value })}
                        style={{ fontSize: 11.5 }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Debate / Angle Roles */}
              <div className="rk-panel-card" style={{ padding: 14, gap: 10 }}>
                <div className="rk-section-title">
                  <span>Debate &amp; Angle Roles (6 Angles)</span>
                  {Object.keys(labelOverrides?.seats || {}).length > 0 && (
                    <button type="button" className="rk-chip" style={{ fontSize: 10 }} onClick={() => resetLabelOverrides('seats')}>
                      <RotateCcw size={10} /> Reset Roles
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {councilSeats.map((s) => (
                    <div key={s.id} style={{ display: 'grid', gridTemplateColumns: '28px 135px 140px 1fr', gap: 7, alignItems: 'center' }}>
                      <input
                        type="color"
                        value={s.color}
                        title={`${s.title} color`}
                        onChange={(e) => updateLabelOverride('seats', s.id, { color: e.target.value })}
                        style={{ width: 26, height: 26, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      />
                      <input
                        type="text"
                        aria-label={`Role title for ${s.id}`}
                        value={s.title}
                        placeholder="Title"
                        onChange={(e) => updateLabelOverride('seats', s.id, { title: e.target.value })}
                        style={{ fontSize: 12 }}
                      />
                      <input
                        type="text"
                        aria-label={`Role lens for ${s.id}`}
                        value={s.lens}
                        placeholder="Lens"
                        onChange={(e) => updateLabelOverride('seats', s.id, { lens: e.target.value })}
                        style={{ fontSize: 11.5 }}
                      />
                      <input
                        type="text"
                        aria-label={`Role summary for ${s.id}`}
                        value={s.summary}
                        placeholder="Summary"
                        onChange={(e) => updateLabelOverride('seats', s.id, { summary: e.target.value })}
                        style={{ fontSize: 11.5 }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'ai' && (
            <form onSubmit={handleSaveAI} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                <KeyRound size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5, color: 'var(--bronze)' }} />
                Works 100% offline with zero key. For smarter sorting, tag ideas &amp; Sector descriptions <strong>without installing anything on your Mac</strong>, pick a free API preset below (key stored <strong>only in your browser</strong>) — or use unlimited <strong>Local Ollama</strong>.
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 10.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>
                  Quick Presets
                </span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {AI_PRESETS.map((p) => {
                    const active =
                      aiCfg.provider === p.provider &&
                      (!p.endpoint || aiCfg.endpoint === p.endpoint) &&
                      aiCfg.model === p.model;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`rk-chip ${active ? 'active' : ''}`}
                        title={p.note}
                        style={{
                          fontSize: 11,
                          padding: '4px 9px',
                          cursor: 'pointer',
                          borderColor: active ? 'var(--bronze)' : 'var(--border-hairline)',
                          background: active ? 'rgba(200,155,90,0.18)' : 'rgba(255,255,255,0.03)',
                          color: active ? 'var(--bronze-light)' : 'var(--text-secondary)',
                        }}
                        onClick={() => {
                          setAiCfg((prev) => ({
                            ...prev,
                            provider: p.provider,
                            endpoint: p.endpoint,
                            model: p.model,
                            autoSortEnabled: prev.autoSortEnabled !== false,
                          }));
                          setAiTestResult(null);
                        }}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const matched = AI_PRESETS.find((p) => p.provider === aiCfg.provider && (!p.endpoint || aiCfg.endpoint === p.endpoint));
                  return matched ? (
                    <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{matched.note}</div>
                  ) : null;
                })()}
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={aiCfg.autoSortEnabled !== false}
                  onChange={(e) => setAiCfg({ ...aiCfg, autoSortEnabled: e.target.checked })}
                  style={{ width: 15, height: 15, accentColor: 'var(--bronze)' }}
                />
                Use this AI automatically to sharpen <strong>file sorting, new tags &amp; Sector descriptions</strong> (falls back silently if offline)
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
                Provider
                <select value={aiCfg.provider} onChange={(e) => setAiCfg({ ...aiCfg, provider: e.target.value })}>
                  <option value="openai_compat">OpenAI-Compatible (Groq / OpenRouter / Ollama Cloud)</option>
                  <option value="gemini">Google Gemini REST API</option>
                  <option value="ollama">Local Ollama (Unlimited $0 on Mac)</option>
                </select>
              </label>
              {aiCfg.provider !== 'gemini' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
                  Endpoint URL
                  <input
                    type="text"
                    value={aiCfg.endpoint || ''}
                    onChange={(e) => setAiCfg({ ...aiCfg, endpoint: e.target.value })}
                    placeholder={aiCfg.provider === 'ollama' ? 'http://localhost:11434/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions'}
                  />
                </label>
              )}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
                Model
                <input
                  type="text"
                  value={aiCfg.model || ''}
                  onChange={(e) => setAiCfg({ ...aiCfg, model: e.target.value })}
                  placeholder={aiCfg.provider === 'gemini' ? 'gemini-3.5-flash-lite' : aiCfg.provider === 'ollama' ? 'qwen2.5:3b' : 'openai/gpt-oss-20b'}
                />
              </label>
              {aiCfg.provider !== 'ollama' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
                  API Key (stored locally in browser only)
                  <input
                    type="password"
                    value={aiCfg.apiKey || ''}
                    onChange={(e) => setAiCfg({ ...aiCfg, apiKey: e.target.value })}
                    placeholder={AI_PRESETS.find((p) => p.endpoint === aiCfg.endpoint && p.provider === aiCfg.provider)?.keyHint || 'gsk_… / AIza… / sk-or-…'}
                  />
                </label>
              )}

              {/* Automatic Free-Tier Fallback Rotation Pool */}
              <div
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  background: 'rgba(255,255,255,0.02)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                  marginTop: 2,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 500, color: 'var(--bronze-light)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={aiCfg.rotationEnabled !== false}
                      onChange={(e) => setAiCfg({ ...aiCfg, rotationEnabled: e.target.checked })}
                      style={{ width: 15, height: 15, accentColor: 'var(--bronze)' }}
                    />
                    Auto-Rotate Backup Keys &amp; Models
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="rk-btn"
                      style={{ fontSize: 10.5, padding: '3px 8px' }}
                      onClick={() => {
                        clearAllCooldowns();
                        setCooldownTick((t) => t + 1);
                        setPoolTestResults([]);
                        showToast('Cleared all provider cooldowns');
                      }}
                    >
                      Reset Cooldowns
                    </button>
                    <button
                      type="button"
                      className="rk-btn"
                      style={{ fontSize: 10.5, padding: '3px 8px' }}
                      disabled={poolTestBusy}
                      onClick={async () => {
                        setPoolTestBusy(true);
                        setPoolTestResults([]);
                        try {
                          const results = await testAllProviders(aiCfg);
                          setPoolTestResults(results);
                          setCooldownTick((t) => t + 1);
                        } finally {
                          setPoolTestBusy(false);
                        }
                      }}
                    >
                      {poolTestBusy ? <Loader2 size={11} className="spin" /> : <Sparkles size={11} />}
                      Test Pool
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-faint)', lineHeight: 1.45 }}>
                  If a free key hits HTTP <strong>429</strong> (rate limit), <strong>402/404</strong>, or times out, The Red Keep cools it down automatically and jumps straight to the next ready provider — ending safely on offline Local Engine v2.
                </div>

                {aiCfg.rotationEnabled !== false && (() => {
                  const pool = aiCfg.pool || defaultRotationPool();
                  const statusList = cooldownTick >= 0 ? getRotationStatus(aiCfg) : [];
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      {ROTATION_SLOTS.map((slot) => {
                        const entry = pool[slot.id] || { enabled: false, apiKey: '', model: slot.defaultModel, endpoint: slot.endpoint };
                        const slotStatuses = statusList.filter((s) => s.slotId === slot.id);
                        const hasKey = slotStatuses.length > 0;
                        const allCooling = slotStatuses.length > 0 && slotStatuses.every((s) => s.coolingDown);
                        const testHits = poolTestResults.filter((r) => r.slotId === slot.id);

                        const updateSlot = (patch) => {
                          setAiCfg((prev) => ({
                            ...prev,
                            pool: {
                              ...(prev.pool || defaultRotationPool()),
                              [slot.id]: {
                                ...(prev.pool?.[slot.id] || entry),
                                ...patch,
                              },
                            },
                          }));
                        };

                        return (
                          <div
                            key={slot.id}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'minmax(125px, 1.05fr) minmax(130px, 1fr) minmax(130px, 1.15fr)',
                              gap: 6,
                              alignItems: 'center',
                              padding: '6px 8px',
                              borderRadius: 'var(--radius-sm)',
                              border: '1px solid var(--border-hairline)',
                              background: 'rgba(10,8,7,0.35)',
                            }}
                          >
                            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-primary)', cursor: 'pointer', minWidth: 0 }}>
                              <input
                                type="checkbox"
                                checked={entry.enabled !== false}
                                onChange={(e) => updateSlot({ enabled: e.target.checked })}
                                style={{ width: 13.5, height: 13.5, accentColor: 'var(--bronze)', flexShrink: 0 }}
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{slot.label}</span>
                              <span
                                style={{
                                  fontSize: 9,
                                  fontFamily: 'var(--font-mono)',
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  color: !hasKey ? 'var(--text-faint)' : allCooling ? '#e69b94' : 'var(--sage)',
                                  border: `1px solid ${!hasKey ? 'var(--border-hairline)' : allCooling ? 'rgba(223,128,120,0.4)' : 'rgba(110,154,130,0.4)'}`,
                                  flexShrink: 0,
                                }}
                              >
                                {!hasKey ? 'OFF' : allCooling ? `WAIT ${slotStatuses[0]?.remainingText}` : 'ON'}
                              </span>
                            </label>

                            <input
                              type="text"
                              value={entry.model || slot.defaultModel}
                              onChange={(e) => updateSlot({ model: e.target.value })}
                              placeholder={slot.defaultModel}
                              aria-label={`${slot.label} model`}
                              style={{ fontSize: 11, padding: '4px 6px' }}
                            />

                            {slot.provider === 'ollama' ? (
                              <input
                                type="text"
                                value={entry.endpoint || slot.endpoint}
                                onChange={(e) => updateSlot({ endpoint: e.target.value })}
                                placeholder="http://localhost:11434/…"
                                aria-label="Local Ollama endpoint"
                                style={{ fontSize: 11, padding: '4px 6px' }}
                              />
                            ) : (
                              <input
                                type="password"
                                value={entry.apiKey || ''}
                                onChange={(e) => updateSlot({ apiKey: e.target.value })}
                                placeholder={`Backup key (${slot.keyHint})`}
                                aria-label={`${slot.label} backup API key`}
                                style={{ fontSize: 11, padding: '4px 6px' }}
                              />
                            )}

                            {testHits.length > 0 && (
                              <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 10, fontFamily: 'var(--font-mono)' }}>
                                {testHits.map((r) => (
                                  <span key={r.id} style={{ color: r.ok ? 'var(--sage)' : '#df8078' }}>
                                    {r.model}: {r.ok ? `${r.latencyMs}ms` : r.error}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="rk-btn"
                    disabled={aiTestBusy}
                    onClick={async () => {
                      setAiTestBusy(true);
                      setAiTestResult(null);
                      try {
                        const res = await testAIConnection(aiCfg);
                        setAiTestResult(res);
                      } finally {
                        setAiTestBusy(false);
                      }
                    }}
                  >
                    {aiTestBusy ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                    Test Speed
                  </button>
                  {aiTestResult && (
                    <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: aiTestResult.ok ? 'var(--sage)' : '#df8078' }}>
                      {aiTestResult.ok ? `Connected · ${aiTestResult.latencyMs} ms` : aiTestResult.error}
                    </span>
                  )}
                </div>
                <button type="submit" className="rk-btn rk-btn-primary">Save AI Bridge</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
