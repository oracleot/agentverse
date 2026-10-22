import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import type { Status } from './model'

type RobotProps = {
  color: string
  status: Status
  motion: boolean
  playing: boolean
  phase: number
}

/** Home spot in front of the desk, in station coordinates. */
const HOME = new THREE.Vector2(0, 0.78)
/** Stroll stops kept on the station platform, clear of the desk and neighbouring stations. */
const STROLL = [[0.85, 1.05], [0.35, 1.55], [-0.5, 1.45], [-0.95, 0.8], [0.1, 1.15]].map(([x, z]) => new THREE.Vector2(x, z))
const WALK_SPEED = 0.55
/** Agents without a task stroll around their station. */
const roams = (status: Status) => status === 'idle' || status === 'cancelled'


export function Robot({ color, status, motion, playing, phase }: RobotProps) {
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const antenna = useRef<THREE.Mesh>(null)
  const root = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const clock = useRef(phase)
  const activity = useRef(phase)
  const stride = useRef(0)
  // Each robot starts its stroll at a different stop and waits a different time.
  const stroll = useRef({ stop: Math.floor(phase * 3) % STROLL.length, wait: 1.5 + (phase % 2.5), heading: 0 })

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05)
    if (motion) clock.current += step
    if (motion && playing) activity.current += step
    const time = clock.current
    const workTime = activity.current
    const working = status === 'working'
    const assigned = status === 'assigned'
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
          } else {
            plan.heading = 0
          }
        }
      }
      root.current.rotation.y = lerpAngle(root.current.rotation.y, plan.heading, motion ? 1 - Math.exp(-step * 7) : 1)
    }
    if (walking) stride.current += step * 9
    const swing = walking ? Math.sin(stride.current) * 0.45 : 0
    legs.current.forEach((leg, index) => { if (leg) leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, index ? -swing : swing, smooth) })
    const bob = walking ? Math.abs(Math.sin(stride.current)) * 0.035 : 0

    if (body.current) {
      body.current.position.y = THREE.MathUtils.lerp(body.current.position.y, breathe + bob + (assigned ? 0.055 : 0), smooth)
      body.current.rotation.y = THREE.MathUtils.lerp(body.current.rotation.y, working ? Math.PI : assigned ? -0.28 : 0, smooth)
      body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, error ? 0.18 : 0, smooth)
    }
    if (head.current) {
      head.current.rotation.z = THREE.MathUtils.lerp(head.current.rotation.z, error ? -0.22 : assigned ? -0.12 : 0, smooth)
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, working ? 0.16 : 0, smooth)
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, motion && !working && !walking ? Math.sin(time * 0.65) * 0.16 : 0, smooth)
    }
    if (leftArm.current && rightArm.current) {
      leftArm.current.rotation.x = THREE.MathUtils.lerp(leftArm.current.rotation.x, working ? -1.1 + typing : 0.08 - swing * 0.7, smooth)
      rightArm.current.rotation.x = THREE.MathUtils.lerp(rightArm.current.rotation.x, working ? -1.1 - typing : 0.08 + swing * 0.7, smooth)
      leftArm.current.rotation.z = THREE.MathUtils.lerp(leftArm.current.rotation.z, assigned ? -0.65 : -0.12, smooth)
      rightArm.current.rotation.z = THREE.MathUtils.lerp(rightArm.current.rotation.z, complete ? 2.45 + (motion ? Math.sin(time * 5) * 0.18 : 0) : 0.12, smooth)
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
      </group>)}
    </group>
  </group>
}

/** Lerp between angles along the shorter way round. */
function lerpAngle(from: number, to: number, amount: number) {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + turn * amount
}
