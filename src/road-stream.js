import { CHUNK, sampleRoad } from './road.js';

// Geometry uses its own chunk origin; camera and objects use the current
// chunk origin. This keeps float32 vertex coordinates small indefinitely.
export function chunkOrigin(index) {
  const distance = index * CHUNK;
  return [sampleRoad(distance).x, -distance];
}

/**
 * Current coverage always includes the visible roadway. Speed extends the
 * leading edge by a chunk ahead of time; an extra retention band prevents
 * deleting/rebuilding the same mesh while crossing a boundary twice.
 */
export function planChunkWindow(distance, velocity, loadedIndices, mobile = false, previousIndex = null) {
  const loaded = loadedIndices instanceof Map ? loadedIndices : new Set(loadedIndices);
  const index = Math.floor(distance / CHUNK);
  const ahead = Math.min(CHUNK * 0.82, Math.max(-CHUNK * 0.82, velocity * 1.65));
  const lead = Math.floor((distance + ahead) / CHUNK);
  const back = mobile ? 1 : 2;
  const edge = 3;
  const first = Math.min(index - back, lead - back);
  const last = Math.max(index + edge, lead + edge);

  // The hard limit is 8 on desktop and 7 on mobile. Do not retain both
  // extra edges when the prediction has already added a lookahead chunk.
  const retainFirst = first - (lead < index ? 0 : 1);
  const retainLast = last + (lead > index ? 0 : 1);
  const evict = [...loaded.keys()].filter(i => i < retainFirst || i > retainLast);

  const missing = [];
  for (let i = first; i <= last; i++) if (!loaded.has(i)) missing.push(i);
  // Fill the player's immediate view first; forward/reverse is a tiebreaker.
  missing.sort((a, b) => Math.abs(a - index) - Math.abs(b - index) ||
    (velocity < 0 ? a - b : b - a));
  // Initial frame and teleports need all visible chunks before rendering.
  // Normal driving creates at most one mesh per frame.
  const walked = previousIndex === null || Math.abs(index - previousIndex) <= 1;
  const build = walked && loaded.has(index) ? missing.slice(0, 1) : missing;
  return { index, first, last, retainFirst, retainLast, build, evict };
}
