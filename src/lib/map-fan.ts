/**
 * Where a cluster's homes go when zooming in can't part them (many homes of one building, or two at one point): around it,
 * on the screen's own scale. Pure, so `npm run test:homes` runs it in Node.
 */

/**
 * A price pin's own room with a finger's gap: columns as wide as the longest price in each language ("$1,250" is 77 pixels,
 * "1,250 دولار" 109), and rows turned half a pin from each other.
 */
export const PIN_ROOM = { en: 86, ar: 118 } as const;
const ROW = 42;
/** Clear of the cluster's own circle. */
const NEAREST = 80;

/** Each home's place around the cluster, in pixels, nearest first: no pin over another, nor over the cluster. */
export function fanOffsets(count: number, column: number): [number, number][] {
  const places: [number, number][] = [];
  const reach = Math.ceil(Math.sqrt(count)) + 3;
  for (let row = -reach; row <= reach; row += 1) {
    for (let place = -reach; place <= reach; place += 1) {
      const x = (place + (row % 2 ? 0.5 : 0)) * column;
      const y = row * ROW;
      if (Math.hypot(x, y) >= NEAREST) places.push([x, y]);
    }
  }
  const far = ([x, y]: [number, number]) => Math.hypot(x, y * 1.2);
  return places.sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0]).slice(0, count);
}

/** The place on the map that many pixels from another at a zoom (Web Mercator, 512-pixel tiles, as both map libraries). */
export function offsetPlace([lng, lat]: [number, number], [dx, dy]: [number, number], zoom: number): [number, number] {
  const world = 512 * 2 ** zoom;
  const y = 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI) + dy / world;
  return [lng + (dx / world) * 360, (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 360) / Math.PI - 90];
}
