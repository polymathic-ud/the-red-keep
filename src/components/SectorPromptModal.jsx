import React, { useState } from 'react';
import { FolderPlus, Layers, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { useVault } from '../state/VaultContext';

const SECTOR_COLORS = ['#7b97ab', '#c89b5a', '#6e9a82', '#c95c48', '#a38976', '#8fa399', '#9a84b8', '#c46c64'];

/**
 * Interactive popup triggered when an uploaded file doesn't confidently match
 * any existing Sector — auto-infers Subtitle, Description, and Signal Keywords
 * from the Sector title (all editable before creating!).
 */
export function SectorPromptModal() {
  const {
    pendingSectorPrompts,
    domains,
    maturityMap: MATURITY_MAP,
    resolveSectorPrompt,
    dismissSectorPrompt,
    inferSectorDetails,
  } = useVault();

  const current = pendingSectorPrompts?.[0] || null;
  const [newName, setNewName] = useState('');
  const [newSub, setNewSub] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newColor, setNewColor] = useState(SECTOR_COLORS[0]);
  const [existingId, setExistingId] = useState('');
  const [mode, setMode] = useState('new'); // 'new' | 'existing'
  const [autofillBusy, setAutofillBusy] = useState(false);

  React.useEffect(() => {
    if (!current) return;
    const prof = current.suggestedSectorProfile || {};
    setNewName(current.suggestedSectorName || 'New Sector');
    setNewSub(prof.subtitle || '');
    setNewDesc(prof.description || '');
    setNewKeywords(Array.isArray(prof.keywords) ? prof.keywords.join(', ') : '');
    setNewArea('');
    setExistingId(current.bestDomainId || domains[0]?.id || '');
    setMode('new');
    setNewColor(SECTOR_COLORS[domains.length % SECTOR_COLORS.length]);
  }, [current, domains]);

  if (!current) return null;

  const mat = MATURITY_MAP[current.stage] || MATURITY_MAP.scroll;
  const bestMatch = current.ranked?.[0];

  const handleAutoFill = async () => {
    if (!newName.trim() || autofillBusy) return;
    setAutofillBusy(true);
    try {
      const prof = await inferSectorDetails(newName.trim(), current.sampleDoc || { title: current.title });
      if (prof) {
        if (prof.subtitle) setNewSub(prof.subtitle);
        if (prof.description) setNewDesc(prof.description);
        if (prof.keywords?.length) setNewKeywords(prof.keywords.join(', '));
      }
    } finally {
      setAutofillBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'new') {
      const clean = newName.trim();
      if (!clean) return;
      const keywords = newKeywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      await resolveSectorPrompt(current.noteId, {
        createNew: true,
        newSectorName: clean,
        newSectorSubtitle: newSub.trim(),
        newSectorDescription: newDesc.trim(),
        newSectorKeywords: keywords,
        newSectorColor: newColor,
        area: newArea.trim(),
      });
    } else {
      await resolveSectorPrompt(current.noteId, {
        createNew: false,
        domainId: existingId || domains[0]?.id,
        area: newArea.trim(),
      });
    }
  };

  return (
    <div className="rk-modal-backdrop" style={{ zIndex: 90 }}>
      <div
        className="rk-modal"
        id="sector-prompt-modal"
        style={{ maxWidth: 510, padding: 0, overflow: 'hidden' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderPlus size={17} style={{ color: 'var(--bronze-light)' }} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>No Matching Sector Found</span>
            {pendingSectorPrompts.length > 1 && (
              <span className="rk-chip rk-chip-mono" style={{ fontSize: 10 }}>
                1 / {pendingSectorPrompts.length}
              </span>
            )}
          </div>
          <button
            type="button"
            className="rk-btn-icon"
            style={{ width: 26, height: 26 }}
            onClick={() => dismissSectorPrompt(current.noteId)}
            title="Keep current sector"
          >
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(12, 14, 20, 0.72)', border: '1px solid var(--border-hairline)' }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
              {current.title}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)' }}>
              <span className="rk-chip" style={{ fontSize: 10, color: mat?.color }}>
                <Layers size={10} /> Auto-stage: {mat?.label}
              </span>
              {bestMatch && (
                <span>
                  Closest: <strong>{bestMatch.domainName}</strong> ({Math.round(bestMatch.score * 100)}%)
                </span>
              )}
              {current.reason && (
                <span style={{ color: 'var(--bronze-light)' }}>· {current.reason}</span>
              )}
            </div>
          </div>

          <div className="rk-seg" style={{ alignSelf: 'flex-start' }}>
            <button type="button" className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>
              Create New Sector
            </button>
            <button type="button" className={mode === 'existing' ? 'active' : ''} onClick={() => setMode('existing')}>
              Assign to Existing
            </button>
          </div>

          {mode === 'new' ? (
            <>
              <div style={{ display: 'flex', gap: 7, alignItems: 'flex-end' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-secondary)', flex: 1 }}>
                  New Sector Name
                  <input
                    type="text"
                    id="input-new-sector-name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Maritime Law"
                    autoFocus
                  />
                </label>
                <button
                  type="button"
                  className="rk-btn rk-btn-bronze"
                  style={{ fontSize: 11, padding: '7px 9px', flexShrink: 0 }}
                  title="Infer subtitle, description & keywords from Sector title"
                  disabled={autofillBusy}
                  onClick={handleAutoFill}
                >
                  {autofillBusy ? <Loader2 size={12} className="spin" /> : <Wand2 size={12} />}
                  Auto-fill
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Focus / Subtitle (editable)
                  <input
                    type="text"
                    value={newSub}
                    onChange={(e) => setNewSub(e.target.value)}
                    placeholder="Auto-inferred focus…"
                    style={{ fontSize: 12 }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Description (editable — powers future auto-sorting)
                  <textarea
                    rows={2}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="What notes belong in this Sector?"
                    style={{ fontSize: 11.5, resize: 'vertical' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Signal Keywords (comma-separated)
                  <input
                    type="text"
                    value={newKeywords}
                    onChange={(e) => setNewKeywords(e.target.value)}
                    placeholder="e.g., unclos, delimitation, icj, maritime…"
                    style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)' }}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Color:</span>
                {SECTOR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: c,
                      border: newColor === c ? '2px solid #fff' : '1px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </>
          ) : (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: 'var(--text-secondary)' }}>
              Choose Existing Sector
              <select value={existingId} onChange={(e) => setExistingId(e.target.value)} style={{ fontSize: 12.5, padding: '7px 9px' }}>
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
          )}

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            Optional Sub-Area
            <input
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="e.g., UNCLOS, Precedent, Policy…"
            />
          </label>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="rk-btn" onClick={() => dismissSectorPrompt(current.noteId)}>
              Keep Current
            </button>
            <button type="submit" id="btn-confirm-sector-prompt" className="rk-btn rk-btn-primary">
              <Sparkles size={13} />
              {mode === 'new' ? 'Create Sector & Move' : 'Assign Here'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
