import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Status } from './model'
import { doorOf, planRoute, spots, type Activity, type Point } from './routes'

type RobotProps = {
  color: string
  status: Status
  motion: boolean
  playing: boolean
  phase: number
  visit?: Visit
  origin: [number, number, number]
  floor: Floor
}

/** Shared by every robot in the office: where the stations are and which amenity spots are taken. */
export type Floor = { stations: [number, number, number][]; claims: Map<string, true> }

/** A trip to hand over work or use the server racks: where to stand, in floor coordinates, and optionally how long to stay, which way to face and what to do there. */
export type Visit = { id: string; to: Point; pause?: number; face?: number; activity?: Activity }
type Stop = { x: number; z: number; pause?: number; face?: number; activity?: Activity }

/** Home spot in front of the desk, in station coordinates. */
const HOME = new THREE.Vector2(0, 0.78)
/** Stroll stops kept on the station platform, clear of the desk and neighbouring stations. */
const STROLL = [[0.85, 1.05], [0.35, 1.55], [-0.5, 1.45], [-0.95, 0.8], [0.1, 1.15]].map(([x, z]) => new THREE.Vector2(x, z))
const WALK_SPEED = 0.55
/** Brisk enough that the handover lands while its event is still on screen. */
const VISIT_SPEED = 2.6
/** Seconds a visitor stays at the other desk before walking home. */
const HANDOVER_SECONDS = 1.3
const DOOR = new THREE.Vector2(0, 1.55)
/** Chance an idle robot heads for coffee, the bookshelf or the pod instead of its next stroll stop. */
const OUTING_CHANCE = 0.3
/** Agents without a task stroll around their station. */
const roams = (status: Status) => status === 'idle' || status === 'cancelled'


export function Robot({ color, status, motion, playing, phase, visit, origin, floor }: RobotProps) {
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const antenna = useRef<THREE.Mesh>(null)
  const mug = useRef<THREE.Group>(null)
  const book = useRef<THREE.Group>(null)
  const laptop = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const clock = useRef(phase)
  const activity = useRef(phase)
  const stride = useRef(0)
  // Each robot starts its stroll at a different stop and waits a different time.
  const stroll = useRef({ stop: Math.floor(phase * 3) % STROLL.length, wait: 1.5 + (phase % 2.5), heading: 0, trip: [] as Stop[], outing: null as string | null, activity: undefined as Activity | undefined })

  const local = ([x, z]: Point): Stop => ({ x: x - origin[0], z: z - origin[2] })
  const endOuting = () => {
    const plan = stroll.current
    if (plan.outing) floor.claims.delete(plan.outing)
    plan.outing = null
    plan.activity = undefined
  }
  useEffect(() => endOuting, [])

  // A new handoff sends the robot to the receiver from wherever it is (even mid-way
  // back from an earlier handover), then home again.
  useEffect(() => {
    if (!visit || !motion) return
    endOuting()
    const here = root.current?.position ?? new THREE.Vector3(HOME.x, 0, HOME.y)
    const door = doorOf(origin)
    // At or behind its own desk, a robot leaves through its door first.
    const atDesk = Math.abs(here.x) < 1.33 && here.z < 1.13
    const there = planRoute(atDesk ? door : [here.x + origin[0], here.z + origin[2]], visit.to, floor.stations).map(local)
    there[there.length - 1] = { ...there[there.length - 1], pause: visit.pause ?? HANDOVER_SECONDS, face: visit.face ?? Math.PI, activity: visit.activity }
    stroll.current.trip = [
      ...(atDesk ? [{ x: DOOR.x, z: DOOR.y }] : []),
      ...there,
      ...planRoute(visit.to, door, floor.stations).map(local),
      { x: HOME.x, z: HOME.y, pause: 0.6, face: 0 },
    ]
    stroll.current.wait = 0
  }, [visit?.id])

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05)
    if (motion) clock.current += step
    if (motion && playing) activity.current += step
    const time = clock.current
    const workTime = activity.current
    const away = stroll.current.trip.length > 0
    const doing = stroll.current.wait > 0 ? stroll.current.activity : undefined
    const working = status === 'working' && !away
    const assigned = status === 'assigned' && !away
    const complete = status === 'complete'
    const error = status === 'error'
    const breathe = motion ? Math.sin(time * 2) * 0.018 : 0
    const typing = motion ? Math.sin(workTime * 13) * 0.16 : 0
    const smooth = motion ? 1 - Math.exp(-step * 9) : 1

    let walking = false
    if (root.current) {
      const here = root.current.position
      const plan = stroll.current
      if (!motion) {
        here.set(HOME.x, here.y, HOME.y)
        plan.heading = 0
        plan.trip = []
        endOuting()
      } else if (plan.outing && !roams(status)) {
        // Given work while out: drop everything and head straight back to the desk.
        endOuting()
        plan.trip = [...planRoute([here.x + origin[0], here.z + origin[2]], doorOf(origin), floor.stations).map(local), { x: HOME.x, z: HOME.y, pause: 0.3, face: 0 }]
        plan.wait = 0
      } else if (plan.trip.length) {
        const stop = plan.trip[0]
        if (plan.wait > 0) plan.wait -= step
        else {
          const dx = stop.x - here.x
          const dz = stop.z - here.z
          const distance = Math.hypot(dx, dz)
          if (distance > 0.02) {
            walking = true
            plan.activity = undefined
            const move = Math.min(distance, (plan.outing ? WALK_SPEED * 1.6 : VISIT_SPEED) * step)
            here.x += (dx / distance) * move
            here.z += (dz / distance) * move
            plan.heading = Math.atan2(dx, dz)
          } else {
            plan.trip.shift()
            if (stop.face !== undefined) plan.heading = stop.face
            plan.wait = stop.pause ?? 0
            plan.activity = stop.activity
            // Back home: rest a moment before strolling again.
            if (!plan.trip.length) { plan.wait = 2; if (plan.outing) endOuting() }
          }
        }
      } else {
        const roaming = roams(status)
        if (roaming && plan.wait > 0) plan.wait -= step
        const target = roaming ? (plan.wait > 0 ? null : STROLL[plan.stop]) : HOME
        if (target) {
          const dx = target.x - here.x
          const dz = target.y - here.z
          const distance = Math.hypot(dx, dz)
          if (distance > 0.02) {
            walking = true
            const move = Math.min(distance, (roaming ? WALK_SPEED : WALK_SPEED * 2) * step)
            here.x += (dx / distance) * move
            here.z += (dz / distance) * move
            plan.heading = Math.atan2(dx, dz)
          } else if (roaming) {
            plan.stop = (plan.stop + 1 + Math.floor(time * 7) % 2) % STROLL.length
            plan.wait = 1.8 + (time * 1.3) % 2.4
            const free = spots.filter(spot => !floor.claims.has(spot.id))
            if (free.length && Math.random() < OUTING_CHANCE) {
              const spot = free[Math.floor(Math.random() * free.length)]
              floor.claims.set(spot.id, true)
              plan.outing = spot.id
              const door = doorOf(origin)
              const there = planRoute(door, spot.at, floor.stations).map(local)
              const back = planRoute(spot.at, door, floor.stations).map(local)
              there[there.length - 1] = { ...there[there.length - 1], pause: 8 + Math.random() * 7, face: spot.face, activity: spot.activity }
              plan.trip = [{ x: DOOR.x, z: DOOR.y }, ...there, ...back, { x: HOME.x, z: HOME.y, pause: 0.6, face: 0 }]
            }
          } else {
            plan.heading = 0
          }
        }
      }
      root.current.rotation.y = lerpAngle(root.current.rotation.y, plan.heading, motion ? 1 - Math.exp(-step * 7) : 1)
    }
    if (walking) stride.current += step * 9
    const swing = walking ? Math.sin(stride.current) * 0.45 : 0
    const seated = doing === 'laptop'
    if (root.current) root.current.position.y = THREE.MathUtils.lerp(root.current.position.y, seated ? -0.18 : 0.08, smooth)
    legs.current.forEach((leg, index) => { if (leg) leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, seated ? -1.45 : index ? -swing : swing, smooth) })
    if (mug.current) mug.current.visible = doing === 'coffee'
    if (book.current) book.current.visible = doing === 'read'
    if (laptop.current) laptop.current.visible = seated
    const bob = walking ? Math.abs(Math.sin(stride.current)) * 0.035 : 0

    if (body.current) {
      body.current.position.y = THREE.MathUtils.lerp(body.current.position.y, breathe + bob + (assigned ? 0.055 : 0), smooth)
      body.current.rotation.y = THREE.MathUtils.lerp(body.current.rotation.y, working ? Math.PI : assigned ? -0.28 : 0, smooth)
      body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, error ? 0.18 : 0, smooth)
    }
    if (head.current) {
      head.current.rotation.z = THREE.MathUtils.lerp(head.current.rotation.z, error ? -0.22 : assigned ? -0.12 : 0, smooth)
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, working ? 0.16 : doing === 'read' || seated ? 0.24 : 0, smooth)
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, motion && !working && !walking && !doing ? Math.sin(time * 0.65) * 0.16 : 0, smooth)
    }
    if (leftArm.current && rightArm.current) {
      // Idle poses: a slow sip, holding a book open, or tapping on a laptop.
      const sip = Math.sin(time * 1.1) * 0.3
      const tap = Math.sin(time * 11) * 0.08
      const left = working ? -1.1 + typing : doing === 'read' ? -1.2 : seated ? -0.75 + tap : 0.08 - swing * 0.7
      const right = working ? -1.1 - typing : doing === 'coffee' ? -1.95 + sip : doing === 'read' ? -1.2 : seated ? -0.75 - tap : 0.08 + swing * 0.7
      leftArm.current.rotation.x = THREE.MathUtils.lerp(leftArm.current.rotation.x, left, smooth)
      rightArm.current.rotation.x = THREE.MathUtils.lerp(rightArm.current.rotation.x, right, smooth)
      leftArm.current.rotation.z = THREE.MathUtils.lerp(leftArm.current.rotation.z, assigned ? -0.65 : doing === 'read' ? 0.3 : -0.12, smooth)
      rightArm.current.rotation.z = THREE.MathUtils.lerp(rightArm.current.rotation.z, complete && !away ? 2.45 + (motion ? Math.sin(time * 5) * 0.18 : 0) : doing === 'read' ? -0.3 : doing === 'coffee' ? -0.35 : 0.12, smooth)
    }
    if (eyes.current) {
      const blink = motion && time % 4.8 > 4.63 ? 0.12 : 1
      eyes.current.scale.y = THREE.MathUtils.lerp(eyes.current.scale.y, error ? 0.4 : blink, smooth)
    }
    if (antenna.current) {
      const material = antenna.current.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = assigned && motion ? 1.5 + Math.sin(time * 6) : working ? 1.8 : 0.6
    }
  })

  return <group ref={root} position={[HOME.x, 0.08, HOME.y]}>
    {[-0.2, 0.2].map((offset, index) => <group key={offset} ref={leg => { legs.current[index] = leg }} position={[offset, 0.45, 0]}>
      <mesh position={[0, -0.14, 0]} castShadow><capsuleGeometry args={[0.09, 0.19, 4, 12]} /><meshStandardMaterial color="#718698" metalness={0.65} roughness={0.35} /></mesh>
      <RoundedBox args={[0.27, 0.16, 0.37]} radius={0.06} position={[0, -0.29, 0.045]} castShadow><meshStandardMaterial color="#e9e6df" roughness={0.3} metalness={0.2} /></RoundedBox>
    </group>)}
    <group ref={body}>
      <RoundedBox args={[0.61, 0.62, 0.43]} radius={0.17} position={[0, 0.77, 0]} castShadow><meshStandardMaterial color="#e6e7e1" metalness={0.25} roughness={0.28} /></RoundedBox>
      <RoundedBox args={[0.32, 0.21, 0.025]} radius={0.05} position={[0, 0.8, 0.224]}><meshStandardMaterial color="#263c46" roughness={0.4} /></RoundedBox>
      <mesh position={[0, 0.8, 0.242]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.06, 0.015, 8, 20]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={1} /></mesh>
      <mesh position={[0, 1.12, 0]}><cylinderGeometry args={[0.12, 0.12, 0.16, 12]} /><meshStandardMaterial color="#637f8e" metalness={0.7} roughness={0.3} /></mesh>
      <group ref={head} position={[0, 1.37, 0]}>
        <RoundedBox args={[0.8, 0.5, 0.57]} radius={0.18} castShadow><meshStandardMaterial color="#f2efe5" metalness={0.2} roughness={0.25} /></RoundedBox>
        <RoundedBox args={[0.66, 0.31, 0.055]} radius={0.11} position={[0, 0, 0.28]}><meshStandardMaterial color="#0b202b" metalness={0.3} roughness={0.22} /></RoundedBox>
        <group ref={eyes} position={[0, 0.025, 0.315]}>
          {[-0.15, 0.15].map(offset => <mesh key={offset} position={[offset, 0, 0]}><capsuleGeometry args={[0.035, 0.055, 4, 10]} /><meshBasicMaterial color={status === 'error' ? '#ff867d' : color} /></mesh>)}
        </group>
        <mesh position={[0, -0.075, 0.318]}><boxGeometry args={[status === 'complete' ? 0.15 : 0.09, 0.015, 0.01]} /><meshBasicMaterial color={color} /></mesh>
        {[-0.43, 0.43].map(offset => <mesh key={offset} position={[offset, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.095, 0.095, 0.09, 16]} /><meshStandardMaterial color={color} metalness={0.5} roughness={0.3} /></mesh>)}
        <mesh position={[0, 0.33, 0]}><cylinderGeometry args={[0.022, 0.022, 0.2, 8]} /><meshStandardMaterial color="#8aa0a8" metalness={0.65} roughness={0.3} /></mesh>
        <mesh ref={antenna} position={[0, 0.46, 0]}><sphereGeometry args={[0.065, 12, 12]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} /></mesh>
      </group>
      {([-1, 1] as const).map(side => <group key={side} ref={side === -1 ? leftArm : rightArm} position={[side * 0.38, 0.97, 0]}>
        <mesh><sphereGeometry args={[0.105, 12, 12]} /><meshStandardMaterial color="#637f8e" metalness={0.65} roughness={0.3} /></mesh>
        <RoundedBox args={[0.17, 0.3, 0.2]} radius={0.07} position={[0, -0.18, 0]} castShadow><meshStandardMaterial color="#e6e7e1" metalness={0.25} roughness={0.3} /></RoundedBox>
        <mesh position={[0, -0.39, 0]} castShadow><sphereGeometry args={[0.11, 12, 12]} /><meshStandardMaterial color={color} metalness={0.3} roughness={0.4} /></mesh>
        {side === 1 && <group ref={mug} position={[-0.06, -0.47, 0.06]} rotation={[1.6, 0, 0]} visible={false}>
          <mesh><cylinderGeometry args={[0.065, 0.055, 0.13, 12]} /><meshStandardMaterial color="#f2efe5" roughness={0.4} /></mesh>
          <mesh position={[0, 0.062, 0]}><cylinderGeometry args={[0.055, 0.055, 0.005, 12]} /><meshStandardMaterial color="#4a2e20" /></mesh>
        </group>}
      </group>)}
      <group ref={book} position={[0, 0.72, 0.42]} rotation={[-0.55, 0, 0]} visible={false}>
        {[-1, 1].map(side => <mesh key={side} position={[side * 0.1, 0, 0]} rotation={[0, side * -0.3, 0]}><boxGeometry args={[0.2, 0.27, 0.02]} /><meshStandardMaterial color={side < 0 ? '#5d8fb0' : '#f4f1ea'} roughness={0.7} /></mesh>)}
      </group>
    </group>
    <group ref={laptop} position={[0, 0.6, 0.38]} visible={false}>
      <mesh><boxGeometry args={[0.44, 0.025, 0.3]} /><meshStandardMaterial color="#9aa7ad" metalness={0.7} roughness={0.3} /></mesh>
      <group position={[0, 0.01, 0.15]} rotation={[0.35, 0, 0]}>
        <mesh position={[0, 0.15, 0]}><boxGeometry args={[0.44, 0.3, 0.015]} /><meshStandardMaterial color="#9aa7ad" metalness={0.7} roughness={0.3} /></mesh>
        <mesh position={[0, 0.15, -0.009]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.39, 0.25]} /><meshBasicMaterial color={color} transparent opacity={0.85} /></mesh>
      </group>
    </group>
  </group>
}

/** Lerp between angles along the shorter way round. */
function lerpAngle(from: number, to: number, amount: number) {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + turn * amount
}
