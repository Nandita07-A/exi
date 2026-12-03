import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, Instance, Instances, Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { Landmark, TwinData, TwinMarker } from '../../lib/types'
import { categoryMeta, severityMeta } from '../../lib/format'

export type TwinMode = '3d' | '2d'
export interface TwinLayers {
  complaints: boolean
  streets: boolean
  bus: boolean
  emergency: boolean
  waste: boolean
  labels: boolean
  buildings: boolean
}
export interface SelectedBuilding {
  name: string
  kind: string
  heightM: number
  lat: number
  lng: number
  ward?: string
  description?: string
}
export interface SelectedUnit {
  callsign: string
  base?: string
  kind: string
  status: string
  lat: number
  lng: number
}

const UNIT = 1 / 12 // 1 scene unit = 12 m

const SEVERITY_COLOR: Record<string, string> = {
  critical: '#EF4444', high: '#F97316', medium: '#F5A623', low: '#38BDF8',
}
const BUS_COLOR = '#00D4FF'

function makeProjection(center: { lat: number; lng: number }) {
  const mPerDegLat = 110540
  const mPerDegLng = 111320 * Math.cos((center.lat * Math.PI) / 180)
  return (lat: number, lng: number): [number, number] => [
    (lng - center.lng) * mPerDegLng * UNIT,
    -(lat - center.lat) * mPerDegLat * UNIT,
  ]
}

interface Building {
  x: number; z: number; w: number; d: number; h: number
  color: string; lat: number; lng: number; rotation: number
}

function rngFactory(seed = 20260214) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function generateBuildings(data: TwinData, project: (lat: number, lng: number) => [number, number]): Building[] {
  const rand = rngFactory()
  const palette = ['#1b2a3f', '#213147', '#273a53', '#1d3045', '#2c415c', '#324a67', '#24384f']
  const buildings: Building[] = []
  const stepM = 210
  const latStep = stepM / 110540
  const lngStep = stepM / (111320 * Math.cos((data.center.lat * Math.PI) / 180))
  const { south, north, west, east } = data.bounds
  const parks = data.parks ?? []
  const landmarks = data.landmarks ?? []

  for (let lat = south + latStep / 2; lat < north; lat += latStep) {
    for (let lng = west + lngStep / 2; lng < east; lng += lngStep) {
      if (rand() < 0.3) continue
      const inPark = parks.some((park) => {
        const dy = (lat - park.lat) * 110540
        const dx = (lng - park.lng) * 111320 * Math.cos((lat * Math.PI) / 180)
        return Math.hypot(dx, dy) < park.radius_m * 1.15
      })
      if (inPark) continue
      const nearLandmark = landmarks.some((landmark) => {
        const dy = (lat - landmark.lat) * 110540
        const dx = (lng - landmark.lng) * 111320 * Math.cos((lat * Math.PI) / 180)
        return Math.hypot(dx, dy) < (landmark.footprintM ?? 40) * 0.9
      })
      if (nearLandmark) continue

      const distanceKm = Math.hypot(
        (lat - data.center.lat) * 110.54,
        (lng - data.center.lng) * 111.32 * Math.cos((lat * Math.PI) / 180),
      )
      const coreFactor = Math.exp(-distanceKm / 3.2)
      const clusters = 0.55 + 0.45 * Math.sin(lat * 210) * Math.cos(lng * 190)
      if (rand() > 0.34 + clusters * 0.4) continue

      const count = rand() < 0.22 ? 2 : 1
      for (let index = 0; index < count; index += 1) {
        const bLat = lat + (rand() - 0.5) * latStep * 0.45
        const bLng = lng + (rand() - 0.5) * lngStep * 0.45
        const [x, z] = project(bLat, bLng)
        const footprintM = 16 + rand() * 34
        let heightM = 9 + coreFactor * (36 + rand() * 46) + rand() * 14
        if (rand() < 0.035) heightM += 45 + rand() * 60
        if (rand() < 0.012) heightM = 90 + rand() * 55
        buildings.push({
          x, z,
          w: footprintM * UNIT * (0.8 + rand() * 0.5),
          d: footprintM * UNIT * (0.75 + rand() * 0.5),
          h: heightM * UNIT,
          color: palette[Math.floor(rand() * palette.length)],
          lat: bLat, lng: bLng,
          rotation: rand() < 0.5 ? 0 : (rand() - 0.5) * 0.5,
        })
      }
    }
  }
  return buildings.slice(0, 1500)
}

function RoadNetwork({ data, project, visible }: { data: TwinData; project: (lat: number, lng: number) => [number, number]; visible: boolean }) {
  const meshes = useMemo(() => {
    const out: { x: number; z: number; length: number; width: number; angle: number; kind: string }[] = []
    for (const road of data.roads ?? []) {
      for (let i = 0; i < road.path.length - 1; i += 1) {
        const [x1, z1] = project(road.path[i][0], road.path[i][1])
        const [x2, z2] = project(road.path[i + 1][0], road.path[i + 1][1])
        const dx = x2 - x1
        const dz = z2 - z1
        const length = Math.hypot(dx, dz)
        if (length < 0.1) continue
        out.push({
          x: (x1 + x2) / 2, z: (z1 + z2) / 2,
          length: length + road.lane_m * UNIT * 0.6,
          width: road.lane_m * UNIT,
          angle: Math.atan2(-dz, dx),
          kind: road.kind,
        })
      }
    }
    return out
  }, [data.roads, project])

  if (!visible) return null
  return (
    <group>
      {meshes.map((mesh, index) => (
        <mesh key={index} position={[mesh.x, 0.12, mesh.z]} rotation={[0, mesh.angle, 0]}>
          <boxGeometry args={[mesh.length, mesh.kind === 'highway' ? 0.5 : 0.35, mesh.width]} />
          <meshStandardMaterial
            color={mesh.kind === 'highway' ? '#2b3f55' : mesh.kind === 'arterial' ? '#243a52' : '#1d2c3d'}
            emissive={mesh.kind === 'highway' ? '#0a3f52' : '#082430'}
            emissiveIntensity={0.6}
            roughness={0.75}
            metalness={0.1}
          />
        </mesh>
      ))}
    </group>
  )
}

function Parks({ data, project }: { data: TwinData; project: (lat: number, lng: number) => [number, number] }) {
  return (
    <group>
      {(data.parks ?? []).map((park) => {
        const [x, z] = project(park.lat, park.lng)
        return (
          <group key={park.name} position={[x, 0.2, z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[park.radius_m * UNIT, 40]} />
              <meshStandardMaterial color="#123624" emissive="#0b2a1b" emissiveIntensity={0.5} roughness={0.95} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
              <ringGeometry args={[park.radius_m * UNIT * 0.94, park.radius_m * UNIT, 40]} />
              <meshBasicMaterial color="#22C55E" transparent opacity={0.18} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function Landmarks({ data, project, selected, onSelect, labels, night }: {
  data: TwinData; project: (lat: number, lng: number) => [number, number]
  selected: SelectedBuilding | null; onSelect: (b: SelectedBuilding) => void; labels: boolean; night: boolean
}) {
  const [hovered, setHovered] = useState<number | null>(null)
  const labelled = useMemo(
    () => new Set([
      'Vidhana Soudha', 'Cubbon Park', 'Lalbagh Botanical Garden', 'M. Chinnaswamy Stadium',
      'Bangalore Palace', 'UB City', 'KSR Bengaluru City Railway Station', 'Ulsoor Lake',
    ]),
    [],
  )

  return (
    <group>
      {(data.landmarks ?? []).map((landmark: Landmark) => {
        const [x, z] = project(landmark.lat, landmark.lng)
        const isPark = landmark.kind === 'park'
        const height = Math.max(2, (landmark.heightM ?? 18) * UNIT)
        const footprint = Math.max(4, (landmark.footprintM ?? 50) * UNIT)
        const isSelected = selected?.name === landmark.name
        const accent = landmark.kind === 'government' ? '#F5A623'
          : landmark.kind === 'hospital' ? '#22C55E'
          : landmark.kind === 'transit' ? '#38BDF8'
          : landmark.kind === 'stadium' ? '#A78BFA' : '#00D4FF'

        if (isPark) {
          return labels && labelled.has(landmark.name) ? (
            <Html key={landmark.id} position={[x, 2, z]} center distanceFactor={260} zIndexRange={[10, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-400/25 bg-ink-950/80 px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-emerald-300">
                {landmark.name}
              </div>
            </Html>
          ) : null
        }

        return (
          <group key={landmark.id} position={[x, 0, z]}>
            <mesh
              position={[0, height / 2, 0]}
              onClick={(event) => {
                event.stopPropagation()
                onSelect({
                  name: landmark.name, kind: landmark.kind, heightM: landmark.heightM ?? 20,
                  lat: landmark.lat, lng: landmark.lng, ward: landmark.ward, description: landmark.description,
                })
              }}
              onPointerOver={(event) => { event.stopPropagation(); setHovered(landmark.id); document.body.style.cursor = 'pointer' }}
              onPointerOut={() => { setHovered(null); document.body.style.cursor = 'auto' }}
            >
              <boxGeometry args={[footprint, height, footprint * 0.82]} />
              <meshStandardMaterial
                color={isSelected ? '#3d6b8a' : hovered === landmark.id ? '#2f4c68' : '#233a52'}
                emissive={accent}
                emissiveIntensity={isSelected ? 0.5 : night ? 0.22 : 0.08}
                roughness={0.42}
                metalness={0.25}
              />
            </mesh>
            <mesh position={[0, height + 0.5, 0]}>
              <boxGeometry args={[footprint * 0.55, 1, footprint * 0.45]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={night ? 1.1 : 0.4} />
            </mesh>
            {isSelected && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4, 0]}>
                <ringGeometry args={[footprint * 0.95, footprint * 1.25, 48]} />
                <meshBasicMaterial color="#00D4FF" transparent opacity={0.55} side={THREE.DoubleSide} />
              </mesh>
            )}
            {labels && labelled.has(landmark.name) && (
              <Html position={[0, height + 3, 0]} center distanceFactor={240} zIndexRange={[10, 0]}>
                <div className="pointer-events-none whitespace-nowrap rounded border border-white/10 bg-ink-950/85 px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-txt-secondary">
                  {landmark.name}
                </div>
              </Html>
            )}
          </group>
        )
      })}
    </group>
  )
}

function FillerBuildings({ buildings, visible, onSelect }: {
  buildings: Building[]; visible: boolean; onSelect: (b: SelectedBuilding) => void
}) {
  if (!visible || buildings.length === 0) return null
  return (
    <Instances limit={buildings.length} range={buildings.length}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.62} metalness={0.18} emissive="#0b3a4a" emissiveIntensity={0.14} />
      {buildings.map((building, index) => (
        <Instance
          key={index}
          position={[building.x, building.h / 2, building.z]}
          scale={[building.w, building.h, building.d]}
          rotation={[0, building.rotation, 0]}
          color={building.color}
          onClick={(event) => {
            event.stopPropagation()
            onSelect({
              name: `Urban block · ${(index % 97) + 1}`, kind: 'procedural',
              heightM: Math.round(building.h / UNIT), lat: building.lat, lng: building.lng,
              description: 'Procedurally generated illustrative massing. Not a real building footprint.',
            })
          }}
        />
      ))}
    </Instances>
  )
}

function MarkerPulse({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const value = (clock.elapsedTime % 2.2) / 2.2
    ref.current.scale.setScalar(1 + value * 2.2)
    const material = ref.current.material as THREE.MeshBasicMaterial
    material.opacity = 0.55 * (1 - value)
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[3, 4, 24]} />
      <meshBasicMaterial color={color} transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

function ComplaintMarkers({ markers, project, onSelect, selectedId, visible }: {
  markers: TwinMarker[]; project: (lat: number, lng: number) => [number, number]
  onSelect: (marker: TwinMarker) => void; selectedId: number | null; visible: boolean
}) {
  const shown = useMemo(() => markers.slice(0, 260), [markers])
  const selected = useMemo(() => shown.find((marker) => marker.id === selectedId), [shown, selectedId])
  if (!visible || shown.length === 0) return null
  return (
    <group>
      <Instances limit={shown.length} range={shown.length}>
        <coneGeometry args={[1.1, 4.4, 4]} />
        <meshStandardMaterial roughness={0.4} metalness={0.2} emissiveIntensity={0.7} />
        {shown.map((marker) => {
          const [x, z] = project(marker.lat, marker.lng)
          const color = marker.open ? SEVERITY_COLOR[marker.severity] ?? '#00D4FF' : '#22C55E'
          return (
            <Instance
              key={marker.id}
              position={[x, 2.6, z]}
              rotation={[Math.PI, 0, 0]}
              color={color}
              onClick={(event) => { event.stopPropagation(); onSelect(marker) }}
            />
          )
        })}
      </Instances>
      {selected && (() => {
        const [x, z] = project(selected.lat, selected.lng)
        return (
          <group position={[x, 0.4, z]}>
            <MarkerPulse color={SEVERITY_COLOR[selected.severity] ?? '#00D4FF'} />
            <Html position={[0, 8, 0]} center distanceFactor={180} zIndexRange={[20, 0]}>
              <div className="w-[180px] rounded-lg border border-white/15 bg-ink-950/95 p-2 text-left shadow-xl">
                <p className="font-mono text-[9px] text-accent">{selected.ref}</p>
                <p className="mt-0.5 line-clamp-2 text-[10px] font-medium leading-tight text-txt-primary">{selected.title}</p>
                <p className="mt-1 text-[9px] uppercase tracking-wider" style={{ color: categoryMeta(selected.category).color }}>
                  {categoryMeta(selected.category).short} · {severityMeta(selected.severity).label}
                </p>
              </div>
            </Html>
          </group>
        )
      })()}
    </group>
  )
}

function TransitLayer({ data, project, visible }: {
  data: TwinData; project: (lat: number, lng: number) => [number, number]; visible: boolean
}) {
  if (!visible) return null
  return (
    <group>
      {(data.transit.routes ?? []).map((route) => {
        if (!route.path || route.path.length < 2) return null
        const points = route.path.map(([lat, lng]) => {
          const [x, z] = project(lat, lng)
          return new THREE.Vector3(x, 1.4, z)
        })
        return <Line key={route.code} points={points} color={route.color || BUS_COLOR} lineWidth={1.6} transparent opacity={0.8} />
      })}
      {(data.transit.stops ?? []).map((stop) => {
        const [x, z] = project(stop.lat, stop.lng)
        return (
          <mesh key={stop.id} position={[x, 1.2, z]}>
            <cylinderGeometry args={[0.7, 0.7, 2.4, 8]} />
            <meshStandardMaterial color="#94A3B8" emissive="#94A3B8" emissiveIntensity={0.5} />
          </mesh>
        )
      })}
      {(data.transit.vehicles ?? []).map((bus) => {
        const [x, z] = project(bus.lat, bus.lng)
        return (
          <group key={bus.id} position={[x, 2.2, z]}>
            <mesh>
              <boxGeometry args={[3.2, 1.6, 1.6]} />
              <meshStandardMaterial color={bus.routeColor || BUS_COLOR} emissive={bus.routeColor || BUS_COLOR} emissiveIntensity={1.1} />
            </mesh>
            <MarkerPulse color={bus.routeColor || BUS_COLOR} />
          </group>
        )
      })}
    </group>
  )
}

function EmergencyLayer({ data, project, visible, onSelect }: {
  data: TwinData; project: (lat: number, lng: number) => [number, number]
  visible: boolean; onSelect: (unit: SelectedUnit) => void
}) {
  if (!visible) return null
  return (
    <group>
      {(data.emergency.units ?? []).map((unit) => {
        const [x, z] = project(unit.lat, unit.lng)
        const color = unit.kind === 'fire' ? '#EF4444' : unit.kind === 'police' ? '#38BDF8'
          : unit.kind === 'disaster' ? '#F5A623' : '#22C55E'
        return (
          <group key={unit.id} position={[x, 3, z]}>
            <mesh
              onClick={(event) => { event.stopPropagation(); onSelect(unit) }}
              onPointerOver={() => { document.body.style.cursor = 'pointer' }}
              onPointerOut={() => { document.body.style.cursor = 'auto' }}
            >
              <octahedronGeometry args={[2.1, 0]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />
            </mesh>
            <MarkerPulse color={color} />
          </group>
        )
      })}
    </group>
  )
}

function WasteLayer({ data, project, visible }: {
  data: TwinData; project: (lat: number, lng: number) => [number, number]; visible: boolean
}) {
  if (!visible) return null
  return (
    <group>
      {(data.waste.vehicles ?? []).map((vehicle) => {
        const [x, z] = project(vehicle.lat, vehicle.lng)
        return (
          <group key={vehicle.id} position={[x, 1.8, z]}>
            <mesh>
              <boxGeometry args={[2.6, 1.4, 1.5]} />
              <meshStandardMaterial color="#22C55E" emissive="#22C55E" emissiveIntensity={0.8} />
            </mesh>
            <mesh position={[0, 1.3, 0]}>
              <boxGeometry args={[1.2, 0.5, 1.2]} />
              <meshStandardMaterial color="#F5A623" emissive="#F5A623" emissiveIntensity={0.6} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function SceneBase() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]}>
        <planeGeometry args={[2400, 2400]} />
        <meshStandardMaterial color="#080f1c" roughness={1} metalness={0} />
      </mesh>
      <gridHelper args={[1200, 60, '#12283d', '#0d1a28']} position={[0, 0.01, 0]} />
    </>
  )
}

function CameraRig({ mode, resetKey, radius }: { mode: TwinMode; resetKey: number; radius: number }) {
  const { camera } = useThree()
  useEffect(() => {
    if (mode === '2d') {
      camera.position.set(0, radius * 2.4, 0.01)
      camera.up.set(0, 0, -1)
    } else {
      camera.position.set(radius * 0.72, radius * 0.95, radius * 1.05)
      camera.up.set(0, 1, 0)
    }
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
  }, [mode, resetKey, camera, radius])
  return null
}

function Scene({ data, layers, mode, night, selectedComplaintId, onSelectComplaint, onSelectBuilding, onSelectUnit, resetKey }: {
  data: TwinData; layers: TwinLayers; mode: TwinMode; night: boolean
  selectedComplaintId: number | null
  onSelectComplaint: (marker: TwinMarker) => void
  onSelectBuilding: (building: SelectedBuilding) => void
  onSelectUnit: (unit: SelectedUnit) => void
  resetKey: number
}) {
  const project = useMemo(() => makeProjection(data.center), [data.center])
  const buildings = useMemo(() => generateBuildings(data, project), [data, project])
  const spanM = Math.max(
    (data.bounds.north - data.bounds.south) * 110540,
    (data.bounds.east - data.bounds.west) * 111320 * Math.cos((data.center.lat * Math.PI) / 180),
  )
  const radius = spanM * UNIT

  return (
    <>
      <color attach="background" args={[night ? '#050a14' : '#152438']} />
      <fog attach="fog" args={[night ? '#050a14' : '#152438', radius * 1.15, radius * 3.1]} />
      <ambientLight intensity={night ? 0.42 : 1.0} color={night ? '#7ea6c9' : '#dcecff'} />
      <hemisphereLight args={[night ? '#1b3a52' : '#cfe7ff', night ? '#050a14' : '#33475c', night ? 0.5 : 0.9]} />
      <directionalLight
        position={[radius * 0.55, radius * 1.4, radius * 0.5]}
        intensity={night ? 0.85 : 2.1}
        color={night ? '#9fc8ff' : '#ffe6bf'}
      />
      <pointLight position={[0, radius * 0.6, 0]} intensity={night ? 60 : 20} color="#00D4FF" distance={radius * 2} />

      <CameraRig mode={mode} resetKey={resetKey} radius={radius} />
      <OrbitControls
        key={`${mode}-${resetKey}`}
        enableDamping
        dampingFactor={0.08}
        enableRotate={mode === '3d'}
        enablePan
        minDistance={mode === '2d' ? radius * 0.25 : 45}
        maxDistance={radius * 3}
        maxPolarAngle={mode === '2d' ? 0.02 : 1.46}
        minPolarAngle={mode === '2d' ? 0 : 0.16}
        target={[0, 0, 0]}
      />

      <SceneBase />
      <Parks data={data} project={project} />
      <RoadNetwork data={data} project={project} visible={layers.streets} />
      <FillerBuildings buildings={buildings} visible={layers.buildings} onSelect={onSelectBuilding} />
      <Landmarks data={data} project={project} onSelect={onSelectBuilding} selected={null} labels={layers.labels} night={night} />
      <ComplaintMarkers markers={data.markers ?? []} project={project} onSelect={onSelectComplaint} selectedId={selectedComplaintId} visible={layers.complaints} />
      <TransitLayer data={data} project={project} visible={layers.bus} />
      <EmergencyLayer data={data} project={project} visible={layers.emergency} onSelect={onSelectUnit} />
      <WasteLayer data={data} project={project} visible={layers.waste} />
    </>
  )
}

export default function CityTwin({
  data, layers, mode, night, selectedComplaintId, onSelectComplaint, onSelectBuilding, onSelectUnit,
}: {
  data: TwinData; layers: TwinLayers; mode: TwinMode; night: boolean
  selectedComplaintId: number | null
  onSelectComplaint: (marker: TwinMarker) => void
  onSelectBuilding: (building: SelectedBuilding) => void
  onSelectUnit: (unit: SelectedUnit) => void
}) {
  const [resetKey, setResetKey] = useState(0)
  useEffect(() => {
    resetHandler = () => setResetKey((key) => key + 1)
    return () => { resetHandler = null }
  }, [])

  return (
    <div className="relative h-full w-full">
      <Canvas
        dpr={[1, 1.7]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [360, 480, 520], fov: 45, near: 1, far: 6000 }}
        performance={{ min: 0.55 }}
        onPointerMissed={() => { document.body.style.cursor = 'auto' }}
      >
        <Suspense fallback={null}>
          <Scene
            data={data}
            layers={layers}
            mode={mode}
            night={night}
            selectedComplaintId={selectedComplaintId}
            onSelectComplaint={onSelectComplaint}
            onSelectBuilding={onSelectBuilding}
            onSelectUnit={onSelectUnit}
            resetKey={resetKey}
          />
        </Suspense>
      </Canvas>
    </div>
  )
}

let resetHandler: (() => void) | null = null
export function triggerTwinReset() { resetHandler?.() }
