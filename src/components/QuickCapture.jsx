import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useVault } from '../state/VaultContext';
import { WaxSealIcon } from './Icons';

export function QuickCapture() {
  const { captureOpen, setCaptureOpen, domains, createNote, autoWeaveCfg, autoWeaveNote, showToast } = useVault();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [domainId, setDomainId] = useState('');
  const [tags, setTags] = useState('');
  const titleRef = useRef(null);

  useEffect(() => {
    if (captureOpen) {
      setTitle('');
      setBody('');
      setTags('');
      setDomainId(domains[0]?.id || '');
      setTimeout(() => titleRef.current?.focus(), 25);
    }
  }, [captureOpen, domains]);

  if (!captureOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalTitle = title.trim() || `Whisper ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const tagList = tags
      .split(/[,\s]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean);

    const created = await createNote(
      {
        title: finalTitle,
        domainId: domainId || domains[0]?.id,
        maturity: 'whisper',
        tags: tagList,
        content: `# ${finalTitle}\n\n${body.trim()}\n`,
      },
      false
    );
    let woven = 0;
    if (created && autoWeaveCfg?.enabled) {
      woven = await autoWeaveNote(created.id, { ...autoWeaveCfg, silent: true });
    }
    if (!woven) {
      showToast(`Sealed Whisper «${finalTitle}»`);
    }
    setCaptureOpen(false);
  };

  return (
    <div className="rk-modal-backdrop" onMouseDown={() => setCaptureOpen(false)}>
      <form
        className="rk-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Seal a Whisper quick capture"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="rk-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <WaxSealIcon size={18} />
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 13.5, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              Seal a Whisper
            </span>
          </div>
          <button type="button" className="rk-btn-icon" onClick={() => setCaptureOpen(false)}>
            <X size={15} />
          </button>
        </div>

        <div className="rk-modal-body">
          <input
            ref={titleRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Spark title or core claim…"
            style={{ fontSize: 15, fontFamily: 'var(--font-display)', padding: '10px 12px' }}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder="Capture the raw intuition, quote, or tension before it fades… you can weave [[links]] right here."
            style={{ fontSize: 13.5, lineHeight: 1.55 }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <select value={domainId} onChange={(e) => setDomainId(e.target.value)}>
              {domains.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="tags (comma separated)"
            />
          </div>
        </div>

        <div className="rk-modal-footer">
          <button type="button" className="rk-btn" onClick={() => setCaptureOpen(false)}>Cancel</button>
          <button type="submit" className="rk-btn rk-btn-primary">
            <WaxSealIcon size={14} /> Save Whisper
          </button>
        </div>
      </form>
    </div>
  );
}
