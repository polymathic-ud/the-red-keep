import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { sanitizeTag } from '../engine/wikilinkParser';
import { useVault } from '../state/VaultContext';
import { WaxSealIcon } from './Icons';

export function QuickCapture() {
  const { captureOpen, setCaptureOpen, domains, domainFilter, areaFilter, createNote, autoWeaveCfg, autoWeaveNote, showToast } = useVault();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [domainId, setDomainId] = useState('');
  const [area, setArea] = useState('');
  const [tags, setTags] = useState('');
  const titleRef = useRef(null);

  useEffect(() => {
    if (captureOpen) {
      setTitle('');
      setBody('');
      setTags('');
      setDomainId(domainFilter || domains[0]?.id || '');
      setArea(areaFilter || '');
      setTimeout(() => titleRef.current?.focus(), 25);
    }
  }, [captureOpen, domains, domainFilter, areaFilter]);

  if (!captureOpen) return null;

  const activeDom = domains.find((d) => d.id === domainId);
  const domAreas = Array.isArray(activeDom?.areas) ? activeDom.areas : [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalTitle = title.trim() || `Idea ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const tagList = Array.from(
      new Set(tags.split(/[,\s]+/).map((t) => sanitizeTag(t)).filter(Boolean))
    );

    const created = await createNote(
      {
        title: finalTitle,
        domainId: domainId || domains[0]?.id,
        area: area.trim(),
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
      showToast(`Saved note «${finalTitle}»`);
    }
    setCaptureOpen(false);
  };

  return (
    <div className="rk-modal-backdrop" onMouseDown={() => setCaptureOpen(false)}>
      <form
        className="rk-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Quick capture note"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="rk-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <WaxSealIcon size={18} />
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 13.5, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              Quick Capture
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
            placeholder="Note title or core claim…"
            style={{ fontSize: 15, fontFamily: 'var(--font-display)', padding: '10px 12px' }}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder="Capture the raw intuition, quote, or tension before it fades… you can add [[links]] right here."
            style={{ fontSize: 13.5, lineHeight: 1.55 }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <select
              aria-label="Sector"
              value={domainId}
              onChange={(e) => { setDomainId(e.target.value); setArea(''); }}
            >
              {domains.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              aria-label="Area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            >
              <option value="">Area: General</option>
              {domAreas.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags (comma separated — add existing or brand new tags)"
          />
        </div>

        <div className="rk-modal-footer">
          <button type="button" className="rk-btn" onClick={() => setCaptureOpen(false)}>Cancel</button>
          <button type="submit" className="rk-btn rk-btn-primary">
            <WaxSealIcon size={14} /> Save Note
          </button>
        </div>
      </form>
    </div>
  );
}
