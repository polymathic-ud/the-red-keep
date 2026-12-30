/**
 * Client-side Multi-Format Document & Attachment Ingestion Engine.
 * Supports 100% offline inside the browser (zero backend needed):
 *  - PDF (.pdf) via pdfjs-dist with Vite-bundled worker (text extraction + original binary attachment)
 *  - Word (.docx) via mammoth (raw text extraction + original binary attachment)
 *  - CSV / TSV (.csv, .tsv) converted to clean Markdown tables
 *  - HTML (.html, .htm) sanitized via DOMParser into structured Markdown
 *  - Markdown / Text (.md, .markdown, .txt) via wikilinkParser frontmatter parser
 *  - Images (.png, .jpg, .jpeg, .webp, .gif, .svg) stored inline in IndexedDB
 *  - Audio (.mp3, .m4a, .wav, .ogg, .webm) stored inline in IndexedDB
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { createId } from '../db/schema';
import { parseMarkdownFiles } from '../db/vaultIO';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_ATTACHMENT_BYTES = 40 * 1024 * 1024; // 40 MB safety cap per file

export const ACCEPTED_FILE_EXTENSIONS =
  '.pdf,.docx,.md,.markdown,.txt,.csv,.tsv,.html,.htm,.png,.jpg,.jpeg,.webp,.gif,.svg,.mp3,.m4a,.wav,.ogg,.webm';

export function formatFileSize(bytes = 0) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function classifyFile(file) {
  const name = String(file?.name || '').toLowerCase();
  const type = String(file?.type || '').toLowerCase();
  if (name.endsWith('.pdf') || type === 'application/pdf') return 'pdf';
  if (name.endsWith('.docx') || type.includes('wordprocessingml')) return 'docx';
  if (name.endsWith('.csv') || name.endsWith('.tsv') || type === 'text/csv') return 'csv';
  if (name.endsWith('.html') || name.endsWith('.htm') || type === 'text/html') return 'html';
  if (name.endsWith('.md') || name.endsWith('.markdown') || name.endsWith('.txt') || type === 'text/plain') return 'markdown';
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(name) || type.startsWith('image/')) return 'image';
  if (/\.(mp3|m4a|wav|ogg|webm)$/.test(name) || type.startsWith('audio/')) return 'audio';
  return 'other';
}

const ACRONYMS = new Set([
  'UN', 'ICJ', 'ICC', 'ICCPR', 'ICESCR', 'UNCLOS', 'ECHR', 'ECTHR', 'EU', 'US', 'USA',
  'UK', 'WTO', 'WHO', 'IMF', 'NATO', 'NGO', 'GDP', 'AI', 'IP', 'HR', 'IT', 'PDF',
  'IRAC', 'BP', 'AP', 'WSDC', 'SCC', 'AIR', 'SCOTUS', 'USC', 'CFR', 'LLC', 'INC',
]);

const JUNK_TITLE_RE = /^(untitled|document\s*\d*|microsoft\s*word|powerpoint|google\s*docs?|scan(ned)?(\s*\d*)?|img[_\s-]?\d+|dsc[_\s-]?\d+|whatsapp|screenshot|print|draft|final|copy\s+of|[0-9a-f]{8}-[0-9a-f-]{12,}|[0-9\s._-]+)$/i;
const SKIP_LINE_RE = /^(table\s+of\s+contents|contents|index|abstract|confidential|privileged|page\s+\d+|www\.|https?:\/\/|doi:|isbn:|issn:|copyright|©|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d+)$/i;

function smartTitleCase(str) {
  const minor = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'by', 'of', 'in', 'with', 'vs', 'v']);
  return str
    .split(/\s+/)
    .map((word, idx) => {
      const bare = word.replace(/[^a-zA-Z0-9]/g, '');
      const upper = bare.toUpperCase();
      if (ACRONYMS.has(upper)) return word.toUpperCase();
      if (bare === 'v' || bare === 'vs' || word.toLowerCase() === 'v.' || word.toLowerCase() === 'vs.') {
        return word.toLowerCase();
      }
      if (idx > 0 && minor.has(word.toLowerCase())) return word.toLowerCase();
      if (/^[A-Z]{2,5}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function cleanTitleFromFilename(filename) {
  let base = String(filename || 'Imported Document')
    .replace(/\.[^.]+$/, '')
    // Strip common duplicate / export / version suffixes
    .replace(/\s*\(\d+\)\s*$/g, '')
    .replace(/([_\-\s]+(v\d+(\.\d+)?|final|draft|copy|edited|updated|signed|compressed|merged|ocr))+$/gi, '')
    .replace(/([_\-\s]+20\d{2}[01]\d[0-3]\d)+$/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base || base.length < 2) return 'Imported Document';
  // If mostly lowercase or ALLCAPS, apply readable title casing
  if (base === base.toLowerCase() || (base === base.toUpperCase() && base.length > 6)) {
    base = smartTitleCase(base);
  }
  return base.slice(0, 96);
}

function isUsableTitleCandidate(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length < 4 || s.length > 98) return false;
  if (JUNK_TITLE_RE.test(s) || SKIP_LINE_RE.test(s)) return false;
  // Exclude lines with lots of punctuation / sentences ending in periods that look like prose
  if (/[.!?;]\s+[A-Z]/.test(s)) return false;
  const letterCount = (s.match(/[a-zA-Z]/g) || []).length;
  if (letterCount < 3 || letterCount / s.length < 0.42) return false;
  return true;
}

function extractSmartTitle({ metaTitle = '', textSample = '', filename = '' }) {
  // 1. Clean PDF / HTML metadata title
  const cleanedMeta = String(metaTitle || '')
    .replace(/^microsoft\s+word\s*[-–:]\s*/i, '')
    .replace(/\.docx?$/i, '')
    .replace(/\.pdf$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (isUsableTitleCandidate(cleanedMeta)) {
    return cleanedMeta === cleanedMeta.toUpperCase() && cleanedMeta.length > 10
      ? smartTitleCase(cleanedMeta)
      : cleanedMeta;
  }

  // 2. Scan first 16 lines of extracted content for a crisp title / heading
  const lines = String(textSample || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, '').replace(/^[*_]+|[*_]+$/g, '').trim())
    .filter(Boolean)
    .slice(0, 16);

  for (const line of lines) {
    if (/^page\s+\d+$/i.test(line)) continue;
    if (isUsableTitleCandidate(line)) {
      const normalized = line === line.toUpperCase() && line.length > 8 ? smartTitleCase(line) : line;
      return normalized.slice(0, 96);
    }
  }

  // 3. Cleaned filename fallback
  return cleanTitleFromFilename(filename);
}

/**
 * Extracts text page-by-page from a PDF File using pdfjs-dist locally.
 */
async function extractPdf(file, onProgress) {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
  const pdf = await loadingTask.promise;

  let metaTitle = '';
  try {
    const meta = await pdf.getMetadata();
    if (meta?.info?.Title && String(meta.info.Title).trim().length > 2) {
      metaTitle = String(meta.info.Title).trim();
    }
  } catch {
    // Non-fatal metadata absence
  }

  const pageSections = [];
  let firstPageText = '';
  const totalPages = pdf.numPages;
  let totalChars = 0;

  for (let p = 1; p <= totalPages; p++) {
    onProgress?.(`Reading ${file.name} — page ${p}/${totalPages}`);
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const lines = [];
    let currentLine = '';
    let lastY = null;

    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const y = Math.round(item.transform?.[5] ?? 0);
      if (lastY !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
      }
      currentLine += (currentLine && !currentLine.endsWith(' ') && item.str && !item.str.startsWith(' ') ? ' ' : '') + item.str;
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const pageText = lines.join('\n').trim();
    if (pageText) {
      if (!firstPageText) firstPageText = pageText;
      totalChars += pageText.length;
      pageSections.push(`## Page ${p}\n\n${pageText}`);
    }
  }

  const title = extractSmartTitle({ metaTitle, textSample: firstPageText, filename: file.name });
  const header = `# ${title}\n\n> **Source File:** ${file.name} · ${totalPages} page${totalPages === 1 ? '' : 's'} · ${formatFileSize(file.size)}\n\n`;
  if (totalChars === 0) {
    return {
      title,
      pageCount: totalPages,
      hasText: false,
      content: `${header}*No selectable text layer detected (likely a scanned image PDF). The original PDF is attached offline in the **Files** tab for viewing and reference.*\n`,
    };
  }

  // Cap huge book extracts cleanly in note body while preserving the full original PDF in IndexedDB
  const joined = pageSections.join('\n\n---\n\n');
  const maxBodyChars = 85000;
  const body = joined.length > maxBodyChars
    ? `${joined.slice(0, maxBodyChars)}\n\n---\n\n*Excerpt truncated at ~85,000 characters to keep search snappy. Open the attached original PDF in the **Files** tab to view all ${totalPages} pages.*`
    : joined;

  return {
    title,
    pageCount: totalPages,
    hasText: true,
    content: header + body,
  };
}

/**
 * Extracts raw text from a .docx File via mammoth.
 */
async function extractDocx(file) {
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  const text = (result.value || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const title = extractSmartTitle({ textSample: text, filename: file.name });
  return {
    title,
    content: `# ${title}\n\n> **Word Document:** ${file.name} · ${formatFileSize(file.size)}\n\n${text || '*Document contained no readable text. Original file is attached in the Files tab.*'}\n`,
  };
}

/**
 * Converts CSV/TSV into a readable Markdown table (first 200 rows).
 */
async function extractCsv(file) {
  const raw = await file.text();
  const delim = file.name.toLowerCase().endsWith('.tsv') ? '\t' : ',';
  const rows = parseDelimited(raw, delim).filter((r) => r.some((c) => c.trim()));
  const title = cleanTitleFromFilename(file.name);
  if (!rows.length) {
    return { title, content: `# ${title}\n\n*Empty spreadsheet.*\n` };
  }
  const colCount = Math.min(12, Math.max(...rows.slice(0, 20).map((r) => r.length)));
  const fmtCell = (c) => String(c || '').replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
  const header = rows[0].slice(0, colCount).map(fmtCell);
  const sep = header.map(() => '---');
  const dataRows = rows.slice(1, 201).map((r) => {
    const padded = Array.from({ length: colCount }, (_, i) => fmtCell(r[i] || ''));
    return `| ${padded.join(' | ')} |`;
  });
  const noteFooter = rows.length > 201 ? `\n\n*Showing first 200 of ${rows.length - 1} rows. Original file attached in the Files tab.*` : '';
  return {
    title,
    content: `# ${title}\n\n> **Data Table:** ${file.name} · ${rows.length - 1} row${rows.length - 1 === 1 ? '' : 's'}\n\n| ${header.join(' | ')} |\n| ${sep.join(' | ')} |\n${dataRows.join('\n')}${noteFooter}\n`,
  };
}

function parseDelimited(text, delim) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Safely converts HTML into clean Markdown using DOMParser (no script execution).
 */
async function extractHtml(file) {
  const raw = await file.text();
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  doc.querySelectorAll('script, style, nav, footer, noscript, iframe').forEach((el) => el.remove());
  const firstHeading = doc.body?.querySelector('h1, h2')?.textContent || '';
  const title = extractSmartTitle({ metaTitle: doc.title || '', textSample: firstHeading, filename: file.name });
  const lines = [];
  const blocks = doc.body?.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, pre') || [];
  for (const el of blocks) {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'h1') lines.push(`# ${text}`);
    else if (tag === 'h2') lines.push(`## ${text}`);
    else if (tag === 'h3') lines.push(`### ${text}`);
    else if (tag === 'h4') lines.push(`#### ${text}`);
    else if (tag === 'li') lines.push(`- ${text}`);
    else if (tag === 'blockquote') lines.push(`> ${text}`);
    else if (tag === 'pre') lines.push(`\`\`\`\n${(el.textContent || '').trim()}\n\`\`\``);
    else lines.push(text);
  }
  return {
    title,
    content: `# ${title}\n\n> **HTML Archive:** ${file.name}\n\n${lines.join('\n\n') || '*No readable body text extracted.*'}\n`,
  };
}

/**
 * Computes a fast SHA-256 hex content hash for a File (with FNV-1a fallback).
 */
export async function computeFileHash(file) {
  try {
    const buffer = await file.arrayBuffer();
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    // Lightweight fallback hash for non-HTTPS contexts without WebCrypto
    const bytes = new Uint8Array(buffer);
    let h = 2166136261;
    const step = Math.max(1, Math.floor(bytes.length / 4096));
    for (let i = 0; i < bytes.length; i += step) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return `fnv_${bytes.length}_${(h >>> 0).toString(16)}`;
  } catch {
    return '';
  }
}

function normFilename(name) {
  return String(name || '').trim().toLowerCase();
}

function sourceFilenameFromNote(source) {
  const s = String(source || '');
  const m = s.match(/^(?:PDF|DOCX|Table|HTML|Image|Audio Recording|Attachment|Imported from)\s*:?\s*(.+)$/i);
  return m ? normFilename(m[1]) : '';
}

/**
 * Builds an IndexedDB attachment record storing the original File Blob directly.
 */
export function buildAttachmentRecord(noteId, file, contentHash = '') {
  return {
    id: createId('att'),
    noteId,
    name: file.name,
    kind: classifyFile(file),
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    contentHash: contentHash || '',
    createdAt: Date.now(),
    data: file, // IndexedDB stores Blob/File natively & efficiently
  };
}

/**
 * Ingests any mix of PDFs, DOCX, Markdown, TXT, CSV, HTML, Images, Audio, or generic files.
 * Automatically skips exact duplicates (by SHA-256 hash, legacy filename+size, or exact
 * Markdown title+prefix) against existing vault records AND within the same upload batch.
 * Returns { notes: Note[], attachments: AttachmentRecord[], errors: string[], skipped: string[] }.
 */
export async function ingestFiles(fileList, domains, defaultDomainId, onProgress, opts = {}) {
  const files = Array.from(fileList || []);
  const createdNotes = [];
  const createdAttachments = [];
  const errors = [];
  const skipped = [];
  const domainId = defaultDomainId || domains[0]?.id || 'strategy';

  const existingNotes = Array.isArray(opts.existingNotes) ? opts.existingNotes : [];
  const existingAtts = Array.isArray(opts.existingAttachmentMeta) ? opts.existingAttachmentMeta : [];

  // Pre-index existing fingerprints for O(1) duplicate detection
  const knownHashes = new Set();
  const knownFileKeys = new Set(); // `${normFilename}|${size}`
  const knownMdKeys = new Set();   // `${normTitle}|${prefixHash}`
  const knownSourceNames = new Set();

  for (const n of existingNotes) {
    if (!n) continue;
    if (n.contentHash) knownHashes.add(n.contentHash);
    const srcName = sourceFilenameFromNote(n.source);
    if (srcName) knownSourceNames.add(srcName);
    const titleKey = String(n.title || '').trim().toLowerCase();
    const contentPrefix = String(n.content || '').replace(/\s+/g, ' ').trim().slice(0, 220).toLowerCase();
    if (titleKey && contentPrefix.length >= 20) knownMdKeys.add(`${titleKey}|${contentPrefix}`);
  }
  for (const a of existingAtts) {
    if (!a) continue;
    if (a.contentHash) knownHashes.add(a.contentHash);
    if (a.name && typeof a.size === 'number') {
      knownFileKeys.add(`${normFilename(a.name)}|${a.size}`);
    }
  }

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (file.size > MAX_ATTACHMENT_BYTES) {
      errors.push(`${file.name}: exceeds 40 MB limit (${formatFileSize(file.size)})`);
      continue;
    }

    // Fast duplicate check BEFORE expensive PDF/DOCX extraction
    const fileKey = `${normFilename(file.name)}|${file.size}`;
    const contentHash = await computeFileHash(file);
    if (
      (contentHash && knownHashes.has(contentHash)) ||
      knownFileKeys.has(fileKey)
    ) {
      skipped.push(file.name);
      onProgress?.(`Skipped duplicate ${file.name} (${i + 1}/${files.length})`);
      continue;
    }

    const kind = classifyFile(file);
    onProgress?.(`Importing ${file.name} (${i + 1}/${files.length})…`);

    try {
      if (kind === 'markdown') {
        const parsed = await parseMarkdownFiles([file], domains, domainId);
        for (const pn of parsed) {
          const titleKey = String(pn.title || '').trim().toLowerCase();
          const contentPrefix = String(pn.content || '').replace(/\s+/g, ' ').trim().slice(0, 220).toLowerCase();
          const mdKey = titleKey && contentPrefix.length >= 20 ? `${titleKey}|${contentPrefix}` : '';
          if (
            (mdKey && knownMdKeys.has(mdKey)) ||
            (knownSourceNames.has(normFilename(file.name)) && !contentHash)
          ) {
            skipped.push(file.name);
            continue;
          }
          pn.contentHash = contentHash;
          createdNotes.push(pn);
          if (contentHash) knownHashes.add(contentHash);
          if (mdKey) knownMdKeys.add(mdKey);
          knownFileKeys.add(fileKey);
        }
      } else if (kind === 'pdf') {
        const { title, content, hasText } = await extractPdf(file, onProgress);
        const now = Date.now();
        const noteId = createId('n');
        createdNotes.push({
          id: noteId,
          title,
          domainId,
          maturity: 'scroll',
          tags: hasText ? ['pdf', 'source'] : ['pdf', 'scanned'],
          aliases: [],
          source: `PDF: ${file.name}`,
          contentHash,
          pinned: false,
          createdAt: now,
          updatedAt: now,
          content,
        });
        createdAttachments.push(buildAttachmentRecord(noteId, file, contentHash));
        if (contentHash) knownHashes.add(contentHash);
        knownFileKeys.add(fileKey);
      } else if (kind === 'docx') {
        const { title, content } = await extractDocx(file);
        const now = Date.now();
        const noteId = createId('n');
        createdNotes.push({
          id: noteId,
          title,
          domainId,
          maturity: 'scroll',
          tags: ['document', 'source'],
          aliases: [],
          source: `DOCX: ${file.name}`,
          contentHash,
          pinned: false,
          createdAt: now,
          updatedAt: now,
          content,
        });
        createdAttachments.push(buildAttachmentRecord(noteId, file, contentHash));
        if (contentHash) knownHashes.add(contentHash);
        knownFileKeys.add(fileKey);
      } else if (kind === 'csv') {
        const { title, content } = await extractCsv(file);
        const now = Date.now();
        const noteId = createId('n');
        createdNotes.push({
          id: noteId,
          title,
          domainId,
          maturity: 'scroll',
          tags: ['data', 'table'],
          aliases: [],
          source: `Table: ${file.name}`,
          contentHash,
          pinned: false,
          createdAt: now,
          updatedAt: now,
          content,
        });
        createdAttachments.push(buildAttachmentRecord(noteId, file, contentHash));
        if (contentHash) knownHashes.add(contentHash);
        knownFileKeys.add(fileKey);
      } else if (kind === 'html') {
        const { title, content } = await extractHtml(file);
        const now = Date.now();
        const noteId = createId('n');
        createdNotes.push({
          id: noteId,
          title,
          domainId,
          maturity: 'scroll',
          tags: ['web-clip', 'source'],
          aliases: [],
          source: `HTML: ${file.name}`,
          contentHash,
          pinned: false,
          createdAt: now,
          updatedAt: now,
          content,
        });
        createdAttachments.push(buildAttachmentRecord(noteId, file, contentHash));
        if (contentHash) knownHashes.add(contentHash);
        knownFileKeys.add(fileKey);
      } else if (kind === 'image' || kind === 'audio' || kind === 'other') {
        const title = cleanTitleFromFilename(file.name);
        const now = Date.now();
        const noteId = createId('n');
        const label = kind === 'image' ? 'Image' : kind === 'audio' ? 'Audio Recording' : 'Attachment';
        createdNotes.push({
          id: noteId,
          title,
          domainId,
          maturity: 'whisper',
          tags: [kind === 'other' ? 'file' : kind],
          aliases: [],
          source: `${label}: ${file.name}`,
          contentHash,
          pinned: false,
          createdAt: now,
          updatedAt: now,
          content: `# ${title}\n\n> **${label}:** ${file.name} · ${formatFileSize(file.size)}\n\n*Original file is stored offline in the **Files** tab — open it there to preview, play, or download. Add your key takeaways and \`[[wikilinks]]\` below.*\n`,
        });
        createdAttachments.push(buildAttachmentRecord(noteId, file, contentHash));
        if (contentHash) knownHashes.add(contentHash);
        knownFileKeys.add(fileKey);
      }
    } catch (err) {
      console.error(`Failed to ingest ${file.name}:`, err);
      errors.push(`${file.name}: ${err?.message || 'Could not read file'}`);
    }
  }

  return { notes: createdNotes, attachments: createdAttachments, errors, skipped };
}
