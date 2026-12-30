import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { formatFileSize } from '../engine/documentImporter';

/**
 * Clean inline viewer modal for local IndexedDB binary attachments:
 *  - PDFs via native browser PDF iframe viewer
 *  - Images via responsive zoomable frame
 *  - Audio via HTML5 audio controls
 * Always revokes ObjectURL on close/unmount to prevent memory leaks.
 */
export function AttachmentViewerModal({ attachment, onClose }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!attachment?.data) return;
    const objUrl = URL.createObjectURL(attachment.data);
    setUrl(objUrl);
    return () => {
      URL.revokeObjectURL(objUrl);
      setUrl(null);
    };
  }, [attachment]);

  if (!attachment) return null;

  const triggerDownload = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = attachment.name || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="rk-modal-backdrop" style={{ paddingTop: '4vh' }} onMouseDown={onClose}>
      <div
        className="rk-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${attachment.name}`}
        style={{
          width: attachment.kind === 'pdf' ? 'min(980px, calc(100vw - 36px))' : 'min(760px, calc(100vw - 36px))',
          height: attachment.kind === 'pdf' ? '88vh' : 'auto',
          maxHeight: '90vh',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="rk-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <FileText size={16} style={{ color: 'var(--bronze-light)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, letterSpacing: '0.06em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {attachment.name}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {String(attachment.kind || 'file').toUpperCase()} · {formatFileSize(attachment.size)} · Stored locally offline
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {url && attachment.kind === 'pdf' && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="rk-btn"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
              >
                <ExternalLink size={12.5} /> Open Tab
              </a>
            )}
            <button type="button" className="rk-btn rk-btn-bronze" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={triggerDownload}>
              <Download size={12.5} /> Download
            </button>
            <button type="button" className="rk-btn-icon" onClick={onClose} title="Close preview">
              <X size={15} />
            </button>
          </div>
        </div>

        <div
          className="rk-modal-body"
          style={{
            flex: 1,
            padding: attachment.kind === 'pdf' ? 0 : 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0d0a09',
            overflow: 'auto',
          }}
        >
          {!url ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 24 }}>Loading attachment…</div>
          ) : attachment.kind === 'pdf' ? (
            <iframe
              src={url}
              title={attachment.name}
              style={{ width: '100%', height: '100%', border: 'none', background: '#1a1715' }}
            />
          ) : attachment.kind === 'image' ? (
            <img
              src={url}
              alt={attachment.name}
              style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: 6, boxShadow: 'var(--shadow-lg)' }}
            />
          ) : attachment.kind === 'audio' ? (
            <div style={{ width: '100%', maxWidth: 480, padding: '24px 12px', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{attachment.name}</div>
              <audio controls src={url} style={{ width: '100%' }} />
            </div>
          ) : (
            <div className="rk-empty">
              <FileText size={32} style={{ color: 'var(--bronze)' }} />
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                Inline preview isn&apos;t available for <code>.{String(attachment.name || 'file').split('.').pop()}</code> files.
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Its extracted text (if supported) is already inside the Scroll. Click <strong>Download</strong> to open the original file.
              </div>
              <button type="button" className="rk-btn rk-btn-primary" onClick={triggerDownload}>
                <Download size={13.5} /> Download {attachment.name}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
