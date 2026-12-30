import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatRelativeTime } from '../db/schema';
import { loadAIConfig } from '../engine/councilEngine';
import { buildRotationCandidates, isAIConfigured } from '../engine/llmRouter';
import { MarkdownView } from '../engine/markdown';
import { askOracle } from '../engine/oracleEngine';
import { useVault } from '../state/VaultContext';
import { ThroneCrest, WaxSealIcon } from './Icons';

const STARTER_PROMPTS = [
  'Summarize everything in my vault',
  'Steelman both Proposition & Opposition sides of my core claims',
  'Where do my notes contradict or challenge each other?',
  'Extract key rules, obligations, and citations across my sources',
];

/**
 * Ask Library — Conversational Hybrid RAG view to talk directly to your
 * entire repository (every note, PDF page, DOCX, tag & link).
 * Works 100% offline with cited local synthesis, and upgrades automatically
 * to live generative chat when a free API key or Local Ollama is set in Settings → AI Bridge.
 */
export function OracleChat() {
  const {
    notes,
    domains,
    vaultIndex,
    edgeTypeMap: EDGE_TYPE_MAP,
    oracleThreads,
    activeOracleId,
    setActiveOracleId,
    createOracleThread,
    saveOracleThread,
    deleteOracleThread,
    createNote,
    upsertEdge,
    openNote,
    openOrForgeByTitle,
    openSettings,
    showToast,
  } = useVault();

  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [scopeDomainId, setScopeDomainId] = useState(''); // '' = whole repo
  const bottomRef = useRef(null);

  const aiConfig = loadAIConfig();
  const aiCandidates = buildRotationCandidates(aiConfig);
  const aiEnabled = isAIConfigured(aiConfig);
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const activeThread = useMemo(
    () => oracleThreads.find((t) => t.id === activeOracleId) || oracleThreads[0] || null,
    [oracleThreads, activeOracleId]
  );

  const latestAssistant = useMemo(() => {
    const msgs = activeThread?.messages || [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'assistant') return msgs[i];
    }
    return null;
  }, [activeThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages?.length, busy]);

  const handleSend = async (customText) => {
    const text = String(customText ?? input).trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);

    try {
      let thread = activeThread;
      if (!thread) {
        thread = await createOracleThread({
          title: text.slice(0, 48),
          scopeDomainId: scopeDomainId || '',
        });
      }

      const userMsg = {
        id: `m_${Date.now()}_u`,
        role: 'user',
        content: text,
        createdAt: Date.now(),
      };
      const nextHistory = [...(thread.messages || []), userMsg];
      const titled = (thread.messages || []).length === 0 ? text.slice(0, 52) : thread.title;
      const updatedWithUser = { ...thread, title: titled, scopeDomainId: scopeDomainId || thread.scopeDomainId || '', messages: nextHistory };
      await saveOracleThread(updatedWithUser);

      const response = await askOracle({
        query: text,
        history: nextHistory,
        notes,
        index: vaultIndex,
        domains,
        domainFilter: scopeDomainId || null,
        edgeTypeMap: EDGE_TYPE_MAP,
      });

      const assistantMsg = {
        id: `m_${Date.now()}_a`,
        role: 'assistant',
        content: response.text,
        mode: response.mode,
        model: response.model || '',
        citations: (response.citations || []).map((c) => ({
          noteId: c.noteId,
          noteTitle: c.noteTitle,
          section: c.section,
          pct: c.pct || 80,
          excerpt: (c.text || '')
            .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
            .replace(/[*_`#>]+/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 180),
        })),
        relatedEdges: (response.relatedEdges || []).map((e) => ({
          id: e.id,
          sourceId: e.sourceId,
          targetId: e.targetId,
          type: e.type,
          rationale: e.rationale || '',
        })),
        createdAt: Date.now(),
      };

      await saveOracleThread({
        ...updatedWithUser,
        messages: [...nextHistory, assistantMsg],
      });
    } catch (err) {
      showToast(err?.message || 'Library query failed', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleSealAnswer = async (msg) => {
    const uniqueNoteIds = Array.from(new Set((msg.citations || []).map((c) => c.noteId))).filter((id) => vaultIndex.noteMap.has(id));
    const title = (activeThread?.title || 'Library Synthesis').slice(0, 62);
    const created = await createNote(
      {
        title,
        domainId: domains[0]?.id,
        maturity: 'decree',
        tags: ['synthesis'],
        source: `Ask Library (${new Date().toLocaleDateString()})`,
        content: `# ${title}\n\n${msg.content}\n`,
      },
      false
    );
    for (const id of uniqueNoteIds.slice(0, 8)) {
      await upsertEdge({
        sourceId: created.id,
        targetId: id,
        type: 'derives_from',
        rationale: 'Cited during Ask Library conversation',
      });
    }
    showToast(`Saved answer as Final «${created.title}»`);
    openNote(created.id);
  };

  return (
    <div className="rk-oracle-layout">
      {/* Left Threads Rail */}
      <aside className="rk-council-rail">
        <div className="rk-rail-header">
          <button
            type="button"
            className="rk-btn rk-btn-primary"
            style={{ width: '100%' }}
            onClick={() => createOracleThread({ title: 'New Conversation', scopeDomainId })}
          >
            <Plus size={14} /> New Conversation
          </button>

          <select
            aria-label="Repository scope for Ask Library"
            value={scopeDomainId}
            onChange={(e) => setScopeDomainId(e.target.value)}
            style={{ fontSize: 11.5, padding: '5px 7px' }}
          >
            <option value="">Scope: Entire Library ({notes.length})</option>
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                Sector: {d.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="rk-chip"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              padding: '5px 8px',
              color: aiEnabled ? 'var(--sage)' : 'var(--bronze-light)',
              borderColor: aiEnabled ? 'rgba(110,154,130,0.4)' : 'var(--border-subtle)',
            }}
            onClick={() => openSettings('ai')}
          >
            <span>
              {aiEnabled
                ? aiCandidates.length > 1
                  ? `Live AI · ${aiCandidates.length} rotating`
                  : `Live AI · ${aiCandidates[0]?.model || aiConfig.model || aiConfig.provider}`
                : 'Local Offline Search'}
            </span>
            <Sparkles size={11} />
          </button>
        </div>

        <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div className="rk-nav-section-label" style={{ padding: '4px 6px' }}>
            <span>Threads ({oracleThreads.length})</span>
          </div>
          {oracleThreads.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-faint)', padding: '12px 8px' }}>
              Start a conversation to ask anything across all your notes and PDFs.
            </div>
          ) : (
            oracleThreads.map((th) => (
              <div
                key={th.id}
                className={`rk-note-row ${activeThread?.id === th.id ? 'active' : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, cursor: 'pointer' }}
                onClick={() => setActiveOracleId(th.id)}
              >
                <MessageCircle size={12.5} style={{ color: 'var(--bronze)', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="rk-note-row-title" style={{ fontSize: 12.5 }}>{th.title}</div>
                  <div className="rk-note-row-meta">
                    <span>{(th.messages || []).length} msgs</span>
                    <span style={{ marginLeft: 'auto' }}>{formatRelativeTime(th.updatedAt)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="rk-btn-icon"
                  style={{ width: 22, height: 22, flexShrink: 0 }}
                  title="Delete thread"
                  onClick={(e) => { e.stopPropagation(); deleteOracleThread(th.id); }}
                >
                  <Trash2 size={11.5} />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Center Conversation Sanctum */}
      <main className="rk-oracle-main">
        <div className="rk-oracle-messages">
          {!activeThread || (activeThread.messages || []).length === 0 ? (
            <div className="rk-oracle-welcome">
              <div className="rk-brand-mark" style={{ width: 52, height: 52, marginBottom: 4 }}>
                <ThroneCrest size={28} color="#c89b5a" />
              </div>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 22, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                Ask Library
              </h2>
              <p style={{ maxWidth: 480, fontSize: 13.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
                Ask anything across your <strong>{notes.length} notes</strong>, extracted PDF pages, and <strong>{vaultIndex.edges.length} links</strong>. Every answer cites exact sources and graph tensions.
              </p>

              <div className="rk-oracle-starters">
                {STARTER_PROMPTS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className="rk-oracle-starter"
                    onClick={() => handleSend(sp)}
                  >
                    <Sparkles size={12.5} style={{ color: 'var(--bronze)', flexShrink: 0 }} />
                    <span>{sp}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeThread.messages.map((msg) => (
              <div key={msg.id} className={`rk-oracle-msg ${msg.role}`}>
                <div className="rk-oracle-msg-meta">
                  <span>{msg.role === 'user' ? 'You' : msg.mode === 'ai' ? `Library AI · ${msg.model || 'AI'}` : 'Ask Library · Local Search'}</span>
                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      className="rk-chip"
                      style={{ fontSize: 10, padding: '1px 7px', color: 'var(--bronze-light)' }}
                      onClick={() => handleSealAnswer(msg)}
                    >
                      <WaxSealIcon size={12} /> Save as Final
                    </button>
                  )}
                </div>
                {msg.role === 'user' ? (
                  <div style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-primary)' }}>{msg.content}</div>
                ) : (
                  <MarkdownView
                    compact
                    content={msg.content}
                    notes={notes}
                    onWikilinkClick={(title) => openOrForgeByTitle(title)}
                  />
                )}
              </div>
            ))
          )}
          {busy && (
            <div className="rk-oracle-msg assistant" style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--bronze-light)' }}>
              <Loader2 size={15} className="spin" />
              <span style={{ fontSize: 13 }}>Searching {notes.length} Scrolls &amp; graph relationships…</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form
          className="rk-oracle-composer"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <textarea
            value={input}
            rows={2}
            placeholder="Ask your collective repo… (e.g., “Compare Article 2 across my treaties” or “Find contradictions in my strategy notes”)"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
          />
          <button type="submit" disabled={!input.trim() || busy} className="rk-btn rk-btn-primary" style={{ height: 42, padding: '0 16px' }}>
            <Send size={14} /> Ask
          </button>
        </form>
      </main>

      {/* Right Retrieved Context & Citations Rail */}
      <aside className="rk-inspector">
        <div className="rk-inspector-tabs">
          <button type="button" className="active">Retrieved Sources ({latestAssistant?.citations?.length || 0})</button>
        </div>
        <div className="rk-inspector-body">
          {!latestAssistant || !(latestAssistant.citations || []).length ? (
            <div style={{ fontSize: 12, color: 'var(--text-faint)', lineHeight: 1.5 }}>
              Ask a question to inspect the exact Scrolls, PDF pages, match scores, and typed graph edges backing the Oracle&apos;s answer.
            </div>
          ) : (
            <>
              <div className="rk-section-box">
                <div className="rk-section-title">Grounded Passages</div>
                {latestAssistant.citations.map((c, idx) => {
                  const target = vaultIndex.noteMap.get(c.noteId);
                  const dom = target ? domainMap.get(target.domainId) : null;
                  return (
                    <button
                      key={`${c.noteId}-${idx}`}
                      type="button"
                      className="rk-link-card"
                      onClick={() => openNote(c.noteId)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <BookOpen size={11} style={{ color: dom?.color || 'var(--bronze)', flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.noteTitle}</span>
                        </span>
                        <span className="rk-chip rk-chip-mono" style={{ fontSize: 9.5, color: 'var(--bronze-light)' }}>{c.pct}%</span>
                      </div>
                      {c.section && c.section !== 'Overview' && (
                        <div style={{ fontSize: 10, color: 'var(--bronze)', fontFamily: 'var(--font-mono)' }}>{c.section}</div>
                      )}
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>{c.excerpt}…</div>
                    </button>
                  );
                })}
              </div>

              {(latestAssistant.relatedEdges || []).length > 0 && (
                <div className="rk-section-box">
                  <div className="rk-section-title">Graph Context</div>
                  {latestAssistant.relatedEdges.slice(0, 6).map((e) => {
                    const a = vaultIndex.noteMap.get(e.sourceId);
                    const b = vaultIndex.noteMap.get(e.targetId);
                    const meta = EDGE_TYPE_MAP[e.type] || EDGE_TYPE_MAP.links;
                    if (!a || !b) return null;
                    return (
                      <div key={e.id} className="rk-link-card" style={{ gap: 2 }}>
                        <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                          {a.title} <span style={{ color: meta.color, fontSize: 10 }}>→ {meta.label} →</span> {b.title}
                        </div>
                        {e.rationale && <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{e.rationale}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
