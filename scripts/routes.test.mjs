import test from 'node:test'
import assert from 'node:assert/strict'
import {doorOf, planRoute, racks, spots, stationObstacle} from '../src/routes.ts'
import {positions} from '../src/model.ts'

const coordinator = [0, 0, -1.1]
const stations = [coordinator, ...positions]

/** Samples every leg of a route and checks no sample lands inside a desk. */
function assertWalkable(start, route) {
  let at = start
  for (const point of route) {
    for (let step = 0; step <= 40; step++) {
      const x = at[0] + (point[0] - at[0]) * step / 40
      const z = at[1] + (point[1] - at[1]) * step / 40
      for (const rect of stations.map(stationObstacle)) {
        assert.ok(!(x > rect.minX + 1e-3 && x < rect.maxX - 1e-3 && z > rect.minZ + 1e-3 && z < rect.maxZ - 1e-3), `(${x.toFixed(2)}, ${z.toFixed(2)}) is inside a desk`)
      }
      assert.ok(Math.abs(x) <= 6.5 && Math.abs(z) <= 4.9, 'stays on the floor')
    }
    at = point
  }
}

test('every door is outside every desk', () => {
  for (const station of stations) {
    const [x, z] = doorOf(station)
    for (const rect of stations.map(stationObstacle)) assert.ok(x <= rect.minX || x >= rect.maxX || z <= rect.minZ || z >= rect.maxZ)
  }
})

test('routes between every pair of stations avoid desks and end at the door', () => {
  for (const from of stations) for (const to of stations) {
    if (from === to) continue
    const route = planRoute(doorOf(from), doorOf(to), stations)
    assert.deepEqual(route.at(-1), doorOf(to))
    assertWalkable(doorOf(from), route)
  }
})

test('an open path is walked straight', () => {
  // Frontend to Backend along the front of the room: nothing in between.
  assert.equal(planRoute(doorOf(positions[0]), doorOf(positions[1]), stations).length, 1)
})

test('a blocked path turns around the desk in the way', () => {
  // QA sits directly behind Frontend, so walking straight would cross Frontend's desk.
  const route = planRoute(doorOf(positions[2]), doorOf(positions[0]), stations)
  assert.ok(route.length > 1)
})

test('every amenity spot is reachable from every station and back', () => {
  for (const spot of [...spots, racks]) {
    for (const rect of stations.map(stationObstacle)) assert.ok(spot.at[0] <= rect.minX || spot.at[0] >= rect.maxX || spot.at[1] <= rect.minZ || spot.at[1] >= rect.maxZ, `${spot.id} is clear of desks`)
    for (const station of stations) {
      const there = planRoute(doorOf(station), spot.at, stations)
      assert.deepEqual(there.at(-1), spot.at)
      assertWalkable(doorOf(station), there)
      assertWalkable(spot.at, planRoute(spot.at, doorOf(station), stations))
    }
  }
})
