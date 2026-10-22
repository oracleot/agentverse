import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Task, TaskState } from './model'
import { layout } from './routes'

export type BoardCard = Task & { name: string; color: string }

const columns: { state: TaskState; label: string; accent: string }[] = [
  { state: 'todo', label: 'To do', accent: '#f4c97d' },
  { state: 'doing', label: 'In Progress', accent: '#77ebca' },
  { state: 'done', label: 'Done', accent: '#a6caff' },
]
const BOARD_W = 4
const BOARD_H = 2.35
const PX = 1024 / BOARD_W

function wrap(context: CanvasRenderingContext2D, text: string, width: number, lines: number) {
  const words = text.split(/\s+/)
  const out: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (context.measureText(next).width <= width) { line = next; continue }
    if (line) out.push(line)
    line = word
    if (out.length === lines) break
  }
  if (out.length < lines && line) out.push(line)
  if (out.length === lines && words.join(' ') !== out.join(' ')) out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, '…')
  return out.slice(0, lines)
}

/** Draws the board face: three columns of task cards, coloured by owner. */
function drawBoard(canvas: HTMLCanvasElement, cards: BoardCard[]) {
  const context = canvas.getContext('2d')
  if (!context) return
  const { width, height } = canvas
  context.fillStyle = '#f4f1ea'
  context.fillRect(0, 0, width, height)
  context.fillStyle = '#1d2f38'
  context.font = '700 34px "Space Grotesk", system-ui, sans-serif'
  context.fillText('MISSION BOARD', 32, 54)
  context.font = '500 24px "DM Sans", system-ui, sans-serif'
  context.fillStyle = '#5d6f75'
  const done = cards.filter(card => card.state === 'done').length
  const summary = cards.length ? `${done} of ${cards.length} tasks done` : 'Run a mission to break it into tasks'
  context.fillText(summary, width - 32 - context.measureText(summary).width, 50)
  const columnWidth = (width - 32 * 2 - 20 * 2) / 3
  columns.forEach((column, index) => {
    const x = 32 + index * (columnWidth + 20)
    const list = cards.filter(card => card.state === column.state)
    context.fillStyle = '#e6e1d6'
    context.beginPath(); context.roundRect(x, 78, columnWidth, height - 100, 14); context.fill()
    context.fillStyle = column.accent
    context.fillRect(x + 16, 96, 8, 24)
    context.fillStyle = '#1d2f38'
    context.font = '700 28px "Space Grotesk", system-ui, sans-serif'
    context.fillText(`${column.label}  ${list.length}`, x + 34, 119)
    // Newest cards first; older ones collapse into a count.
    const shown = list.length > 3 ? list.slice(-2) : list
    shown.forEach((card, row) => {
      const y = 140 + row * 136
      context.fillStyle = '#ffffff'
      context.beginPath(); context.roundRect(x + 12, y, columnWidth - 24, 124, 10); context.fill()
      context.fillStyle = card.color
      context.fillRect(x + 12, y, 10, 124)
      context.font = '700 22px "DM Sans", system-ui, sans-serif'
      context.fillStyle = '#41545a'
      context.fillText(card.name.toUpperCase(), x + 34, y + 32)
      context.font = '500 25px "DM Sans", system-ui, sans-serif'
      context.fillStyle = '#1d2f38'
      wrap(context, card.text, columnWidth - 60, 2).forEach((line, lineIndex) => context.fillText(line, x + 34, y + 68 + lineIndex * 30))
    })
    if (list.length > 3) {
      context.font = '600 22px "DM Sans", system-ui, sans-serif'
      context.fillStyle = '#5d6f75'
      context.fillText(`+ ${list.length - 2} earlier`, x + 22, 140 + 2 * 136 + 30)
    }
  })
}

/** A freestanding board behind the orchestrator showing how the mission was broken down. */
export function TaskBoard({ cards }: { cards: BoardCard[] }) {
  const canvas = useMemo(() => { const element = document.createElement('canvas'); element.width = 1024; element.height = Math.round(BOARD_H * PX); return element }, [])
  const texture = useMemo(() => { const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return map }, [canvas])
  const key = cards.map(card => `${card.id}:${card.state}:${card.name}:${card.color}`).join('|')
  useEffect(() => {
    drawBoard(canvas, cards)
    texture.needsUpdate = true
    // Redraw once web fonts finish loading so the board doesn't keep fallback text.
    document.fonts?.ready.then(() => { drawBoard(canvas, cards); texture.needsUpdate = true })
  }, [key])
  useEffect(() => () => texture.dispose(), [texture])
  return <group position={[layout.board.x, 0, layout.board.z]} rotation={[0, layout.board.turn, 0]}>
    {[-1, 1].map(side => <group key={side} position={[side * (BOARD_W / 2 - 0.15), 0, 0]}>
      <mesh position={[0, 1.05, 0]} castShadow><boxGeometry args={[0.07, 2.1, 0.07]} /><meshStandardMaterial color="#81918c" metalness={0.5} roughness={0.4} /></mesh>
      <mesh position={[0, 0.03, 0]}><boxGeometry args={[0.12, 0.06, 0.6]} /><meshStandardMaterial color="#3a4b52" metalness={0.5} roughness={0.4} /></mesh>
    </group>)}
    <RoundedBox args={[BOARD_W + 0.12, BOARD_H + 0.12, 0.06]} radius={0.03} position={[0, 0.95 + BOARD_H / 2, -0.02]} castShadow><meshStandardMaterial color="#d7d3c8" roughness={0.6} /></RoundedBox>
    <mesh position={[0, 0.95 + BOARD_H / 2, 0.015]}><planeGeometry args={[BOARD_W, BOARD_H]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh>
    <mesh position={[0, 0.93, 0.08]}><boxGeometry args={[BOARD_W * 0.6, 0.04, 0.12]} /><meshStandardMaterial color="#9aa7a2" metalness={0.4} roughness={0.4} /></mesh>
  </group>
}

const bookColors = ['#c96f5b', '#5d8fb0', '#e1b866', '#6f9f7c', '#9b7fb8', '#d4876a', '#4f7a8c']

/** Low bookshelf against the back windows, stacked with books. */
export function Bookshelf() {
  const books = useMemo(() => [0, 1, 2].flatMap(shelf => {
    let x = -0.88
    const row: { x: number; width: number; height: number; color: string; lean: number }[] = []
    for (let index = 0; x < 0.8; index++) {
      const width = 0.07 + ((index * 5 + shelf * 3) % 4) * 0.02
      const gap = (index + shelf) % 7 === 6 ? 0.18 : 0.01
      row.push({ x: x + width / 2, width, height: 0.3 + ((index * 3 + shelf) % 4) * 0.04, color: bookColors[(index + shelf * 2) % bookColors.length], lean: gap > 0.1 ? 0.25 : 0 })
      x += width + gap
    }
    return row.map(book => ({ ...book, shelf }))
  }), [])
  return <group position={[layout.shelf.x, 0, layout.shelf.z]}>
    <RoundedBox args={[2, 1.62, 0.42]} radius={0.03} position={[0, 0.81, -0.02]} castShadow receiveShadow><meshStandardMaterial color="#8a6f55" roughness={0.7} /></RoundedBox>
    {[0, 1, 2].map(shelf => <mesh key={shelf} position={[0, 0.18 + shelf * 0.5, 0.06]}><boxGeometry args={[1.88, 0.42, 0.34]} /><meshStandardMaterial color="#3f3227" roughness={0.9} /></mesh>)}
    {books.map((book, index) => <mesh key={index} position={[book.x, 0.04 + book.shelf * 0.5 + book.height / 2, 0.08]} rotation={[0, 0, book.lean]} castShadow><boxGeometry args={[book.width, book.height, 0.26]} /><meshStandardMaterial color={book.color} roughness={0.75} /></mesh>)}
    {[[-0.55, 0.12], [0.35, 0.19]].map(([x, tilt], index) => <group key={index} position={[x, 1.62, 0.02]} rotation={[0, tilt, 0]}>
      {[0, 1, 2].map(level => <mesh key={level} position={[0, 0.035 + level * 0.06, 0]} castShadow><boxGeometry args={[0.36 - level * 0.03, 0.055, 0.26]} /><meshStandardMaterial color={bookColors[(index * 3 + level) % bookColors.length]} roughness={0.75} /></mesh>)}
    </group>)}
  </group>
}

/** Coffee bar along the left wall: counter, espresso machine, mugs. */
export function CoffeeBar() {
  return <group position={[layout.coffee.x, 0, layout.coffee.z]}>
    <RoundedBox args={[0.7, 0.95, 1.75]} radius={0.04} position={[0, 0.475, 0]} castShadow receiveShadow><meshStandardMaterial color="#d9cdb8" roughness={0.6} /></RoundedBox>
    <RoundedBox args={[0.78, 0.06, 1.85]} radius={0.02} position={[0, 0.98, 0]} castShadow><meshStandardMaterial color="#5a4636" roughness={0.5} /></RoundedBox>
    <group position={[-0.05, 1.01, -0.35]}>
      <RoundedBox args={[0.42, 0.5, 0.5]} radius={0.05} position={[0, 0.25, 0]} castShadow><meshStandardMaterial color="#c8ccc9" metalness={0.7} roughness={0.25} /></RoundedBox>
      <mesh position={[0.22, 0.32, 0]}><boxGeometry args={[0.02, 0.12, 0.3]} /><meshBasicMaterial color="#77ebca" /></mesh>
      <mesh position={[0.18, 0.18, 0]}><cylinderGeometry args={[0.03, 0.03, 0.1, 10]} /><meshStandardMaterial color="#2c3a40" metalness={0.6} /></mesh>
      <mesh position={[0, 0.54, 0.1]}><cylinderGeometry args={[0.1, 0.12, 0.08, 14]} /><meshStandardMaterial color="#3a2a22" roughness={0.6} /></mesh>
    </group>
    {[[0.1, 0.25, '#f2efe5'], [0.15, 0.45, '#ffc777'], [0.05, 0.62, '#58d5ed']].map(([x, z, color], index) => <mesh key={index} position={[x as number, 1.06, z as number]} castShadow><cylinderGeometry args={[0.055, 0.05, 0.1, 12]} /><meshStandardMaterial color={color as string} roughness={0.4} /></mesh>)}
    <mesh position={[0.36, 0.55, 0]}><boxGeometry args={[0.01, 0.06, 1.55]} /><meshBasicMaterial color="#f4c97d" /></mesh>
  </group>
}

/** A rounded lounge pod, open towards the room, with a cushion and a little side table. */
export function LoungePod() {
  return <group position={[layout.pod.x, 0, layout.pod.z]}>
    <mesh position={[0, 0.04, 0]} receiveShadow><cylinderGeometry args={[1.05, 1.05, 0.08, 40]} /><meshStandardMaterial color="#3f5a63" roughness={0.8} /></mesh>
    <mesh position={[0, 0.7, 0]} castShadow receiveShadow><cylinderGeometry args={[1, 1, 1.32, 40, 1, true, 1.27, 2.2]} /><meshStandardMaterial color="#f2efe5" roughness={0.35} side={THREE.DoubleSide} /></mesh>
    <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.96, 0.96, 1.2, 40, 1, true, 1.3, 2.14]} /><meshStandardMaterial color="#e86f5d" roughness={0.7} side={THREE.BackSide} /></mesh>
    <mesh position={[0, 1.37, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1, 0.035, 8, 40, 2.2]} /><meshStandardMaterial color="#58d5ed" emissive="#58d5ed" emissiveIntensity={0.4} /></mesh>
    <RoundedBox args={[1.1, 0.16, 0.9]} radius={0.07} position={[0.1, 0.16, -0.15]} rotation={[0, -Math.PI / 4, 0]} castShadow><meshStandardMaterial color="#ffc777" roughness={0.8} /></RoundedBox>
    <RoundedBox args={[0.9, 0.45, 0.16]} radius={0.07} position={[0.38, 0.45, -0.42]} rotation={[0, -Math.PI / 4, 0]} castShadow><meshStandardMaterial color="#67e0b4" roughness={0.8} /></RoundedBox>
    <group position={[0.55, 0, 0.75]}>
      <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.2, 0.16, 0.5, 16]} /><meshStandardMaterial color="#96b9ff" roughness={0.5} /></mesh>
      <mesh position={[0, 0.58, 0]}><sphereGeometry args={[0.12, 12, 12]} /><meshStandardMaterial color="#8fb18b" roughness={0.8} /></mesh>
    </group>
  </group>
}
