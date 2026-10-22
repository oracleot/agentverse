/**
 * Walking routes across the studio floor, in world x/z coordinates.
 * Desks (and the furniture by the walls) are blocked rectangles; a route runs
 * from one station's door to another's, turning only at the corners of those
 * rectangles, so robots walk around desks instead of through them.
 */
export type Point = [number, number]
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number }

/** Clearance around a desk for the robot's body. */
const BODY = 0.35
/** Where a robot stands to talk to a station's occupant, in front of its home spot. */
const DOOR_OFFSET = 1.55
const FLOOR = { x: 6.5, z: 4.9 }
const furniture: Rect[] = [
  { minX: -6.6, maxX: -5.7, minZ: 3.45, maxZ: 4.35 }, // plant, front left
  { minX: 5.6, maxX: 6.7, minZ: -4.25, maxZ: -3.15 }, // plant, back right
  { minX: -5.75, maxX: -4.85, minZ: -4.55, maxZ: -3.65 }, // small plant, back left
  { minX: 2.8, maxX: 5.65, minZ: -5, maxZ: -3.7 }, // server racks
  { minX: -0.75, maxX: 3.1, minZ: -4.95, maxZ: -3.0 }, // task board, angled towards the camera beside the servers
  { minX: -4.4, maxX: -2.2, minZ: -5, maxZ: -4.4 }, // bookshelf
  { minX: -6.7, maxX: -5.8, minZ: 1.3, maxZ: 3.2 }, // coffee bar
  { minX: 5.05, maxX: 6.7, minZ: 2.7, maxZ: 3.25 }, // lounge pod shell
]

/** Floor layout shared by the furniture and the routes that lead to it. */
export const layout = {
  board: { x: 1.2, z: -4.0, turn: 0.45 },
  shelf: { x: -3.3, z: -4.75 },
  coffee: { x: -6.25, z: 2.25 },
  pod: { x: 5.6, z: 3.95 },
}

export type Activity = 'coffee' | 'read' | 'laptop'
/** Places idle robots wander off to. Each spot holds one robot; `face` is the heading while there. */
export type Spot = { id: string; at: Point; face: number; activity: Activity }
export const spots: Spot[] = [
  { id: 'coffee-1', at: [-5.4, 1.85], face: -Math.PI / 2, activity: 'coffee' },
  { id: 'coffee-2', at: [-5.4, 2.65], face: -Math.PI / 2, activity: 'coffee' },
  { id: 'books', at: [-3.3, -4.0], face: Math.PI, activity: 'read' },
  { id: 'pod', at: [5.55, 3.9], face: -Math.PI / 4, activity: 'laptop' },
]

/** Where a specialist stands at the server racks while it runs a tool. Not an idle outing spot. */
export const racks: Spot = { id: 'racks', at: [4.9, -3.4], face: Math.PI, activity: 'laptop' }

/** The spot in front of a station where visitors stand. */
export const doorOf = ([x, , z]: [number, number, number]): Point => [x, z + DOOR_OFFSET]

/** Blocked area of each station: desk, chair space and the robot standing at it. */
export const stationObstacle = ([x, , z]: [number, number, number]): Rect =>
  ({ minX: x - 0.98 - BODY, maxX: x + 0.98 + BODY, minZ: z - 0.74 - BODY, maxZ: z + 0.78 + BODY })

/** True when the segment a→b passes through the inside of the rectangle (touching an edge is fine). */
function crosses(a: Point, b: Point, rect: Rect) {
  let enter = 0
  let exit = 1
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  for (const [delta, low, high] of [[dx, rect.minX - a[0], rect.maxX - a[0]], [dz, rect.minZ - a[1], rect.maxZ - a[1]]]) {
    if (Math.abs(delta) < 1e-9) {
      if (low >= 0 || high <= 0) return false
      continue
    }
    const t1 = low / delta
    const t2 = high / delta
    enter = Math.max(enter, Math.min(t1, t2))
    exit = Math.min(exit, Math.max(t1, t2))
    if (enter >= exit - 1e-6) return false
  }
  return true
}

const clear = (a: Point, b: Point, blocked: Rect[]) => blocked.every(rect => !crosses(a, b, rect))
const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

/**
 * Shortest route from one point to another that avoids every station and the
 * fixed furniture. Returns the points to walk through, ending at `to`
 * (the start is not included). Falls back to walking straight if boxed in.
 */
export function planRoute(from: Point, to: Point, stations: [number, number, number][]): Point[] {
  const blocked = [...stations.map(stationObstacle), ...furniture]
  const corners = blocked.flatMap(rect => [[rect.minX - 0.05, rect.minZ - 0.05], [rect.maxX + 0.05, rect.minZ - 0.05], [rect.minX - 0.05, rect.maxZ + 0.05], [rect.maxX + 0.05, rect.maxZ + 0.05]] as Point[])
    .filter(([x, z]) => Math.abs(x) <= FLOOR.x && Math.abs(z) <= FLOOR.z && blocked.every(rect => x <= rect.minX || x >= rect.maxX || z <= rect.minZ || z >= rect.maxZ))
  const nodes: Point[] = [from, to, ...corners]
  const cost = nodes.map(() => Infinity)
  const previous = nodes.map(() => -1)
  const done = nodes.map(() => false)
  cost[0] = 0
  for (;;) {
    let current = -1
    nodes.forEach((_, index) => { if (!done[index] && cost[index] < Infinity && (current < 0 || cost[index] < cost[current])) current = index })
    if (current < 0 || current === 1) break
    done[current] = true
    nodes.forEach((node, index) => {
      if (done[index]) return
      const next = cost[current] + distance(nodes[current], node)
      if (next < cost[index] && clear(nodes[current], node, blocked)) { cost[index] = next; previous[index] = current }
    })
  }
  if (previous[1] < 0) return [to]
  const route: Point[] = []
  for (let index = 1; index > 0; index = previous[index]) route.unshift(nodes[index])
  return route
}
