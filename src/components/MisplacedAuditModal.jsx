import React from 'react';
import { ArrowRight, ExternalLink, FolderSync, Layers, X } from 'lucide-react';
import { useVault } from '../state/VaultContext';

/**
 * Interactive popup triggered by the periodic Sort Audit (or manual Run Sort Audit)
 * when a note appears to belong in a different Sector based on Sector metadata
 * and existing allocations across the vault.
 */
export function MisplacedAuditModal() {
  const {
    misplacedAlerts,
    pendingSectorPrompts,
    settingsOpen,
    domains,
    maturityMap,
    acceptMisplacedMove,
    dismissMisplacedAlert,
    dismissAllMisplacedAlerts,
    openNote,
  } = useVault();

  // Wait quietly if Settings or the Upload Sector Prompt is already open
  if (settingsOpen || (pendingSectorPrompts?.length || 0) > 0) return null;
  const current = misplacedAlerts?.[0] || null;
  if (!current) return null;

  const currDom = domains.find((d) => d.id === current.currentDomainId);
  const nextDom = domains.find((d) => d.id === current.suggestedDomainId);
  const stageMeta = maturityMap[current.maturity] || maturityMap.scroll;

  return (
    <div className="rk-modal-backdrop" style={{ zIndex: 88 }}>
      <div
        className="rk-modal"
        id="misplaced-audit-modal"
        style={{ maxWidth: 500, padding: 0, overflow: 'hidden' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '13px 18px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderSync size={16} style={{ color: 'var(--bronze-light)' }} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Possible Misplaced Note</span>
            {misplacedAlerts.length > 1 && (
              <span className="rk-chip rk-chip-mono" style={{ fontSize: 10 }}>
                1 / {misplacedAlerts.length}
              </span>
            )}
          </div>
          <button
            type="button"
            className="rk-btn-icon"
            style={{ width: 26, height: 26 }}
            title="Dismiss this suggestion"
            onClick={() => dismissMisplacedAlert(current)}
          >
            <X size={14} />
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 13 }}>
          {/* Title & Basic Details */}
          <div
            style={{
              padding: '12px 13px',
              borderRadius: 8,
              background: 'rgba(12, 14, 20, 0.72)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text-primary)' }}>
              {current.title}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)' }}>
              {stageMeta && (
                <span className="rk-chip" style={{ fontSize: 10, color: stageMeta.color }}>
                  <Layers size={10} /> {stageMeta.label}
                </span>
              )}
              <span style={{ fontFamily: 'var(--font-mono)' }}>{current.wordCount} words</span>
              {current.source && (
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                  · {current.source}
                </span>
              )}
            </div>
            {current.excerpt && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.48, marginTop: 2 }}>
                {current.excerpt}{current.excerpt.length >= 180 ? '…' : ''}
              </div>
            )}
            {current.tags?.length > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                {current.tags.map((t) => (
                  <span key={t} className="rk-chip rk-chip-mono" style={{ fontSize: 10 }}>
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Current -> Suggested Sector comparison */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.025)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-faint)' }}>
                Current Sector
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <span className="rk-domain-dot" style={{ background: currDom?.color || '#8f8478', flexShrink: 0 }} />
                <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {current.currentDomainName}
                </span>
              </div>
              <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--text-faint)', marginTop: 2 }}>
                {Math.round(current.currentScore * 100)}% fit
              </div>
            </div>

            <ArrowRight size={16} style={{ color: 'var(--bronze-light)' }} />

            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--bronze-light)' }}>
                Suggested Sector
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <span className="rk-domain-dot" style={{ background: nextDom?.color || 'var(--bronze)', flexShrink: 0 }} />
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {current.suggestedDomainName}
                </span>
              </div>
              <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--sage)', marginTop: 2 }}>
                {Math.round(current.suggestedScore * 100)}% fit{current.suggestedArea ? ` · ${current.suggestedArea}` : ''}
              </div>
            </div>
          </div>

          {current.reasons?.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)' }}>
              <span style={{ color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: 9.5 }}>Why:</span>
              {current.reasons.map((r, i) => (
                <span key={i} className="rk-chip" style={{ fontSize: 10, padding: '1px 6px' }}>
                  {r}
                </span>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="rk-btn"
                style={{ fontSize: 11.5 }}
                onClick={() => {
                  openNote(current.noteId);
                  dismissMisplacedAlert(current);
                }}
              >
                <ExternalLink size={12} /> Open Note
              </button>
              {misplacedAlerts.length > 1 && (
                <button
                  type="button"
                  className="rk-btn"
                  style={{ fontSize: 11.5, color: 'var(--text-faint)' }}
                  onClick={() => dismissAllMisplacedAlerts()}
                >
                  Skip All
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              <button
                type="button"
                className="rk-btn"
                style={{ fontSize: 12 }}
                onClick={() => dismissMisplacedAlert(current)}
              >
                Keep Here
              </button>
              <button
                type="button"
                id="btn-accept-misplaced-move"
                className="rk-btn rk-btn-primary"
                style={{ fontSize: 12 }}
                onClick={() => acceptMisplacedMove(current)}
              >
                Move to {current.suggestedDomainName}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
