import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, Line, OrbitControls, OrthographicCamera, RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState, type ComponentRef, type CSSProperties, type RefObject } from 'react'
import * as THREE from 'three'
import type { Agent, RunEvent, Status, Task } from './model'
import { positions } from './model'
import { Robot, type Floor, type Visit } from './Robot'
import { Bookshelf, CoffeeBar, LoungePod, TaskBoard, type BoardCard } from './Amenities'
import { doorOf, racks } from './routes'
import { OfficeEnvironment, studioThemes, type StudioTheme } from './OfficeEnvironment'

const stateColors: Record<Status, string> = { idle: '#91a9b5', assigned: '#f4c97d', working: '#77ebca', complete: '#a6caff', error: '#ff867d', cancelled: '#c2b7a9' }
const coordinatorPosition: [number, number, number] = [0, 0, -1.1]
const packetUp = new THREE.Vector3(0, 1, 0)

function Desk({ color, status }: { color: string; status: Status }) {
  return <group>
    <RoundedBox args={[1.95, 0.13, 1.05]} radius={0.06} position={[0, 0.77, -0.22]} castShadow receiveShadow><meshStandardMaterial color="#b3a58b" roughness={0.62} /></RoundedBox>
    {[-0.76, 0.76].map(offset => <mesh key={offset} position={[offset, 0.37, -0.26]} castShadow><boxGeometry args={[0.09, 0.74, 0.66]} /><meshStandardMaterial color="#273c44" metalness={0.6} roughness={0.4} /></mesh>)}
    <mesh position={[0, 0.89, -0.45]}><cylinderGeometry args={[0.04, 0.04, 0.27, 12]} /><meshStandardMaterial color="#243b44" metalness={0.6} roughness={0.35} /></mesh>
    <RoundedBox args={[0.9, 0.57, 0.075]} radius={0.045} position={[0, 1.17, -0.48]} castShadow><meshStandardMaterial color="#122c38" metalness={0.4} roughness={0.3} /></RoundedBox>
    <mesh position={[0, 1.17, -0.438]}><planeGeometry args={[0.79, 0.46]} /><meshBasicMaterial color="#183b47" /></mesh>
    {[0, 1, 2, 3].map(index => <mesh key={index} position={[-0.11 + (index % 2) * 0.07, 1.32 - index * 0.095, -0.433]}><planeGeometry args={[0.39 - (index % 3) * 0.08, 0.022]} /><meshBasicMaterial color={color} transparent opacity={status === 'working' ? 0.95 : 0.42} /></mesh>)}
    <mesh position={[0.28, 1.18, -0.43]}><planeGeometry args={[0.035, 0.29]} /><meshBasicMaterial color={stateColors[status]} /></mesh>
    <RoundedBox args={[0.63, 0.035, 0.22]} radius={0.015} position={[0, 0.86, 0.06]}><meshStandardMaterial color="#29444e" roughness={0.7} /></RoundedBox>
    {[-0.21, -0.07, 0.07, 0.21].map(offset => <mesh key={offset} position={[offset, 0.88, 0.06]}><boxGeometry args={[0.08, 0.005, 0.12]} /><meshStandardMaterial color="#a6b9b8" /></mesh>)}
    <mesh position={[0.7, 0.94, -0.22]} castShadow><cylinderGeometry args={[0.09, 0.075, 0.22, 12]} /><meshStandardMaterial color={color} roughness={0.4} /></mesh>
    <mesh position={[0, 0.71, 0.31]}><boxGeometry args={[1.5, 0.025, 0.018]} /><meshBasicMaterial color={color} /></mesh>
  </group>
}

type StationProps = {
  id: string
  name: string
  color: string
  position: [number, number, number]
  status: Status
  selected: boolean
  motion: boolean
  playing: boolean
  phase: number
  visit?: Visit
  floor: Floor
  labels: RefObject<HTMLDivElement>
  onSelect: (id: string) => void
}

function Station({ id, name, color, position, status, selected, motion, playing, phase, visit, floor, labels, onSelect }: StationProps) {
  const [hovered, setHovered] = useState(false)
  return <group position={position} onClick={event => { event.stopPropagation(); onSelect(id) }} onPointerOver={event => { event.stopPropagation(); setHovered(true) }} onPointerOut={() => setHovered(false)}>
    <mesh position={[0, 0.005, 0.4]} receiveShadow><cylinderGeometry args={[1.37, 1.4, 0.06, 48]} /><meshStandardMaterial color={selected ? '#486468' : '#3b5057'} roughness={0.8} /></mesh>
    <mesh position={[0, 0.04, 0.4]} rotation={[-Math.PI / 2, 0, 0]}><torusGeometry args={[1.34, selected || hovered ? 0.026 : 0.012, 6, 64]} /><meshBasicMaterial color={selected || hovered ? color : '#688284'} transparent opacity={selected || hovered ? 0.9 : 0.35} /></mesh>
    <Desk color={color} status={status} />
    <Robot color={color} status={status} motion={motion} playing={playing} phase={phase} visit={visit} origin={position} floor={floor} />
    <Html portal={labels} position={[0, id === 'orchestrator' ? 2.45 : 2.25, 0.45]} center zIndexRange={[20, 0]}>
      <button className={`station-label ${selected ? 'selected' : ''}`} style={{ '--station-color': color } as CSSProperties} onClick={event => { event.stopPropagation(); onSelect(id) }} aria-label={`Inspect ${name}, ${status}`} aria-pressed={selected}>
        <span className="station-name">{id === 'orchestrator' && <span className="coordinator-star">✳</span>}{name}</span>
        <span className="station-state"><i style={{ background: stateColors[status] }} />{status}</span>
      </button>
    </Html>
  </group>
}

/** Seconds a handoff packet takes to travel, and how long it stays at its destination before fading. */
const TRAVEL_SECONDS = 2.6
const LINGER_SECONDS = 1.4
const handoffColor = (event: RunEvent) => event.kind === 'result' ? '#f4cb89' : event.kind === 'delegate' ? '#8df3d6' : '#c2b0ff'
const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

function Handoff({ event, agents, motion, born, current }: { event: RunEvent; agents: Agent[]; motion: boolean; born: number; current: boolean }) {
  const packet = useRef<THREE.Group>(null)
  const line = useRef<{ material?: { opacity: number } } | null>(null)
  const tangent = useRef(new THREE.Vector3())
  const color = handoffColor(event)
  const curve = useMemo(() => {
    const locate = (id?: string) => id === 'orchestrator' ? coordinatorPosition : positions[agents.findIndex(agent => agent.id === id)] || coordinatorPosition
    const from = locate(event.from)
    const to = locate(event.to)
    const start = new THREE.Vector3(from[0], 1.8, from[2] + 0.4)
    const end = new THREE.Vector3(to[0], 1.8, to[2] + 0.4)
    return new THREE.QuadraticBezierCurve3(start, new THREE.Vector3((start.x + end.x) / 2, 3.5, (start.z + end.z) / 2), end)
  }, [event.from, event.to, agents])
  const points = useMemo(() => curve.getPoints(48), [curve])

  useFrame(() => {
    const age = (performance.now() - born) / 1000
    const fraction = motion ? ease(Math.min(1, age / TRAVEL_SECONDS)) : 0.5
    // Earlier handoffs fade once they have arrived; the selected event's handoff stays.
    const fade = motion && !current ? Math.max(0, 1 - Math.max(0, age - TRAVEL_SECONDS) / LINGER_SECONDS) : 1
    if (packet.current) {
      curve.getPoint(fraction, packet.current.position)
      packet.current.quaternion.setFromUnitVectors(packetUp, curve.getTangent(Math.min(fraction, 0.999), tangent.current).normalize())
      packet.current.scale.setScalar(Math.max(0.001, fade))
    }
    if (line.current?.material) line.current.material.opacity = 0.7 * fade
  })

  return <group>
    <Line ref={line as never} points={points} color={color} lineWidth={2} transparent opacity={0.7} />
    <group ref={packet}>
      <mesh><coneGeometry args={[0.1, 0.28, 5]} /><meshBasicMaterial color={color} /></mesh>
      <mesh position={[0, -0.18, 0]}><sphereGeometry args={[0.055, 10, 10]} /><meshBasicMaterial color={color} /></mesh>
    </group>
  </group>
}

type Flight = { event: RunEvent; born: number }

/**
 * Keeps recent handoffs on screen so each packet completes its journey even when
 * the next event arrives quickly (fast playback or a live trace).
 */
function useFlights(event: RunEvent | undefined) {
  const [flights, setFlights] = useState<Flight[]>([])
  const lifetime = (TRAVEL_SECONDS + LINGER_SECONDS) * 1000
  useEffect(() => {
    if (!event) { setFlights([]); return }
    if (!event.from || !event.to || event.from === event.to) return
    const now = performance.now()
    setFlights(list => [...list.filter(item => item.event.id !== event.id && now - item.born < lifetime), { event, born: now }])
  }, [event?.id])
  useEffect(() => {
    if (!flights.length) return
    const timer = window.setInterval(() => {
      const now = performance.now()
      setFlights(list => {
        const kept = list.filter(item => item.event.id === event?.id || now - item.born < lifetime)
        return kept.length === list.length ? list : kept
      })
    }, 300)
    return () => window.clearInterval(timer)
  }, [flights.length, event?.id])
  return flights
}

/** Seconds a specialist spends at the server racks for one tool call. */
const TOOL_SECONDS = 2.4

/**
 * When a specialist hands work back to the orchestrator or on to a peer,
 * it walks over to deliver it; when it runs a tool, it walks to the server racks.
 * Returns that trip, in the sender's own station coordinates.
 */
function useVisit(event: RunEvent | undefined, agents: Agent[]) {
  return useMemo(() => {
    if (event?.kind === 'tool' && event.to && agents.some(agent => agent.id === event.to)) return { sender: event.to, visit: { id: event.id, to: racks.at, face: racks.face, pause: TOOL_SECONDS, activity: racks.activity } }
    if (!event?.from || !event.to || event.from === event.to || event.from === 'orchestrator') return undefined
    const place = (id: string) => id === 'orchestrator' ? coordinatorPosition : positions[agents.findIndex(agent => agent.id === id)]
    const from = place(event.from)
    const to = place(event.to)
    if (!from || !to) return undefined
    return { sender: event.from, visit: { id: event.id, to: doorOf(to) } }
  }, [event?.id, agents])
}

function CameraRig({ reset }: { reset: number }) {
  const { size, camera } = useThree()
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const zoom = Math.min(size.width / 18.5, size.height / 12.5)

  useEffect(() => {
    camera.position.set(13, 13, 15)
    if (camera instanceof THREE.OrthographicCamera) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    controls.current?.target.set(0, 0.6, 0)
    controls.current?.update()
  }, [reset, zoom, camera])

  return <>
    <OrthographicCamera makeDefault position={[13, 13, 15]} zoom={zoom} near={0.1} far={100} />
    <OrbitControls ref={controls} enablePan={false} enableDamping={false} target={[0, 0.6, 0]} minZoom={zoom * 0.7} maxZoom={zoom * 2.4} minPolarAngle={0.55} maxPolarAngle={1.2} minAzimuthAngle={0.2} maxAzimuthAngle={1.35} />
  </>
}

type OfficeProps = {
  agents: Agent[]
  status: Record<string, Status>
  selected: string
  onSelect: (id: string) => void
  event?: RunEvent
  playing: boolean
  motion: boolean
  theme: StudioTheme
  cameraReset: number
  tasks: Task[]
  orchestratorName: string
}

export function Office({ agents, status, selected, onSelect, event, playing, motion, theme, cameraReset, tasks, orchestratorName }: OfficeProps) {
  const colors = studioThemes[theme]
  const flights = useFlights(event)
  const trip = useVisit(event, agents)
  // One stable layer for the robots' labels. Without it, drei's Html attaches the first
  // label before the canvas connects its events, then loses it when the target changes.
  const labels = useRef<HTMLDivElement>(null!)
  const [floor] = useState<Floor>(() => ({ stations: [], claims: new Map() }))
  floor.stations = [coordinatorPosition, ...agents.map((_, index) => positions[index])]
  const cards = useMemo<BoardCard[]>(() => tasks.map(task => {
    const agent = agents.find(item => item.id === task.owner)
    return { ...task, name: agent?.name || task.owner, color: agent?.color || '#c2b0ff' }
  }), [tasks, agents])
  const staticHandoff = !motion && event?.from && event.to && event.from !== event.to ? event : undefined
  return <div className="office-stage"><Canvas shadows frameloop={motion ? 'always' : 'demand'} dpr={[1, 1.6]} gl={{ antialias: true }} aria-label="Interactive 3D agent studio. Select an agent using its label or the team navigation.">
    <color attach="background" args={[colors.background]} />
    <CameraRig reset={cameraReset} />
    <ambientLight intensity={0.8} />
    <hemisphereLight args={[colors.light, '#344c46', 1.5]} />
    <directionalLight position={[-3, 10, 5]} intensity={colors.intensity} color={colors.light} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-normalBias={0.04} />
    <pointLight position={[0, 4, -3.5]} intensity={18} distance={12} color="#ffcc8b" />
    <pointLight position={[5, 3, 3]} intensity={9} distance={10} color="#8de3d3" />
    <OfficeEnvironment theme={theme} />
    <TaskBoard cards={cards} />
    <Bookshelf />
    <CoffeeBar />
    <LoungePod />
    <Station id="orchestrator" name={orchestratorName} color="#c2b0ff" position={coordinatorPosition} status={status.orchestrator || 'idle'} selected={selected === 'orchestrator'} onSelect={onSelect} motion={motion} playing={playing} phase={0} floor={floor} labels={labels} />
    {agents.map((agent, index) => <Station key={agent.id} id={agent.id} name={agent.name} color={agent.color} position={positions[index]} status={status[agent.id] || 'idle'} selected={selected === agent.id} onSelect={onSelect} motion={motion} playing={playing} phase={index * 1.7 + 1} visit={trip?.sender === agent.id ? trip.visit : undefined} floor={floor} labels={labels} />)}
    {motion ? flights.map(flight => <Handoff key={flight.event.id} event={flight.event} born={flight.born} current={flight.event.id === event?.id} agents={agents} motion />)
      : staticHandoff && <Handoff key={staticHandoff.id} event={staticHandoff} born={0} current agents={agents} motion={false} />}
  </Canvas><div ref={labels} className="office-labels" /></div>
}
