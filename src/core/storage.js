/**
 * Safe persistence helpers for user preferences, best run records and the camp (stash, gold, upgrades).
 */
export const STORAGE_KEYS = {
  best: 'cinderwatch.arpg.best',
  muted: 'cinderwatch.arpg.muted',
  autoEquip: 'cinderwatch.arpg.autoEquip',
  autoAtk: 'cinderwatch.arpg.autoAtk',
  ctrlMode: 'cinderwatch.arpg.ctrlMode',
  camp: 'cinderwatch.arpg.camp',
  quality: 'cinderwatch.arpg.quality',
  vol: 'cinderwatch.arpg.vol',
};

function getBackend(storage) {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {}
  return null;
}

export const STORAGE = {
  getNumber(key, fallback = 0, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return fallback;
      const raw = store.getItem(key);
      if (raw === null || raw === undefined || raw === '') return fallback;
      const n = Number(raw);
      return Number.isFinite(n) ? n : fallback;
    } catch {
      return fallback;
    }
  },
  setNumber(key, val, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return false;
      store.setItem(key, String(val));
      return true;
    } catch {
      return false;
    }
  },
  getBool(key, fallback = false, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return fallback;
      const raw = store.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      if (raw === '1' || raw === 'true') return true;
      if (raw === '0' || raw === 'false') return false;
      return fallback;
    } catch {
      return fallback;
    }
  },
  setBool(key, val, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return false;
      store.setItem(key, val ? '1' : '0');
      return true;
    } catch {
      return false;
    }
  },
  getString(key, fallback = '', storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return fallback;
      const raw = store.getItem(key);
      return raw === null || raw === undefined || raw === '' ? fallback : String(raw);
    } catch {
      return fallback;
    }
  },
  setString(key, val, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return false;
      store.setItem(key, String(val ?? ''));
      return true;
    } catch {
      return false;
    }
  },
  getJSON(key, fallback = null, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return fallback;
      const raw = store.getItem(key);
      if (!raw) return fallback;
      const val = JSON.parse(raw);
      return val && typeof val === 'object' ? val : fallback;
    } catch {
      return fallback;
    }
  },
  setJSON(key, val, storage = null) {
    try {
      const store = getBackend(storage);
      if (!store) return false;
      store.setItem(key, JSON.stringify(val));
      return true;
    } catch {
      return false;
    }
  },
};
