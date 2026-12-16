/** A wide round number is more honest than a precise one. */
export function roundCrowd(n: number): number {
  const step = n < 100 ? 10 : n < 1000 ? 50 : n < 10_000 ? 100 : 500
  return Math.round(n / step) * step
}
