import JSZip from 'jszip';
import { createId, slugify, MATURITY_MAP } from './schema';
import { exportEntireVault } from './vaultDB';
import { extractInlineTags, parseFrontmatter, serializeToMarkdown } from '../engine/wikilinkParser';

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);
}

export function getLastBackupAt() {
  try {
    const raw = localStorage.getItem('rk_last_backup_at');
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function markBackupNow() {
  try {
    localStorage.setItem('rk_last_backup_at', String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export async function downloadVaultJSON() {
  const snapshot = await exportEntireVault();
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `red-keep-vault-${stamp}.json`);
  markBackupNow();
}

export function downloadSingleNoteMarkdown(note, domainName, outgoingTypedEdges = []) {
  const md = serializeToMarkdown(note, domainName, outgoingTypedEdges);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${slugify(note.title)}.md`);
}

/**
 * Exports all notes as an Obsidian/Logseq-compatible ZIP of Markdown files
 * organized into domain folders with full YAML frontmatter + typed relation references.
 */
export async function downloadVaultMarkdownZip(notes, domains, edges) {
  const zip = new JSZip();
  const domainMap = new Map(domains.map((d) => [d.id, d]));
  const noteMap = new Map(notes.map((n) => [n.id, n]));

  const usedFilenames = new Set();
  for (const note of notes) {
    const dom = domainMap.get(note.domainId);
    const folder = slugify(dom?.name || 'general');
    let base = slugify(note.title);
    let candidate = `${folder}/${base}.md`;
    let n = 2;
    while (usedFilenames.has(candidate)) {
      candidate = `${folder}/${base}-${n++}.md`;
    }
    usedFilenames.add(candidate);

    const outgoingTyped = edges
      .filter((e) => !e.implicit && e.sourceId === note.id && noteMap.has(e.targetId))
      .map((e) => ({
        type: e.type,
        targetTitle: noteMap.get(e.targetId).title,
        rationale: e.rationale || '',
      }));

    zip.file(candidate, serializeToMarkdown(note, dom?.name, outgoingTyped));
  }

  zip.file(
    'README.md',
    `# The Red Keep Vault Export\n\nExported ${new Date().toISOString()}\n\n- Notes: ${notes.length}\n- Domains: ${domains.length}\n- Typed Edges: ${edges.filter((e) => !e.implicit).length}\n\nOpen this folder directly in Obsidian, Logseq, or re-import into The Red Keep.\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `red-keep-markdown-${stamp}.zip`);
  markBackupNow();
}

/**
 * Parses one or more uploaded .md / .txt files into vault note objects.
 */
export async function parseMarkdownFiles(fileList, domains, defaultDomainId) {
  const imported = [];
  for (const file of Array.from(fileList)) {
    const text = await file.text();
    const { data, content } = parseFrontmatter(text);
    const fileStem = file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim();
    const title = String(data.title || fileStem || 'Imported Note').trim();

    let domainId = defaultDomainId || domains[0]?.id || 'strategy';
    if (data.domain) {
      const targetDom = String(data.domain).toLowerCase();
      const match = domains.find(
        (d) =>
          String(d?.id || '').toLowerCase() === targetDom ||
          String(d?.name || '').toLowerCase() === targetDom ||
          String(d?.subtitle || '').toLowerCase() === targetDom
      );
      if (match) domainId = match.id;
    }

    const maturity = MATURITY_MAP[String(data.maturity || '').toLowerCase()]
      ? String(data.maturity).toLowerCase()
      : 'scroll';

    const fmTags = Array.isArray(data.tags)
      ? data.tags.map((t) => String(t).replace(/^#/, '').toLowerCase())
      : typeof data.tags === 'string'
        ? data.tags.split(/[,\s]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean)
        : [];
    const inlineTags = extractInlineTags(content);
    const tags = Array.from(new Set([...fmTags, ...inlineTags]));

    const aliases = Array.isArray(data.aliases)
      ? data.aliases.map(String).filter(Boolean)
      : typeof data.aliases === 'string'
        ? data.aliases.split(',').map((a) => a.trim()).filter(Boolean)
        : [];

    const now = Date.now();
    imported.push({
      id: createId('n'),
      title,
      domainId,
      maturity,
      tags,
      aliases,
      source: data.source ? String(data.source) : `Imported from ${file.name}`,
      pinned: false,
      createdAt: data.created ? Date.parse(data.created) || now : now,
      updatedAt: data.updated ? Date.parse(data.updated) || now : now,
      content: content.trim() || `# ${title}\n`,
    });
  }
  return imported;
}
