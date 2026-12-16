const MAX_KEYS = 2000;
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const replayStore = new Map();

function buildScopeKey(req, rawKey) {
  const userPart = req.user ? `${req.user.accountType}:${req.user.id}` : 'anon';
  return `${userPart}:${req.method}:${req.baseUrl}${req.path}:${rawKey}`;
}

function getIdempotentReplay(req) {
  const rawKey = (req.get('Idempotency-Key') || '').trim();
  if (!rawKey || rawKey.length > 128) return null;

  const scopedKey = buildScopeKey(req, rawKey);
  const entry = replayStore.get(scopedKey);
  if (!entry) return { scopedKey, hit: null };

  if (entry.expiresAt <= Date.now()) {
    replayStore.delete(scopedKey);
    return { scopedKey, hit: null };
  }
  return { scopedKey, hit: entry };
}

function saveIdempotentResponse(scopedKey, statusCode, body) {
  if (!scopedKey) return;
  if (replayStore.size >= MAX_KEYS && !replayStore.has(scopedKey)) {
    const oldest = replayStore.keys().next().value;
    if (oldest !== undefined) replayStore.delete(oldest);
  }
  replayStore.set(scopedKey, {
    statusCode,
    body,
    expiresAt: Date.now() + DEFAULT_TTL_MS,
  });
}

module.exports = {
  getIdempotentReplay,
  saveIdempotentResponse,
};
