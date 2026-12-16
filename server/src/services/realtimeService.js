const clientsByChannel = new Map();

function channelKey(role, id) {
  return `${role}:${id}`;
}

function subscribeClient(role, id, res) {
  const key = channelKey(role, id);
  if (!clientsByChannel.has(key)) {
    clientsByChannel.set(key, new Set());
  }
  const set = clientsByChannel.get(key);
  set.add(res);

  return () => {
    set.delete(res);
    if (set.size === 0) {
      clientsByChannel.delete(key);
    }
  };
}

function pushRealtimeEvent(role, id, eventName, payload) {
  const set = clientsByChannel.get(channelKey(role, id));
  if (!set || set.size === 0) return 0;

  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  let delivered = 0;
  for (const res of set) {
    try {
      res.write(serialized);
      delivered += 1;
    } catch {
      set.delete(res);
    }
  }
  return delivered;
}

function getRealtimeStats() {
  let connections = 0;
  for (const set of clientsByChannel.values()) {
    connections += set.size;
  }
  return {
    channels: clientsByChannel.size,
    connections,
  };
}

module.exports = {
  subscribeClient,
  pushRealtimeEvent,
  getRealtimeStats,
};
