const startedAtMs = Date.now();
let totalRequests = 0;
let totalDurationMs = 0;
let maxLatencyMs = 0;
const statusBuckets = { s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0 };
const recentErrors = [];

function recordRequest({ method, path, status, durationMs, requestId }) {
  totalRequests += 1;
  totalDurationMs += durationMs;
  if (durationMs > maxLatencyMs) maxLatencyMs = durationMs;

  if (status >= 500) statusBuckets.s5xx += 1;
  else if (status >= 400) statusBuckets.s4xx += 1;
  else if (status >= 300) statusBuckets.s3xx += 1;
  else statusBuckets.s2xx += 1;

  if (status >= 500) {
    recentErrors.unshift({
      requestId,
      method,
      path,
      status,
      durationMs: Math.round(durationMs * 100) / 100,
      at: new Date().toISOString(),
    });
    if (recentErrors.length > 20) recentErrors.length = 20;
  }
}

function getSnapshot() {
  const mem = process.memoryUsage();
  return {
    startedAt: new Date(startedAtMs).toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
    totalRequests,
    avgLatencyMs: totalRequests ? Math.round((totalDurationMs / totalRequests) * 100) / 100 : 0,
    maxLatencyMs: Math.round(maxLatencyMs * 100) / 100,
    statusBuckets: { ...statusBuckets },
    memoryRssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    recentErrors: [...recentErrors],
  };
}

module.exports = {
  recordRequest,
  getSnapshot,
};
