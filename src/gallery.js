// Restorations are derived from Journey progress. Coordinates belong to the
// cabinet, so they survive tier upgrades and different board sizes.
const exhibits = [
  { id: 'lantern', chain: 'tools', tier: 2, unlock: 1, upgrade: 10, x: 20, y: 40 },
  { id: 'fern', chain: 'flora', tier: 1, unlock: 5, upgrade: 20, x: 75, y: 35 },
  { id: 'fossil', chain: 'curios', tier: 1, unlock: 10, upgrade: 0, x: 48, y: 72 },
  { id: 'idol', chain: 'relics', tier: 3, unlock: 15, upgrade: 30, x: 50, y: 28 },
  { id: 'orchid', chain: 'flora', tier: 3, unlock: 20, upgrade: 0, x: 14, y: 80 },
  { id: 'atlas', chain: 'tools', tier: 4, unlock: 25, upgrade: 0, x: 78, y: 78 },
  { id: 'crown', chain: 'relics', tier: 5, unlock: 30, upgrade: 0, x: 33, y: 57 },
  { id: 'star-seed', chain: 'curios', tier: 5, unlock: 35, upgrade: 0, x: 65, y: 56 },
];

/** @typedef {{ x: number, y: number, edited: number }} Placement */
/** @typedef {Record<string, Placement>} GalleryLayout */

/** @param {unknown} value */
export function galleryLayout(value) {
  /** @type {GalleryLayout} */
  const result = {};
  if (!value || typeof value !== 'object') return result;
  for (const { id } of exhibits) {
    const candidate = Object.hasOwn(value, id) ? value[id] : null;
    if (candidate && [candidate.x, candidate.y].every((axis) => Number.isInteger(axis) && axis >= 0 && axis <= 100)
      && Number.isSafeInteger(candidate.edited) && candidate.edited >= 0) {
      result[id] = { x: candidate.x, y: candidate.y, edited: candidate.edited };
    }
  }
  return result;
}

/** @param {number} stages @param {GalleryLayout} layout */
export function galleryItems(stages, layout) {
  return exhibits.filter((item) => stages >= item.unlock).map((item) => {
    const upgraded = item.upgrade > 0 && stages >= item.upgrade;
    const { x, y } = layout[item.id] ?? item;
    return { id: item.id, chain: item.chain, tier: item.tier + Number(upgraded), upgraded, x, y };
  });
}

/** @param {GalleryLayout} layout @param {number} stages @param {string} id
 * @param {number} x @param {number} y @param {number} timestamp */
export function placeExhibit(layout, stages, id, x, y, timestamp) {
  const exhibit = galleryItems(stages, layout).find((item) => item.id === id);
  if (!exhibit || ![x, y].every(Number.isFinite)) return null;
  const coordinate = (axis) => Math.round(Math.max(0, Math.min(100, axis)));
  const cx = coordinate(x), cy = coordinate(y);
  if (exhibit.x === cx && exhibit.y === cy) return null;
  return { ...layout, [id]: { x: cx, y: cy, edited: Math.max(timestamp, (layout[id]?.edited ?? 0) + 1) } };
}

/** @param {unknown} remoteValue @param {unknown} localValue */
export function mergeGallery(remoteValue, localValue) {
  const remote = galleryLayout(remoteValue);
  for (const [id, local] of Object.entries(galleryLayout(localValue))) {
    if (!remote[id] || local.edited >= remote[id].edited) remote[id] = local;
  }
  return remote;
}
