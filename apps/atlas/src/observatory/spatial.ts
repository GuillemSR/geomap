import type { Box } from './model'

// Bounds are [minX,minY,maxX,maxY] in the projection used by the geometry.
// The grid indexes candidates only. The final hit test always uses the polygon.
export function gridIndex<T extends { box: Box }>(entries: T[]) {
  const buckets = new Map<number, T[]>()
  const columns = Math.max(1, Math.min(96, Math.ceil(Math.sqrt(entries.length / 3))))
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const { box } of entries) {
    minX = Math.min(minX, box[0])
    minY = Math.min(minY, box[1])
    maxX = Math.max(maxX, box[2])
    maxY = Math.max(maxY, box[3])
  }
  const scaleX = columns / (maxX - minX || 1),
    scaleY = columns / (maxY - minY || 1)
  const col = (x: number) => Math.max(0, Math.min(columns - 1, Math.floor((x - minX) * scaleX)))
  const row = (y: number) => Math.max(0, Math.min(columns - 1, Math.floor((y - minY) * scaleY)))
  for (const entry of entries) {
    const [x0, y0, x1, y1] = entry.box
    for (let i = col(x0); i <= col(x1); i++) {
      for (let j = row(y0); j <= row(y1); j++) {
        const key = j * columns + i
        const bucket = buckets.get(key)
        if (bucket) bucket.push(entry)
        else buckets.set(key, [entry])
      }
    }
  }
  return (x: number, y: number): T[] => {
    if (x < minX || x > maxX || y < minY || y > maxY) return []
    return buckets.get(row(y) * columns + col(x)) ?? []
  }
}
