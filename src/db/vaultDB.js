/**
 * Transactional IndexedDB persistence layer for The Red Keep.
 * Stores: notes, edges, domains, maps (War Table), council (Small Council sessions),
 *         revisions, attachments (binary PDFs, images, audio, DOCX stored 100% offline).
 */

const DB_NAME = 'red_keep_vault_db';
const DB_VERSION = 4;

const STORES = ['notes', 'edges', 'domains', 'maps', 'council', 'revisions', 'attachments', 'trash', 'oracle'];
const JSON_EXPORT_STORES = ['notes', 'edges', 'domains', 'maps', 'council', 'revisions', 'oracle'];

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          const os = db.createObjectStore(store, { keyPath: 'id' });
          if (store === 'revisions' || store === 'attachments') {
            os.createIndex('noteId', 'noteId', { unique: false });
          }
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function getAllRecords(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function putRecord(storeName, record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRecord(storeName, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getRevisionsForNote(noteId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('revisions', 'readonly');
    const idx = tx.objectStore('revisions').index('noteId');
    const req = idx.getAll(noteId);
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getAttachmentsForNote(noteId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('attachments', 'readonly');
    const idx = tx.objectStore('attachments').index('noteId');
    const req = idx.getAll(noteId);
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getAttachmentMetaList() {
  const all = await getAllRecords('attachments');
  return all.map(({ data: _data, ...meta }) => meta);
}

export async function deleteAttachmentsForNote(noteId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('attachments', 'readwrite');
    const store = tx.objectStore('attachments');
    const idx = store.index('noteId');
    const req = idx.getAllKeys(noteId);
    req.onsuccess = () => {
      for (const key of req.result || []) {
        store.delete(key);
      }
    };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceEntireVault(snapshot) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    for (const store of JSON_EXPORT_STORES) {
      const os = tx.objectStore(store);
      os.clear();
      const items = snapshot[store] || [];
      for (const item of items) {
        os.put(item);
      }
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportEntireVault() {
  const data = {};
  for (const store of JSON_EXPORT_STORES) {
    data[store] = await getAllRecords(store);
  }
  const attachmentMeta = await getAttachmentMetaList();
  return {
    app: 'The Red Keep',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    ...data,
    attachmentManifest: attachmentMeta,
  };
}

export async function loadVaultData() {
  const [notes, edges, domains, maps, council, attachmentMeta, trash, oracle] = await Promise.all([
    getAllRecords('notes'),
    getAllRecords('edges'),
    getAllRecords('domains'),
    getAllRecords('maps'),
    getAllRecords('council'),
    getAttachmentMetaList(),
    getAllRecords('trash'),
    getAllRecords('oracle'),
  ]);
  trash.sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
  oracle.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return { notes, edges, domains, maps, council, attachmentMeta, trash, oracle };
}
