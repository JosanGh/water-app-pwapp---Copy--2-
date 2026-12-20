const DB_NAME = "pureledger_store";
const DB_VERSION = 2;
export const STORE_NAME = "sync-queue";
export const APP_STORAGE_STORE = "app_storage";
const FALLBACK_PREFIX = `${DB_NAME}:fallback:`;

let activeDbPromise = null;

function getFallbackStorage(required) {
  try {
    const storage = globalThis.localStorage;
    if (storage) return storage;
  } catch (error) {
    if (required) {
      throw new Error(
        `Durable browser storage is unavailable: ${error.message}`,
      );
    }
  }

  if (required) {
    throw new Error("Durable browser storage is unavailable.");
  }
  return null;
}

function getFallbackKey(storeName, key) {
  return `${FALLBACK_PREFIX}${storeName}:${String(key)}`;
}

function readFallback(storeName, key, required) {
  const storage = getFallbackStorage(required);
  if (!storage) return { found: false, value: null };

  let raw;
  try {
    raw = storage.getItem(getFallbackKey(storeName, key));
  } catch (error) {
    throw new Error(`Persistent fallback read failed: ${error.message}`);
  }
  if (raw === null) return { found: false, value: null };

  try {
    return { found: true, value: JSON.parse(raw) };
  } catch (error) {
    throw new Error(`Persistent fallback data is invalid: ${error.message}`);
  }
}

function writeFallback(storeName, key, value) {
  const storage = getFallbackStorage(true);
  let serialized;
  try {
    serialized = JSON.stringify(value);
    if (serialized === undefined) {
      throw new Error("The value cannot be serialized.");
    }
    storage.setItem(getFallbackKey(storeName, key), serialized);
  } catch (error) {
    throw new Error(`Persistent fallback write failed: ${error.message}`);
  }
}

function removeFallback(storeName, key) {
  const storage = getFallbackStorage(false);
  if (!storage) return;
  storage.removeItem(getFallbackKey(storeName, key));
}

function readFallbackEntries(storeName, prefix = "", required = false) {
  const storage = getFallbackStorage(required);
  if (!storage) return [];

  const keyPrefix = `${FALLBACK_PREFIX}${storeName}:`;
  const entries = [];
  for (let index = 0; index < storage.length; index += 1) {
    const storageKey = storage.key(index);
    if (!storageKey?.startsWith(keyPrefix)) continue;
    const key = storageKey.slice(keyPrefix.length);
    if (!key.startsWith(prefix)) continue;

    const raw = storage.getItem(storageKey);
    try {
      entries.push({ key, value: JSON.parse(raw) });
    } catch (error) {
      throw new Error(`Persistent fallback data is invalid: ${error.message}`);
    }
  }
  return entries;
}

function removeFallbackEntries(storeName, prefix = "", required = false) {
  const storage = getFallbackStorage(required);
  if (!storage) return;
  const keyPrefix = `${FALLBACK_PREFIX}${storeName}:`;
  const keysToRemove = [];
  for (let index = 0; index < storage.length; index += 1) {
    const storageKey = storage.key(index);
    if (
      storageKey?.startsWith(keyPrefix) &&
      storageKey.slice(keyPrefix.length).startsWith(prefix)
    ) {
      keysToRemove.push(storageKey);
    }
  }
  for (const key of keysToRemove) {
    storage.removeItem(key);
  }
}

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
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (!activeDbPromise) {
    activeDbPromise = openDB().catch((error) => {
      console.warn("Could not open IndexedDB:", error);
      activeDbPromise = null;
      return null;
    });
  }
  return activeDbPromise;
}

function readFromDb(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () =>
      reject(req.error || new Error(`IndexedDB read failed for ${key}`));
  });
}

function writeToDb(db, storeName, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req =
      storeName === STORE_NAME
        ? store.put(value)
        : store.put(value, key);
    req.onerror = () =>
      reject(req.error || new Error(`IndexedDB write failed for ${key}`));
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error || new Error(`IndexedDB transaction failed for ${key}`));
    tx.onabort = () =>
      reject(
        tx.error || new Error(`IndexedDB transaction aborted for ${key}`),
      );
  });
}

function deleteFromDb(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const req = tx.objectStore(storeName).delete(key);
    req.onerror = () =>
      reject(req.error || new Error(`IndexedDB delete failed for ${key}`));
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error || new Error(`IndexedDB delete failed for ${key}`));
    tx.onabort = () =>
      reject(tx.error || new Error(`IndexedDB delete aborted for ${key}`));
  });
}

async function migrateFallbackEntry(db, storeName, entry) {
  try {
    await writeToDb(db, storeName, entry.key, entry.value);
    removeFallback(storeName, entry.key);
  } catch (error) {
    console.warn("Could not migrate durable fallback data to IndexedDB:", error);
  }
}

export async function idbGet(key) {
  const db = await getDb();
  const fallback = readFallback(APP_STORAGE_STORE, key, !db);
  if (fallback.found) {
    if (db) {
      await migrateFallbackEntry(db, APP_STORAGE_STORE, {
        key,
        value: fallback.value,
      });
    }
    return fallback.value;
  }
  if (!db) return null;
  return readFromDb(db, APP_STORAGE_STORE, key);
}

export async function idbSet(key, value) {
  const db = await getDb();
  if (!db) {
    writeFallback(APP_STORAGE_STORE, key, value);
    return;
  }

  try {
    await writeToDb(db, APP_STORAGE_STORE, key, value);
    removeFallback(APP_STORAGE_STORE, key);
  } catch (error) {
    try {
      writeFallback(APP_STORAGE_STORE, key, value);
      console.warn("IndexedDB write failed; data was saved to browser storage:", error);
    } catch (fallbackError) {
      throw new Error(
        `IndexedDB and persistent fallback writes failed: ${error.message}; ${fallbackError.message}`,
      );
    }
  }
}

export async function idbDelete(key) {
  const db = await getDb();
  if (!db) {
    const storage = getFallbackStorage(true);
    storage.removeItem(getFallbackKey(APP_STORAGE_STORE, key));
    return;
  }
  await deleteFromDb(db, APP_STORAGE_STORE, key);
  removeFallback(APP_STORAGE_STORE, key);
}

export async function idbDeletePrefix(prefix) {
  const db = await getDb();
  if (!db) {
    removeFallbackEntries(APP_STORAGE_STORE, prefix, true);
    return;
  }

  await new Promise((resolve, reject) => {
    const tx = db.transaction(APP_STORAGE_STORE, "readwrite");
    const store = tx.objectStore(APP_STORAGE_STORE);
    const request = store.openCursor();

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (typeof cursor.key === "string" && cursor.key.startsWith(prefix)) {
        cursor.delete();
      }
      cursor.continue();
    };

    request.onerror = () =>
      reject(request.error || new Error("IndexedDB prefix delete failed."));
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error || new Error("IndexedDB prefix delete transaction failed."));
    tx.onabort = () =>
      reject(tx.error || new Error("IndexedDB prefix delete transaction aborted."));
  });
  removeFallbackEntries(APP_STORAGE_STORE, prefix);
}

export async function idbEntriesByPrefix(prefix) {
  const db = await getDb();
  const fallbackEntries = readFallbackEntries(
    APP_STORAGE_STORE,
    prefix,
    !db,
  );
  if (!db) return fallbackEntries;

  for (const entry of fallbackEntries) {
    await migrateFallbackEntry(db, APP_STORAGE_STORE, entry);
  }

  const entries = await new Promise((resolve, reject) => {
    const results = [];
    const tx = db.transaction(APP_STORAGE_STORE, "readonly");
    const request = tx.objectStore(APP_STORAGE_STORE).openCursor();

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (
        typeof cursor.key === "string" &&
        cursor.key.startsWith(prefix)
      ) {
        results.push({ key: cursor.key, value: cursor.value });
      }
      cursor.continue();
    };

    request.onerror = () =>
      reject(request.error || new Error("IndexedDB prefix read failed."));
    tx.onerror = () =>
      reject(tx.error || new Error("IndexedDB prefix read transaction failed."));
    tx.onabort = () =>
      reject(tx.error || new Error("IndexedDB prefix read transaction aborted."));
    tx.oncomplete = () => resolve(results);
  });

  const merged = new Map(entries.map((entry) => [entry.key, entry]));
  for (const entry of fallbackEntries) {
    merged.set(entry.key, entry);
  }
  return Array.from(merged.values());
}

export async function idbQueueSet(record) {
  const db = await getDb();
  if (!db) {
    writeFallback(STORE_NAME, record.id, record);
    return;
  }

  try {
    await writeToDb(db, STORE_NAME, record.id, record);
    removeFallback(STORE_NAME, record.id);
  } catch (error) {
    try {
      writeFallback(STORE_NAME, record.id, record);
      console.warn("IndexedDB queue write failed; data was saved to browser storage:", error);
    } catch (fallbackError) {
      throw new Error(
        `IndexedDB and persistent queue writes failed: ${error.message}; ${fallbackError.message}`,
      );
    }
  }
}

export async function idbQueueList() {
  const db = await getDb();
  const fallbackEntries = readFallbackEntries(STORE_NAME, "", !db);
  if (!db) return fallbackEntries.map(({ value }) => value);

  for (const entry of fallbackEntries) {
    await migrateFallbackEntry(db, STORE_NAME, entry);
  }

  const records = await new Promise((resolve, reject) => {
    const results = [];
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).openCursor();

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      results.push(cursor.value);
      cursor.continue();
    };

    request.onerror = () =>
      reject(request.error || new Error("IndexedDB sync queue listing failed."));
    tx.onerror = () =>
      reject(tx.error || new Error("IndexedDB sync queue read transaction failed."));
    tx.onabort = () =>
      reject(tx.error || new Error("IndexedDB sync queue read transaction aborted."));
    tx.oncomplete = () => resolve(results);
  });

  const merged = new Map(records.map((record) => [String(record.id), record]));
  for (const entry of fallbackEntries) {
    merged.set(String(entry.value.id), entry.value);
  }
  return Array.from(merged.values());
}

export async function idbQueueGet(id) {
  const db = await getDb();
  const fallback = readFallback(STORE_NAME, id, !db);
  if (fallback.found) {
    if (db) {
      await migrateFallbackEntry(db, STORE_NAME, { key: id, value: fallback.value });
    }
    return fallback.value;
  }
  if (!db) return null;
  return readFromDb(db, STORE_NAME, id);
}

export async function idbQueueDelete(id) {
  const db = await getDb();
  if (!db) {
    const storage = getFallbackStorage(true);
    storage.removeItem(getFallbackKey(STORE_NAME, id));
    return;
  }
  await deleteFromDb(db, STORE_NAME, id);
  removeFallback(STORE_NAME, id);
}

export const dbPromise = getDb().catch((error) => {
  console.warn("IndexedDB is unavailable during startup:", error);
  return null;
});
