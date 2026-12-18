// Track logical requests, including their backoff time. Parallel calls share
// one start time until the last response settles.
const pending = new Set();
const listeners = new Set();
let startedAt = null;

export const getWaitStart = () => startedAt;
export const subscribeToWait = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function updateStart(value) {
  startedAt = value;
  listeners.forEach(listener => listener());
}

export function trackRequest(config) {
  // AI generation has its own progress UI and can take minutes on a warm server.
  if (config.url?.startsWith('/ai/')) return config;
  const id = Symbol('request');
  config.waitId = id;
  pending.add(id);
  if (pending.size === 1) updateStart(performance.now());
  return config;
}

export function finishRequest(config) {
  if (pending.delete(config?.waitId) && !pending.size) updateStart(null);
}
