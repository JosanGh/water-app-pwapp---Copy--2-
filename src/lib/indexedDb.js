const DB_NAME = "pureledger_store";
const DB_VERSION = 2;
export const STORE_NAME = "sync-queue";
export const APP_STORAGE_STORE = "app_storage";

const memoryFallback = new Map();
let activeDbPromise = null;

function openDB() {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });
      }
      if (!db.objectStoreNames.contains(APP_STORAGE_STORE)) {
        db.createObjectStore(APP_STORAGE_STORE);
      }
    };

    request.onblocked = () => {
      reject(new Error("IndexedDB upgrade blocked by another open tab."));
    };

    request.onsuccess = (e) => {
      const db = e.target.result;
      db.onversionchange = () => {
        db.close();
        activeDbPromise = null;
      };
      db.onclose = () => {
        activeDbPromise = null;
      };
      resolve(db);
    };

    request.onerror = (e) => {
      reject(e.target.error || new Error("Failed to open IndexedDB."));
    };
  });
}

export function getDb() {
  if (!activeDbPromise) {
    activeDbPromise = openDB().catch((err) => {
      console.warn("IndexedDB unavailable, using memory fallback:", err);
      activeDbPromise = null;
      return null;
    });
  }
  return activeDbPromise;
}

export async function idbGet(key) {
  const db = await getDb();
  if (!db) {
    return memoryFallback.has(key) ? memoryFallback.get(key) : null;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_STORAGE_STORE, "readonly");
    const store = tx.objectStore(APP_STORAGE_STORE);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error || new Error(`IndexedDB read failed for ${key}`));
  });
}

export async function idbSet(key, value) {
  const db = await getDb();
  if (!db) {
    memoryFallback.set(key, value);
    return;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_STORAGE_STORE, "readwrite");
    const store = tx.objectStore(APP_STORAGE_STORE);
    const req = store.put(value, key);
    req.onerror = () => reject(req.error || new Error(`IndexedDB write failed for ${key}`));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error(`IndexedDB transaction failed for ${key}`));
    tx.onabort = () => reject(tx.error || new Error(`IndexedDB transaction aborted for ${key}`));
  });
}

export async function idbDelete(key) {
  const db = await getDb();
  if (!db) {
    memoryFallback.delete(key);
    return;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_STORAGE_STORE, "readwrite");
    const store = tx.objectStore(APP_STORAGE_STORE);
    const req = store.delete(key);
    req.onerror = () => reject(req.error || new Error(`IndexedDB delete failed for ${key}`));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error(`IndexedDB delete transaction failed for ${key}`));
  });
}

export const dbPromise = getDb();
