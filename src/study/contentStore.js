// contentStore.js - keeps downloaded lessons and pictures on the phone (IndexedDB) so they work offline.
import { TOPICS } from "./data.js";
import { loadGateState } from "../gateStorage.js";

const DB_NAME = "jet-content";
const SAMPLE = TOPICS.slice(); // built-in demo topics, shown only until the first real download

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Storage is not available in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("topics")) db.createObjectStore("topics", { keyPath: "id" });
      if (!db.objectStoreNames.contains("images")) db.createObjectStore("images", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Could not open storage."));
  });
}
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error("Storage write was cancelled."));
});

const emptyState = () => ({ sinceRev: 0, hasSynced: false, settings: null, lastSyncAt: null });

/** Reads everything saved on this phone. Never throws: on trouble it returns an empty result. */
export async function loadContent() {
  let db;
  try {
    db = await openDb();
    const tx = db.transaction(["topics", "images", "meta"], "readonly");
    const a = reqP(tx.objectStore("topics").getAll());
    const b = reqP(tx.objectStore("images").getAll());
    const c = reqP(tx.objectStore("meta").getAll());
    const [topics, images, metaRows] = await Promise.all([a, b, c]);
    const row = (metaRows || []).find((m) => m.key === "state");
    return { topics: topics || [], images: images || [], state: { ...emptyState(), ...(row || {}) }, error: null };
  } catch (e) {
    return { topics: [], images: [], state: emptyState(), error: e && e.message ? e.message : "Storage problem." };
  } finally {
    if (db) db.close();
  }
}

async function writeChanges({ putTopics = [], removeTopics = [], putImages = [], meta }) {
  const db = await openDb();
  try {
    const tx = db.transaction(["topics", "images", "meta"], "readwrite");
    const ts = tx.objectStore("topics");
    putTopics.forEach((t) => ts.put(t));
    removeTopics.forEach((id) => ts.delete(id));
    const is = tx.objectStore("images");
    putImages.forEach((im) => is.put(im));
    if (meta) tx.objectStore("meta").put({ key: "state", ...meta });
    await txDone(tx);
  } finally {
    db.close();
  }
}

const validTopic = (t) =>
  t && typeof t.id === "string" && typeof t.subject === "string" && Number.isFinite(Number(t.order)) &&
  typeof t.title === "string" && Array.isArray(t.sections);

/** Turns picture blocks into blocks the lesson screen can already show. */
function present(topic, images) {
  return {
    ...topic,
    order: Number(topic.order),
    sections: topic.sections.map((s) => ({
      ...s,
      blocks: (Array.isArray(s.blocks) ? s.blocks : []).map((b) => {
        if (!b || b.type !== "image") return b;
        const src = images.get(b.imageId) || "";
        return { type: "diagram", title: "", src, caption: src ? b.caption || "" : "Tap Update lessons to download this picture." };
      }),
    })),
  };
}

/** Puts the saved lessons into the shared list the study screens read. */
export function applyTopics(content) {
  const images = new Map((content.images || []).map((im) => [im.id, im.dataUrl]));
  const list = content.state && content.state.hasSynced
    ? (content.topics || []).filter(validTopic).map((t) => present(t, images))
    : SAMPLE;
  TOPICS.length = 0;
  list.forEach((t) => TOPICS.push(t));
}

function imageIdsOf(topics) {
  const ids = new Set();
  topics.forEach((t) =>
    (t.sections || []).forEach((s) =>
      (s.blocks || []).forEach((b) => {
        if (b && b.type === "image" && typeof b.imageId === "string") ids.add(b.imageId);
      })
    )
  );
  return ids;
}

async function post(fetchImpl, url, payload) {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(payload),
  });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    /* ignore */
  }
  if (!res.ok) {
    if (res.status === 403) throw new Error("Your code is not verified yet. Open the app's Activation Gate and tap Sync first.");
    throw new Error(data.error || `Server error ${res.status}.`);
  }
  return data;
}

/** Downloads new and changed lessons and their pictures. Only runs when the student taps Update lessons. */
export async function syncContent(fetchImpl) {
  const f = fetchImpl || ((...a) => fetch(...a));
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You are offline. Connect to the internet and try again.");
  }
  const gate = loadGateState();
  const code = gate.activation && gate.activation.code;
  if (!code) throw new Error("Activate with your code first.");

  const current = await loadContent();
  if (current.error) throw new Error("This phone could not open its lesson storage. " + current.error);
  let since = current.state.sinceRev || 0;
  let settings = current.state.settings;
  const putTopics = new Map();
  const removed = new Set();

  for (let page = 0; page < 200; page += 1) {
    const data = await post(f, "/api/content/sync", { code, sinceRev: since });
    (data.topics || []).forEach((t) => validTopic(t) && putTopics.set(t.id, t));
    (data.deleted || []).forEach((id) => removed.add(id));
    if (data.settings) settings = data.settings;
    since = Number(data.nextSince) || since;
    if (!data.hasMore) break;
  }
  const removeTopics = Array.from(removed).filter((id) => !putTopics.has(id));

  // Which pictures do the lessons need that this phone does not have yet?
  const have = new Set(current.images.map((im) => im.id));
  const allTopics = current.topics
    .filter((t) => !removed.has(t.id) && !putTopics.has(t.id))
    .concat(Array.from(putTopics.values()));
  const need = Array.from(imageIdsOf(allTopics)).filter((id) => !have.has(id));
  const putImages = [];
  let missingImages = 0;
  for (let i = 0; i < need.length; i += 4) {
    const batch = need.slice(i, i + 4);
    try {
      const data = await post(f, "/api/content/images", { code, ids: batch });
      batch.forEach((id) => {
        if (data.images && typeof data.images[id] === "string") putImages.push({ id, dataUrl: data.images[id] });
        else missingImages += 1;
      });
    } catch (_) {
      missingImages += batch.length;
    }
  }

  await writeChanges({
    putTopics: Array.from(putTopics.values()),
    removeTopics,
    putImages,
    meta: { sinceRev: since, hasSynced: true, settings, lastSyncAt: new Date().toISOString() },
  });
  const fresh = await loadContent();
  applyTopics(fresh);
  return { added: putTopics.size, removed: removeTopics.length, images: putImages.length, missingImages, fresh };
}
