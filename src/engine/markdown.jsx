import React from 'react';
import { resolveNoteByTitleOrAlias } from './wikilinkParser';

/**
 * Clean, XSS-safe React Markdown renderer supporting:
 *  - [[wikilinks]] & [[Target|Alias]] (resolved vs broken dashed styling)
 *  - #tags
 *  - Headings, paragraphs, ordered/unordered lists, task checkboxes
 *  - Blockquotes, tables, fenced code blocks, horizontal rules
 *  - Bold, italic, strikethrough, inline code, links
 */
export function MarkdownView({ content, notes = [], onWikilinkClick, onTagClick, compact = false }) {
  const blocks = parseBlocks(String(content || ''));

  const renderInline = (text, keyPrefix = 'in', depth = 0) => {
    const safeText = String(text || '');
    if (depth > 4 || !safeText) return [safeText];
    const nodes = [];
    // Order matters: code, wikilink, markdown link, bold, italic, strike, tag (no lookbehind for full WebKit/Safari compatibility)
    const tokenRegex = /(`[^`\n]+`)|(\[\[([^[\]|#]+)(?:#([^[\]|]+))?(?:\|([^[\]]+))?\]\])|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(~~([^~]+)~~)|(\*([^*\n]+)\*)|(^|[\s(])(#[a-zA-Z][a-zA-Z0-9_/-]{1,40}\b)/g;

    let lastIndex = 0;
    let match;
    let i = 0;
    let guard = 0;
    while ((match = tokenRegex.exec(safeText)) !== null && guard < 2000) {
      guard += 1;
      if (match[0].length === 0) {
        tokenRegex.lastIndex += 1;
        continue;
      }
      if (match.index > lastIndex) {
        nodes.push(safeText.slice(lastIndex, match.index));
      }
      const key = `${keyPrefix}-${i++}`;

      if (match[1]) {
        nodes.push(<code key={key}>{match[1].slice(1, -1)}</code>);
      } else if (match[2]) {
        const targetTitle = (match[3] || '').trim();
        const alias = match[5]?.trim();
        const targetNote = resolveNoteByTitleOrAlias(targetTitle, notes);
        nodes.push(
          <button
            key={key}
            type="button"
            className={`rk-wikilink ${targetNote ? '' : 'broken'}`}
            title={targetNote ? `Open "${targetNote.title}"` : `Create new note "${targetTitle}"`}
            onClick={(e) => {
              e.stopPropagation();
              onWikilinkClick?.(targetTitle, targetNote);
            }}
          >
            {alias || targetTitle}
          </button>
        );
      } else if (match[6]) {
        nodes.push(
          <a key={key} href={match[8]} target="_blank" rel="noopener noreferrer">
            {match[7]}
          </a>
        );
      } else if (match[9]) {
        nodes.push(<strong key={key}>{renderInline(match[10], `${key}b`, depth + 1)}</strong>);
      } else if (match[11]) {
        nodes.push(<strong key={key}>{renderInline(match[12], `${key}u`, depth + 1)}</strong>);
      } else if (match[13]) {
        nodes.push(<del key={key}>{renderInline(match[14], `${key}s`, depth + 1)}</del>);
      } else if (match[15]) {
        nodes.push(<em key={key}>{renderInline(match[16], `${key}i`, depth + 1)}</em>);
      } else if (match[18]) {
        const lead = match[17] || '';
        const tag = match[18].slice(1);
        if (lead) nodes.push(lead);
        nodes.push(
          <button
            key={key}
            type="button"
            className="rk-inline-tag"
            onClick={(e) => {
              e.stopPropagation();
              onTagClick?.(tag.toLowerCase());
            }}
          >
            #{tag}
          </button>
        );
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < safeText.length) {
      nodes.push(safeText.slice(lastIndex));
    }
    return nodes;
  };

  return (
    <div className={`rk-prose ${compact ? 'compact' : ''}`}>
      {blocks.map((block, idx) => {
        const key = `b-${idx}`;
        switch (block.type) {
          case 'h': {
            const Tag = `h${Math.min(4, Math.max(1, block.level))}`;
            return <Tag key={key}>{renderInline(block.text, key)}</Tag>;
          }
          case 'hr':
            return <hr key={key} />;
          case 'code':
            return (
              <pre key={key}>
                <code>{block.code}</code>
              </pre>
            );
          case 'blockquote':
            return (
              <blockquote key={key}>
                {block.lines.map((line, li) => (
                  <p key={`${key}-q${li}`} style={{ margin: li === block.lines.length - 1 ? 0 : '0 0 0.45em' }}>
                    {renderInline(line, `${key}-q${li}`)}
                  </p>
                ))}
              </blockquote>
            );
          case 'ul':
            return (
              <ul key={key}>
                {block.items.map((item, ii) => {
                  const taskMatch = item.match(/^\[( |x|X)\]\s+(.*)$/);
                  if (taskMatch) {
                    const checked = taskMatch[1].toLowerCase() === 'x';
                    return (
                      <li key={`${key}-li${ii}`} style={{ listStyle: 'none', marginLeft: '-1.1em', display: 'flex', gap: 8, alignItems: 'baseline' }}>
                        <span style={{ color: checked ? 'var(--sage)' : 'var(--text-faint)', fontFamily: 'var(--font-mono)', fontSize: '0.82em' }}>
                          {checked ? '☑' : '☐'}
                        </span>
                        <span style={{ textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.65 : 1 }}>
                          {renderInline(taskMatch[2], `${key}-li${ii}`)}
                        </span>
                      </li>
                    );
                  }
                  return <li key={`${key}-li${ii}`}>{renderInline(item, `${key}-li${ii}`)}</li>;
                })}
              </ul>
            );
          case 'ol':
            return (
              <ol key={key}>
                {block.items.map((item, ii) => (
                  <li key={`${key}-ol${ii}`}>{renderInline(item, `${key}-ol${ii}`)}</li>
                ))}
              </ol>
            );
          case 'table':
            return (
              <table key={key}>
                <thead>
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th key={`${key}-h${hi}`}>{renderInline(h, `${key}-h${hi}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={`${key}-r${ri}`}>
                      {row.map((cell, ci) => (
                        <td key={`${key}-c${ri}-${ci}`}>{renderInline(cell, `${key}-c${ri}-${ci}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          default:
            return <p key={key}>{renderInline(block.text, key)}</p>;
        }
      })}
    </div>
  );
}

function parseBlocks(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'code', code: codeLines.join('\n') });
      continue;
    }

    // Heading
    const hMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      blocks.push({ type: 'h', level: hMatch[1].length, text: hMatch[2] });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', lines: qLines });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('|') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'p', text: pLines.join(' ') });
  }

  return blocks;
}
