import React, { useState } from 'react';
import { FolderPlus, Layers, Sparkles, X } from 'lucide-react';
import { MATURITY_MAP } from '../db/schema';
import { useVault } from '../state/VaultContext';

const SECTOR_COLORS = ['#7b97ab', '#c89b5a', '#6e9a82', '#c95c48', '#a38976', '#8fa399', '#9a84b8', '#c46c64'];

/**
 * Interactive popup triggered when an uploaded file doesn't confidently match
 * any existing Sector — lets the user create a brand-new Sector (and optional Area)
 * or assign manually to an existing Sector.
 */
export function SectorPromptModal() {
  const {
    pendingSectorPrompts,
    domains,
    resolveSectorPrompt,
    dismissSectorPrompt,
  } = useVault();

  const current = pendingSectorPrompts?.[0] || null;
  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newColor, setNewColor] = useState(SECTOR_COLORS[0]);
  const [existingId, setExistingId] = useState('');
  const [mode, setMode] = useState('new'); // 'new' | 'existing'

  React.useEffect(() => {
    if (!current) return;
    setNewName(current.suggestedSectorName || 'New Sector');
    setNewArea('');
    setExistingId(current.bestDomainId || domains[0]?.id || '');
    setMode('new');
    setNewColor(SECTOR_COLORS[domains.length % SECTOR_COLORS.length]);
  }, [current, domains]);

  if (!current) return null;

  const mat = MATURITY_MAP[current.stage] || MATURITY_MAP.scroll;
  const bestMatch = current.ranked?.[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'new') {
      const clean = newName.trim();
      if (!clean) return;
      await resolveSectorPrompt(current.noteId, {
        createNew: true,
        newSectorName: clean,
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
        style={{ maxWidth: 480, padding: 0, overflow: 'hidden' }}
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

        <form onSubmit={handleSubmit} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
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
                  Closest existing: <strong>{bestMatch.domainName}</strong> ({Math.round(bestMatch.score * 100)}%)
                </span>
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
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: 'var(--text-secondary)' }}>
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

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: 'var(--text-secondary)' }}>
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
