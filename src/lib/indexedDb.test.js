import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

class MemoryStorage {
  values = new Map();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key) {
    return this.values.get(String(key)) ?? null;
  }

  key(index) {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key) {
    this.values.delete(String(key));
  }

  setItem(key, value) {
    this.values.set(String(key), String(value));
  }
}

const originalIndexedDb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
const originalLocalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  "localStorage",
);
const storage = new MemoryStorage();

let indexedDb;

before(async () => {
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: undefined,
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
  indexedDb = await import("./indexedDb.js?durable-fallback-test");
});

beforeEach(() => storage.clear());

after(() => {
  if (originalIndexedDb) {
    Object.defineProperty(globalThis, "indexedDB", originalIndexedDb);
  } else {
    delete globalThis.indexedDB;
  }
  if (originalLocalStorage) {
    Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
  } else {
    delete globalThis.localStorage;
  }
});

test("app storage fallback survives module reload", async () => {
  const value = { records: [{ id: "record-1" }] };
  await indexedDb.idbSet("tenant:one", value);

  const reloaded = await import(`./indexedDb.js?reload=${Date.now()}`);
  assert.deepEqual(await reloaded.idbGet("tenant:one"), value);
});

test("sync queue fallback persists, lists, and deletes records", async () => {
  const record = { id: "write-1", operation: "update" };
  await indexedDb.idbQueueSet(record);

  const reloaded = await import(`./indexedDb.js?queue=${Date.now()}`);
  assert.deepEqual(await reloaded.idbQueueGet(record.id), record);
  assert.deepEqual(await reloaded.idbQueueList(), [record]);

  await reloaded.idbQueueDelete(record.id);
  assert.deepEqual(await indexedDb.idbQueueList(), []);
});

test("prefix deletion only removes matching app-storage keys", async () => {
  await indexedDb.idbSet("tenant:one:records", { id: "one" });
  await indexedDb.idbSet("tenant:two:records", { id: "two" });

  await indexedDb.idbDeletePrefix("tenant:one:");

  assert.deepEqual(await indexedDb.idbGet("tenant:one:records"), null);
  assert.deepEqual(await indexedDb.idbGet("tenant:two:records"), { id: "two" });
});

test("invalid durable fallback data is surfaced", async () => {
  storage.setItem(
    "pureledger_store:fallback:app_storage:broken",
    "{invalid",
  );

  await assert.rejects(indexedDb.idbGet("broken"), /Persistent fallback data is invalid/);
});

test("queue reads fail explicitly when no durable fallback is available", async () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: undefined,
  });
  try {
    await assert.rejects(
      indexedDb.idbQueueList(),
      /Durable browser storage is unavailable/,
    );
  } finally {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: storage,
    });
  }
});

