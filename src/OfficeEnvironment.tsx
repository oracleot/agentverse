import { RoundedBox } from '@react-three/drei'

export type StudioTheme = 'midnight' | 'daybreak'

export const studioThemes = {
  midnight: { background: '#101d2b', floor: '#344954', wall: '#263e4c', sky: '#152f49', light: '#b8d8ec', intensity: 2.2 },
  daybreak: { background: '#b5c5c7', floor: '#697d7d', wall: '#8d9fa0', sky: '#e7b99a', light: '#fff1d5', intensity: 2.8 },
}

function Plant({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return <group position={position} scale={scale}>
    <mesh position={[0, 0.23, 0]} castShadow><cylinderGeometry args={[0.26, 0.19, 0.46, 16]} /><meshStandardMaterial color="#c7b397" roughness={0.85} /></mesh>
    <mesh position={[0, 0.47, 0]}><cylinderGeometry args={[0.23, 0.23, 0.025, 16]} /><meshStandardMaterial color="#253b32" /></mesh>
    {[0, 1, 2, 3, 4].map(index => <group key={index} rotation={[0, index * 2.4, 0]}>
      <mesh position={[0.12, 0.85 + index * 0.055, 0]} rotation={[0, 0, -0.28]} scale={[0.17, 0.5, 0.075]} castShadow><sphereGeometry args={[1, 10, 10]} /><meshStandardMaterial color={index % 2 ? '#638d68' : '#8fb18b'} roughness={0.8} /></mesh>
    </group>)}
  </group>
}

function ServerRack({ position }: { position: [number, number, number] }) {
  return <group position={position}>
    <RoundedBox args={[1, 1.8, 0.65]} radius={0.07} position={[0, 0.9, 0]} castShadow><meshStandardMaterial color="#1d303b" roughness={0.5} metalness={0.4} /></RoundedBox>
    {[0, 1, 2, 3, 4].map(index => <group key={index} position={[0, 0.34 + index * 0.29, 0.34]}>
      <mesh><boxGeometry args={[0.79, 0.21, 0.02]} /><meshStandardMaterial color="#425b63" metalness={0.5} roughness={0.4} /></mesh>
      <mesh position={[0.28, 0, 0.02]}><boxGeometry args={[0.05, 0.05, 0.01]} /><meshBasicMaterial color={index === 2 ? '#eebd77' : '#83e6c4'} /></mesh>
      {[-0.25, -0.12, 0, 0.12].map(offset => <mesh key={offset} position={[offset, 0, 0.02]}><boxGeometry args={[0.045, 0.1, 0.01]} /><meshStandardMaterial color="#1d303b" /></mesh>)}
    </group>)}
  </group>
}

export function OfficeEnvironment({ theme }: { theme: StudioTheme }) {
  const colors = studioThemes[theme]
  return <group>
    <RoundedBox args={[14.2, 0.55, 10.8]} radius={0.22} position={[0, -0.42, 0]} receiveShadow castShadow><meshStandardMaterial color="#142b36" roughness={0.6} metalness={0.2} /></RoundedBox>
    <RoundedBox args={[14, 0.12, 10.6]} radius={0.1} position={[0, -0.1, 0]} receiveShadow><meshStandardMaterial color={colors.floor} roughness={0.85} /></RoundedBox>
    {[-6, -4, -2, 0, 2, 4, 6].map(offset => <mesh key={offset} position={[offset, -0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.018, 10.2]} /><meshStandardMaterial color="#8fa49c" transparent opacity={0.18} /></mesh>)}
    {[-4, -2, 0, 2, 4].map(offset => <mesh key={offset} position={[0, -0.031, offset]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[13.6, 0.018]} /><meshStandardMaterial color="#8fa49c" transparent opacity={0.18} /></mesh>)}
    <mesh position={[0, -0.19, 5.36]}><boxGeometry args={[12.8, 0.035, 0.025]} /><meshBasicMaterial color="#82d8c5" /></mesh>
    <RoundedBox args={[14.1, 3.5, 0.22]} radius={0.06} position={[0, 1.68, -5.2]} receiveShadow castShadow><meshStandardMaterial color={colors.wall} roughness={0.8} /></RoundedBox>
    <RoundedBox args={[0.22, 1.15, 10.4]} radius={0.06} position={[-6.96, 0.5, 0]} receiveShadow><meshStandardMaterial color={colors.wall} roughness={0.8} /></RoundedBox>
    <mesh position={[0, 1.9, -5.075]}><boxGeometry args={[10.3, 2.15, 0.035]} /><meshBasicMaterial color={colors.sky} /></mesh>
    {Array.from({ length: 17 }, (_, index) => {
      const height = 0.3 + ((index * 7) % 9) * 0.13
      return <group key={index} position={[-4.8 + index * 0.6, 0.87, -5.04]}>
        <mesh position={[0, height / 2, 0]}><boxGeometry args={[0.42, height, 0.02]} /><meshBasicMaterial color={theme === 'midnight' ? '#24435a' : '#9d8f8b'} /></mesh>
        {[0, 1, 2].map(window => <mesh key={window} position={[0.08, 0.15 + window * 0.2, 0.02]}><planeGeometry args={[0.045, 0.065]} /><meshBasicMaterial color={theme === 'midnight' ? '#f3ce8f' : '#d4bba7'} /></mesh>)}
      </group>
    })}
    {[-5.25, -2.65, 0, 2.65, 5.25].map(offset => <mesh key={offset} position={[offset, 1.9, -4.98]} castShadow><boxGeometry args={[0.09, 2.35, 0.13]} /><meshStandardMaterial color="#152f3b" metalness={0.45} roughness={0.4} /></mesh>)}
    {[0.78, 3.02].map(height => <mesh key={height} position={[0, height, -4.98]}><boxGeometry args={[10.6, 0.1, 0.13]} /><meshStandardMaterial color="#152f3b" /></mesh>)}
    <mesh position={[0, 3.26, -4.96]}><boxGeometry args={[12.8, 0.035, 0.045]} /><meshBasicMaterial color="#f6d3a0" /></mesh>
    {[-6.2, 6.2].map(offset => <group key={offset} position={[offset, 0, -4.45]}>
      <mesh position={[0, 1.62, 0]} castShadow><boxGeometry args={[0.13, 3.3, 0.13]} /><meshStandardMaterial color="#81918c" metalness={0.4} roughness={0.4} /></mesh>
      <mesh position={[0, 2.95, 0.18]}><boxGeometry args={[0.42, 0.08, 0.52]} /><meshStandardMaterial color="#e3c9a4" emissive="#e3c9a4" emissiveIntensity={1.5} /></mesh>
    </group>)}
    <Plant position={[-6.15, 0, 3.9]} scale={1.1} />
    <Plant position={[6.15, 0, -3.7]} scale={1.2} />
    <Plant position={[-5.3, 0, -4.1]} scale={0.7} />
    <ServerRack position={[4.8, 0, -4.35]} />
    <ServerRack position={[3.65, 0, -4.35]} />
    <group position={[-3.5, 0, -4.2]}>
      <RoundedBox args={[2, 0.8, 0.65]} radius={0.07} position={[0, 0.4, 0]} castShadow><meshStandardMaterial color="#b0a18a" roughness={0.75} /></RoundedBox>
      {[-0.5, 0.5].map(offset => <mesh key={offset} position={[offset, 0.45, 0.34]}><boxGeometry args={[0.06, 0.18, 0.025]} /><meshStandardMaterial color="#3a5057" metalness={0.6} roughness={0.3} /></mesh>)}
      <mesh position={[0.35, 1.05, 0]} castShadow><cylinderGeometry args={[0.18, 0.21, 0.45, 12]} /><meshStandardMaterial color="#e9e2cf" roughness={0.4} /></mesh>
    </group>
    <mesh position={[0, 0.01, 3.9]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[3.4, 1.25]} /><meshStandardMaterial color="#b8aa8d" roughness={1} /></mesh>
    {[-0.7, 0, 0.7].map(offset => <mesh key={offset} position={[offset, 0.016, 3.9]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.035, 0.9]} /><meshStandardMaterial color="#647676" /></mesh>)}
  </group>
}
