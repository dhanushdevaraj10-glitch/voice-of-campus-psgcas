const MAX_ENTRIES = 500;
const store = new Map();
let hits = 0;
let misses = 0;

function get(key) {
  const entry = store.get(key);
  if (!entry) {
    misses += 1;
    return undefined;
  }
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    misses += 1;
    return undefined;
  }
  hits += 1;
  return entry.value;
}

function set(key, value, ttlMs = 60_000) {
  if (store.size >= MAX_ENTRIES && !store.has(key)) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

function del(key) {
  store.delete(key);
}

function clear() {
  store.clear();
  hits = 0;
  misses = 0;
}

function stats() {
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (v.expiresAt <= now) store.delete(k);
  }
  return {
    keys: store.size,
    hits,
    misses,
  };
}

module.exports = {
  get,
  set,
  del,
  clear,
  stats,
};
