const DB_NAME = 'MoonlitStorybookDB';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        const store = db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBook(book) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readwrite');
    tx.objectStore(STORE_BOOKS).put(book);
    tx.oncomplete = () => resolve(book);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getBook(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const req = tx.objectStore(STORE_BOOKS).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllBooks() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const req = tx.objectStore(STORE_BOOKS).getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteBook(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readwrite');
    tx.objectStore(STORE_BOOKS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageSummary() {
  const books = await getAllBooks();
  let estimateText = `동화 ${books.length}권 보관 중`;
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') {
        const mb = (est.usage / (1024 * 1024)).toFixed(1);
        estimateText += ` · 사용량 약 ${mb} MB`;
      }
    } catch {
      // Safari private mode 등에서 무시
    }
  }
  return estimateText;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportLibraryJson() {
  const books = await getAllBooks();
  const serialized = [];
  for (const book of books) {
    const pages = [];
    for (const page of book.pages || []) {
      pages.push({
        ...page,
        imageBlob: page.imageBlob instanceof Blob ? await blobToDataUrl(page.imageBlob) : null,
        audioBlob: page.audioBlob instanceof Blob ? await blobToDataUrl(page.audioBlob) : null
      });
    }
    serialized.push({ ...book, pages });
  }
  return JSON.stringify({ version: 1, exportedAt: Date.now(), books: serialized });
}

export async function importLibraryJson(jsonString) {
  const parsed = JSON.parse(jsonString);
  const items = Array.isArray(parsed.books) ? parsed.books : [];
  let count = 0;
  for (const rawBook of items) {
    if (!rawBook || !rawBook.id || !Array.isArray(rawBook.pages)) continue;
    const pages = [];
    for (const rawPage of rawBook.pages) {
      pages.push({
        ...rawPage,
        imageBlob: typeof rawPage.imageBlob === 'string' ? await dataUrlToBlob(rawPage.imageBlob) : null,
        audioBlob: typeof rawPage.audioBlob === 'string' ? await dataUrlToBlob(rawPage.audioBlob) : null
      });
    }
    await saveBook({ ...rawBook, pages });
    count += 1;
  }
  return count;
}
