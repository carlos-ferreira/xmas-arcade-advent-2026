(function (global) {
  'use strict';

  const PREFIX = 'xmas_advent_v1_';
  const COOKIE_NAME = 'xmas_advent_save_v1';

  function readCookieSnapshot() {
    try {
      if (!global.document || typeof global.document.cookie !== 'string') return { s: {}, h: {} };
      const parts = global.document.cookie.split(';');
      for (let i = 0; i < parts.length; i++) {
        const kv = parts[i].trim();
        if (kv.startsWith(COOKIE_NAME + '=')) {
          const parsed = JSON.parse(decodeURIComponent(kv.slice(COOKIE_NAME.length + 1)));
          if (parsed && typeof parsed === 'object') {
            return { s: parsed.s || {}, h: parsed.h || {} };
          }
        }
      }
    } catch (_) {}
    return { s: {}, h: {} };
  }

  function writeCookieSnapshot(snap) {
    try {
      if (!global.document) return;
      const val = encodeURIComponent(JSON.stringify(snap));
      global.document.cookie = `${COOKIE_NAME}=${val}; path=/; max-age=31536000; SameSite=Lax`;
    } catch (_) {}
  }

  function collectFullSnapshot() {
    const snap = readCookieSnapshot();
    try {
      const ls = global.localStorage;
      if (ls && typeof ls.length === 'number' && typeof ls.key === 'function') {
        for (let i = 0; i < ls.length; i++) {
          const k = ls.key(i);
          if (!k || !k.startsWith(PREFIX)) continue;
          const shortKey = k.slice(PREFIX.length);
          const v = JSON.parse(ls.getItem(k));
          if (shortKey.startsWith('stars_') && Number.isFinite(v)) {
            const id = shortKey.slice(6);
            snap.s[id] = Math.max(snap.s[id] || 0, Math.min(3, Math.floor(v)));
          } else if (shortKey.startsWith('hiscore_') && Number.isFinite(v)) {
            const id = shortKey.slice(8);
            snap.h[id] = Math.max(snap.h[id] || 0, Math.floor(v));
          }
        }
      }
    } catch (_) {}
    return snap;
  }

  let diskSyncAvailable = false;
  function pushSnapshotToLocalServer(snap) {
    if (!diskSyncAvailable || typeof global.fetch !== 'function') return;
    try {
      global.fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snap),
        keepalive: true,
      }).catch(() => {});
    } catch (_) {}
  }

  // IndexedDB mirror so stars survive browser localStorage/cookie eviction across deploys
  const IDB_NAME = 'xmas_advent_save_db';
  const IDB_STORE = 'save';
  function openSaveDB(cb) {
    try {
      const idb = global.indexedDB;
      if (!idb || typeof idb.open !== 'function') return;
      const req = idb.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => cb(req.result);
      req.onerror = () => {};
    } catch (_) {}
  }

  function writeIDBSnapshot(snap) {
    openSaveDB((db) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(snap, 'snapshot');
      } catch (_) {}
    });
  }

  function syncIDB() {
    openSaveDB((db) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get('snapshot');
        req.onsuccess = () => {
          const saved = req.result;
          const changed = saved ? mergeSnapshotIntoLocal(saved) : false;
          const merged = collectFullSnapshot();
          writeCookieSnapshot(merged);
          writeIDBSnapshot(merged);
          pushSnapshotToLocalServer(merged);
          if (changed && typeof Storage.onSync === 'function') Storage.onSync();
        };
      } catch (_) {}
    });
  }

  function mergeSnapshotIntoLocal(snap) {
    if (!snap || typeof snap !== 'object') return false;
    let changed = false;
    const stars = snap.s || {};
    const hi = snap.h || {};
    Object.keys(stars).forEach((id) => {
      const incoming = Math.max(0, Math.min(3, Math.floor(Number(stars[id]) || 0)));
      const cur = Storage.getJSON(`stars_${id}`, 0) || 0;
      if (incoming > cur) {
        Storage.setJSON(`stars_${id}`, incoming);
        changed = true;
      }
    });
    Object.keys(hi).forEach((id) => {
      const incoming = Math.max(0, Math.floor(Number(hi[id]) || 0));
      const cur = Storage.getJSON(`hiscore_${id}`, 0) || 0;
      if (incoming > cur) {
        Storage.setJSON(`hiscore_${id}`, incoming);
        changed = true;
      }
    });
    return changed;
  }

  const Storage = {
    onSync: null,

    getJSON(key, fallback) {
      try {
        const raw = global.localStorage.getItem(PREFIX + key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },

    setJSON(key, value) {
      try {
        global.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (_) {}
    },

    getHighScore(gameId, fallback = 0) {
      const lsVal = this.getJSON(`hiscore_${gameId}`, null);
      const ck = readCookieSnapshot().h[gameId];
      const a = Number.isFinite(lsVal) ? Math.max(0, Math.floor(lsVal)) : null;
      const b = Number.isFinite(ck) ? Math.max(0, Math.floor(ck)) : null;
      if (a === null && b === null) return fallback;
      const best = Math.max(a || 0, b || 0);
      if (a === null || best > a) this.setJSON(`hiscore_${gameId}`, best);
      return best;
    },

    setHighScore(gameId, score) {
      const prev = this.getHighScore(gameId, 0);
      const next = Math.max(0, Math.floor(score));
      if (next > prev) {
        this.setJSON(`hiscore_${gameId}`, next);
        const snap = collectFullSnapshot();
        snap.h[gameId] = next;
        writeCookieSnapshot(snap);
        writeIDBSnapshot(snap);
        pushSnapshotToLocalServer(snap);
        return true;
      }
      return false;
    },

    getStars(gameId) {
      const lsVal = this.getJSON(`stars_${gameId}`, 0);
      const ckVal = readCookieSnapshot().s[gameId] || 0;
      const best = Math.max(
        Number.isFinite(lsVal) ? Math.floor(lsVal) : 0,
        Number.isFinite(ckVal) ? Math.floor(ckVal) : 0
      );
      const clamped = Math.max(0, Math.min(3, best));
      if (clamped > (Number(lsVal) || 0)) this.setJSON(`stars_${gameId}`, clamped);
      return clamped;
    },

    setStars(gameId, stars) {
      const prev = this.getStars(gameId);
      const next = Math.max(0, Math.min(3, Math.floor(stars)));
      if (next > prev) {
        this.setJSON(`stars_${gameId}`, next);
        const snap = collectFullSnapshot();
        snap.s[gameId] = next;
        writeCookieSnapshot(snap);
        writeIDBSnapshot(snap);
        pushSnapshotToLocalServer(snap);
      }
      return Math.max(prev, next);
    },

    getPrefs() {
      return Object.assign(
        { knitMode: 'full', muted: false, bgm: true },
        this.getJSON('prefs', {})
      );
    },

    savePrefs(partial) {
      const next = Object.assign(this.getPrefs(), partial);
      this.setJSON('prefs', next);
      return next;
    },

    // Auto-syncs with local Steam Deck launcher JSON file (/api/save) when running on 127.0.0.1!
    syncLocalServer() {
      try {
        const host = global.location && global.location.hostname;
        if ((host !== '127.0.0.1' && host !== 'localhost') || typeof global.fetch !== 'function') return;
        global.fetch('/api/save', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((diskSnap) => {
            if (!diskSnap) return;
            diskSyncAvailable = true;
            const changed = mergeSnapshotIntoLocal(diskSnap);
            const merged = collectFullSnapshot();
            writeCookieSnapshot(merged);
            writeIDBSnapshot(merged);
            pushSnapshotToLocalServer(merged);
            if (changed && typeof Storage.onSync === 'function') Storage.onSync();
          })
          .catch(() => {});
      } catch (_) {}
    },
  };

  // Immediately hydrate localStorage from durable cookie + IndexedDB + local disk backups
  mergeSnapshotIntoLocal(readCookieSnapshot());
  syncIDB();
  Storage.syncLocalServer();

  global.XmasStorage = Storage;
})(window);
