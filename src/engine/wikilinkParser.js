/**
 * Parses [[wikilinks]], #tags, and YAML frontmatter cleanly and deterministically.
 */

const WIKILINK_REGEX = /\[\[([^[\]|#]+)(?:#([^[\]|]+))?(?:\|([^[\]]+))?\]\]/g;
const TAG_REGEX = /(^|[\s(>])#([a-zA-Z][a-zA-Z0-9_/-]{1,40})\b/g;

export function extractWikilinks(text) {
  const matches = [];
  if (!text) return matches;
  // Strip fenced code blocks and inline code so code samples don't create phantom links
  const stripped = stripCode(text);
  let m;
  WIKILINK_REGEX.lastIndex = 0;
  while ((m = WIKILINK_REGEX.exec(stripped)) !== null) {
    const rawTarget = m[1].trim();
    if (!rawTarget) continue;
    matches.push({
      target: rawTarget,
      heading: m[2]?.trim() || null,
      alias: m[3]?.trim() || null,
      raw: m[0],
      index: m.index,
    });
  }
  return matches;
}

export function extractInlineTags(text) {
  if (!text) return [];
  const stripped = stripCode(text);
  const found = new Set();
  let m;
  TAG_REGEX.lastIndex = 0;
  while ((m = TAG_REGEX.exec(stripped)) !== null) {
    found.add(m[2].toLowerCase());
  }
  return Array.from(found);
}

export function sanitizeTag(raw) {
  return String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_/-]/g, '')
    .replace(/^-+|-+$/g, '');
}

/**
 * Replaces inline #oldTag -> #newTag (or deletes if newTag is empty) outside fenced/inline code.
 */
function transformOutsideCode(text, fn) {
  const parts = String(text || '').split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return parts.map((part, idx) => (idx % 2 === 1 ? part : fn(part))).join('');
}

export function replaceInlineTag(text, oldTag, newTag) {
  const oldClean = sanitizeTag(oldTag);
  const newClean = sanitizeTag(newTag);
  if (!oldClean || !newClean || oldClean === newClean) return text;
  const escaped = oldClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`(^|[\\s(>])#${escaped}\\b`, 'gi');
  return transformOutsideCode(text, (seg) => seg.replace(rx, `$1#${newClean}`));
}

export function removeInlineTag(text, targetTag) {
  const clean = sanitizeTag(targetTag);
  if (!clean) return text;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`(^|[\\s(>])#${escaped}\\b`, 'gi');
  return transformOutsideCode(text, (seg) =>
    seg.replace(rx, (_, lead) => (lead === ' ' ? '' : lead))
  );
}

export function stripCode(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, (block) => ' '.repeat(block.length))
    .replace(/`[^`\n]+`/g, (inline) => ' '.repeat(inline.length));
}

export function resolveNoteByTitleOrAlias(target, notes) {
  const needle = String(target || '').trim().toLowerCase();
  if (!needle || !Array.isArray(notes)) return null;
  // Exact title match first
  const exact = notes.find((n) => String(n?.title || '').trim().toLowerCase() === needle);
  if (exact) return exact;
  // Alias match second
  return (
    notes.find((n) =>
      Array.isArray(n?.aliases) && n.aliases.some((a) => String(a || '').trim().toLowerCase() === needle)
    ) || null
  );
}

/**
 * Simple, reliable YAML frontmatter parser for imported Obsidian/Markdown files.
 */
export function parseFrontmatter(markdown) {
  const text = String(markdown || '').replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) {
    return { data: {}, content: text };
  }
  const endIdx = text.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: {}, content: text };
  }
  const rawYaml = text.slice(4, endIdx);
  const content = text.slice(endIdx + 5).replace(/^\n+/, '');
  const data = {};

  let activeListKey = null;
  for (const line of rawYaml.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (trimmed.startsWith('- ') && activeListKey) {
      if (!Array.isArray(data[activeListKey])) data[activeListKey] = [];
      data[activeListKey].push(stripQuotes(trimmed.slice(2).trim()));
      continue;
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const rawVal = line.slice(colonIdx + 1).trim();

    if (!rawVal) {
      data[key] = [];
      activeListKey = key;
    } else if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      activeListKey = null;
      data[key] = rawVal
        .slice(1, -1)
        .split(',')
        .map((item) => stripQuotes(item.trim()))
        .filter(Boolean);
    } else {
      activeListKey = null;
      data[key] = stripQuotes(rawVal);
    }
  }

  return { data, content };
}

function stripQuotes(s) {
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

export function serializeToMarkdown(note, domainName, outgoingTypedEdges = []) {
  const fm = [
    '---',
    `title: "${String(note.title || '').replace(/"/g, '\\"')}"`,
    `id: ${note.id}`,
    `domain: "${String(domainName || note.domainId || 'strategy').replace(/"/g, '\\"')}"`,
    `maturity: ${note.maturity || 'whisper'}`,
  ];
  if (note.tags?.length) {
    fm.push(`tags: [${note.tags.map((t) => `"${t}"`).join(', ')}]`);
  }
  if (note.aliases?.length) {
    fm.push(`aliases: [${note.aliases.map((a) => `"${a}"`).join(', ')}]`);
  }
  if (note.source) {
    fm.push(`source: "${String(note.source).replace(/"/g, '\\"')}"`);
  }
  fm.push(`created: ${new Date(note.createdAt || Date.now()).toISOString()}`);
  fm.push(`updated: ${new Date(note.updatedAt || Date.now()).toISOString()}`);
  if (outgoingTypedEdges.length) {
    fm.push('relations:');
    for (const rel of outgoingTypedEdges) {
      fm.push(`  - "${rel.type}: [[${rel.targetTitle}]]${rel.rationale ? ` — ${rel.rationale}` : ''}"`);
    }
  }
  fm.push('---', '');
  return fm.join('\n') + (note.content || '');
}
