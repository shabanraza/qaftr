export type Point = { x: number; y: number }

const n = (value: number) => Math.round(value * 10) / 10

/**
 * A line that looks drawn by hand, with a loose two-stroke arrow head at `to`.
 * `bend` is how far it bows sideways, as a share of its length; the sign picks
 * the side. Two unequal control points keep it from being a perfect arc.
 */
export function sketchLine(from: Point, to: Point, bend: number): { path: string; head: string } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const c1 = { x: from.x + dx * 0.3 - dy * bend * 1.25, y: from.y + dy * 0.3 + dx * bend * 1.25 }
  const c2 = { x: from.x + dx * 0.74 - dy * bend * 0.8, y: from.y + dy * 0.74 + dx * bend * 0.8 }
  // The head follows the direction the line arrives in.
  const angle = Math.atan2(to.y - c2.y, to.x - c2.x)
  const barb = (turn: number, size: number) =>
    `${n(to.x - Math.cos(angle + turn) * size)} ${n(to.y - Math.sin(angle + turn) * size)}`
  return {
    path: `M${n(from.x)} ${n(from.y)} C${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(to.x)} ${n(to.y)}`,
    head: `M${barb(0.55, 10)} L${n(to.x)} ${n(to.y)} L${barb(-0.42, 11.5)}`,
  }
}

/** A loose ring around a box: starts and ends apart, as a pen would. */
export function sketchRing({ x, y, width, height }: { x: number; y: number; width: number; height: number }): string {
  const l = x - 7
  const r = x + width + 7
  const t = y - 5
  const b = y + height + 5
  const cx = x + width / 2
  const cy = y + height / 2
  return [
    `M${n(cx - width * 0.2)} ${n(t + 1)}`,
    `C${n(r - 4)} ${n(t - 3)} ${n(r + 4)} ${n(t + 6)} ${n(r)} ${n(cy + 1)}`,
    `C${n(r - 3)} ${n(b + 3)} ${n(cx + 6)} ${n(b + 2)} ${n(cx - 4)} ${n(b)}`,
    `C${n(l + 2)} ${n(b)} ${n(l - 4)} ${n(cy + 5)} ${n(l + 1)} ${n(cy - 2)}`,
    `C${n(l + 5)} ${n(t - 1)} ${n(cx - 6)} ${n(t - 3)} ${n(cx + width * 0.18)} ${n(t - 2)}`,
  ].join(' ')
}
