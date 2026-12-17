import { metresBetween } from '../dedupe/dedupe.ts'

type Point = { lat: number; lng: number }
/** A point needs this many around it, itself included, to extend its group. */
const DENSE = 4

/** Groups of points close to each other (DBSCAN). Isolated points are in no group. */
export function clusters<T extends Point>(points: T[], metres: number): T[][] {
  const near = points.map((p) => points.filter((q) => metresBetween(p, q) < metres))
  const isDense = (p: T) => (near[points.indexOf(p)]?.length ?? 0) >= DENSE
  const done = new Set<T>()
  return points.flatMap((start) => {
    if (done.has(start) || !isDense(start)) return []
    const group = new Set([start])
    for (const p of group) if (isDense(p)) for (const q of near[points.indexOf(p)] ?? []) if (!done.has(q)) group.add(q)
    for (const p of group) done.add(p)
    return [[...group]]
  })
}
