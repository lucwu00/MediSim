/* Interactive 3D examination room (React Three Fiber).
   Characters: Mixamo-rigged models supplied by the user (frontend/public/models/*.glb, not committed).
   Real: skeletal animation, breathing, head look-at, audio-driven speaking motion, shadows.
   Not available with these models: facial blendshapes, so no lip-sync or blinking. */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { AdaptiveDpr, ContactShadows, Html, PerformanceMonitor, RoundedBox, useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { levels } from './levels'

const CAM = new THREE.Vector3(0, 1.62, 2.75)

function findBone(root: THREE.Object3D, re: RegExp) {
  let b: THREE.Bone | null = null
  root.traverse(o => { if (!b && (o as THREE.Bone).isBone && re.test(o.name)) b = o as THREE.Bone })
  return b as THREE.Bone | null
}

type CharProps = {
  url: string; height: number; position: [number, number, number]; rotY: number; speaking: boolean
  level: 'patient' | 'examiner'; seated?: boolean; label: string; role: string; tone: string
  onFitted?: (info: { hipsY: number; minY: number }) => void
}

function Character({ url, height, position, rotY, speaking, level, seated, label, role, tone, onFitted }: CharProps) {
  const gltf = useGLTF(url)
  const scene = useMemo(() => cloneSkinned(gltf.scene), [gltf.scene])
  const group = useRef<THREE.Group>(null)
  const tag = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)
  const { actions } = useAnimations(gltf.animations, inner)
  const [fit, setFit] = useState<{ s: number; y: number; top: number } | null>(null)
  const fitted = useRef(false)
  const onFittedRef = useRef(onFitted)
  onFittedRef.current = onFitted
  const head = useMemo(() => findBone(scene, /Head$/), [scene])
  const neck = useMemo(() => findBone(scene, /Neck$/), [scene])
  const spine = useMemo(() => findBone(scene, /Spine2$/), [scene])
  const hips = useMemo(() => findBone(scene, /Hips$/), [scene])
  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), m: new THREE.Matrix4() }), [])

  useEffect(() => {
    scene.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false }
    })
    const clip = gltf.animations.find(a => a.duration > 0.5 && a.tracks.length > 0)
    const act = clip ? actions[clip.name] : undefined
    act?.reset().setLoop(THREE.LoopRepeat, Infinity).play()
    if (act && level === 'patient') act.time = 3.2 // start mid-clip for variety
  }, [actions, gltf.animations, scene, level])

  // Fit once, after the animation has driven a few frames: scale to target height and place feet on the floor.
  const frames = useRef(0)
  const doFit = () => {
    const g = inner.current
    if (!g) return
    fitted.current = true
    g.scale.setScalar(1); g.position.set(0, 0, 0)
    g.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(g, true)
    const parentY = g.parent ? new THREE.Vector3().setFromMatrixPosition(g.parent.matrixWorld).y : 0
    const h = box.max.y - box.min.y || 1
    const s = height / h
    const y = -(box.min.y - parentY) * s
    g.scale.setScalar(s); g.position.set(0, y, 0)
    setFit({ s, y, top: (box.max.y - parentY) * s + y })
    if (hips && onFittedRef.current) { hips.getWorldPosition(tmp.v); onFittedRef.current({ hipsY: (tmp.v.y - box.min.y) * s, minY: 0 }) }
  }

  useFrame((state, dt) => {
    if (!fitted.current && ++frames.current >= 3 && Object.values(actions)[0]?.isRunning()) doFit()
    const lv = Math.min(1, levels[level] * 1.4)
    const action = Object.values(actions)[0]
    if (action) action.timeScale = THREE.MathUtils.lerp(action.timeScale, speaking ? 1 : 0.3, 0.05) // gestures settle when silent
    const t = state.clock.elapsedTime
    // breathing
    if (spine) spine.rotation.x += Math.sin(t * (seated ? 1.9 : 1.4)) * 0.012
    // head: blend toward the student (camera) + audio-driven nod
    if (head && group.current) {
      head.getWorldPosition(tmp.v)
      tmp.m.lookAt(CAM, tmp.v, THREE.Object3D.DEFAULT_UP)
      tmp.q.setFromRotationMatrix(tmp.m)
      const parentQ = new THREE.Quaternion(); head.parent?.getWorldQuaternion(parentQ)
      const target = parentQ.invert().multiply(tmp.q)
      head.quaternion.slerp(target, 0.35)
      head.rotation.x += lv * 0.09 * Math.sin(t * 9) + lv * 0.04
      head.rotation.z += lv * 0.03 * Math.sin(t * 5.3)
    }
    if (neck) neck.rotation.y += Math.sin(t * 0.37) * 0.04 // slow idle head drift
    if (head && tag.current && group.current) { // name tag follows the head
      head.getWorldPosition(tmp.v); group.current.worldToLocal(tmp.v)
      tag.current.position.set(tmp.v.x, tmp.v.y + 0.3, tmp.v.z)
    }
    void dt
  })

  return (
    <group ref={group} position={position} rotation={[0, rotY, 0]}>
      <group ref={inner} scale={fit?.s ?? 1} position={[0, fit?.y ?? 0, 0]} visible={!!fit}>
        <primitive object={scene} />
      </group>
      {fit && (
        <group ref={tag} position={[0, fit.top, 0]}><Html center distanceFactor={5} zIndexRange={[20, 0]}>
          <div className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-black/60 px-2.5 py-1 text-white shadow-lg backdrop-blur ${speaking ? `ring-2 ${tone}` : ''}`}>
            <span className={`h-2 w-2 rounded-full ${speaking ? 'animate-pulse bg-emerald-400' : 'bg-white/50'}`} />
            <span className="text-[13px] font-semibold">{label}</span><span className="text-[10px] text-white/70">{role}</span>
          </div>
        </Html></group>
      )}
    </group>
  )
}

function Bed({ top }: { top: number }) {
  const mat = { color: '#f4f6f8', roughness: 0.9 }
  return (
    <group position={[-0.55, 0, -0.25]} rotation={[0, Math.PI / 2 + 0.12, 0]}>
      <RoundedBox args={[0.95, 0.16, 2.0]} radius={0.05} position={[0, top - 0.08, 0]} castShadow receiveShadow><meshStandardMaterial {...mat} /></RoundedBox>
      <RoundedBox args={[0.98, 0.08, 2.04]} radius={0.02} position={[0, top - 0.2, 0]} castShadow><meshStandardMaterial color="#5b6b78" metalness={0.4} roughness={0.5} /></RoundedBox>
      {/* raised backrest */}
      <group position={[0, top, -0.95]} rotation={[-0.75, 0, 0]}>
        <RoundedBox args={[0.92, 0.12, 0.8]} radius={0.04} position={[0, 0.05, 0.4]} castShadow><meshStandardMaterial {...mat} /></RoundedBox>
        <RoundedBox args={[0.6, 0.12, 0.3]} radius={0.06} position={[0, 0.15, 0.62]} castShadow><meshStandardMaterial color="#ffffff" roughness={1} /></RoundedBox>
      </group>
      {[[-0.42, -0.92], [0.42, -0.92], [-0.42, 0.92], [0.42, 0.92]].map(([x, z], i) => (
        <mesh key={i} position={[x, (top - 0.24) / 2, z]} castShadow><cylinderGeometry args={[0.025, 0.025, top - 0.24]} /><meshStandardMaterial color="#8795a1" metalness={0.6} roughness={0.4} /></mesh>
      ))}
      {/* side rail */}
      <mesh position={[0.5, top + 0.05, 0.3]}><boxGeometry args={[0.03, 0.12, 0.9]} /><meshStandardMaterial color="#9aa8b4" metalness={0.5} /></mesh>
    </group>
  )
}

function MonitorScreen() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 320
    const g = c.getContext('2d')!
    g.fillStyle = '#071318'; g.fillRect(0, 0, 512, 320)
    g.strokeStyle = '#34d399'; g.lineWidth = 4; g.beginPath()
    for (let x = 0; x < 512; x += 4) { const p = x % 128; g.lineTo(x, 110 - (p > 50 && p < 58 ? 70 : p > 58 && p < 64 ? -30 : 0)) }
    g.stroke()
    g.strokeStyle = '#38bdf8'; g.lineWidth = 3; g.beginPath()
    for (let x = 0; x < 512; x += 4) g.lineTo(x, 230 + Math.sin(x / 18) * 22)
    g.stroke()
    g.font = 'bold 34px sans-serif'; g.fillStyle = '#64748b'; g.fillText('Observations not yet taken', 36, 300)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  }, [])
  return <mesh position={[0, 0, 0.031]}><planeGeometry args={[0.56, 0.35]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
}

function Room() {
  const wall = '#e9eef1'
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[12, 12]} /><meshStandardMaterial color="#c3ccd3" roughness={0.75} /></mesh>
      <mesh position={[0, 1.5, -2.3]} receiveShadow><planeGeometry args={[12, 3]} /><meshStandardMaterial color={wall} roughness={0.95} /></mesh>
      <mesh position={[-3.2, 1.5, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow><planeGeometry args={[8, 3]} /><meshStandardMaterial color="#e3e9ed" /></mesh>
      <mesh position={[3.2, 1.5, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow><planeGeometry args={[8, 3]} /><meshStandardMaterial color="#e3e9ed" /></mesh>
      <mesh position={[0, 3, 0]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[12, 8]} /><meshStandardMaterial color="#f7f9fa" /></mesh>
      {/* skirting + wall rail */}
      <mesh position={[0, 0.06, -2.29]}><boxGeometry args={[12, 0.12, 0.02]} /><meshStandardMaterial color="#9fb0bc" /></mesh>
      <mesh position={[0, 1.05, -2.27]}><boxGeometry args={[12, 0.05, 0.04]} /><meshStandardMaterial color="#5f8fb0" /></mesh>
      {/* window */}
      <group position={[-1.9, 1.75, -2.28]}>
        <mesh><boxGeometry args={[1.5, 1.2, 0.04]} /><meshStandardMaterial color="#cfd8dd" /></mesh>
        <mesh position={[0, 0, 0.025]}><planeGeometry args={[1.38, 1.08]} /><meshBasicMaterial color="#d9efff" toneMapped={false} /></mesh>
        {Array.from({ length: 10 }).map((_, i) => <mesh key={i} position={[0, 0.48 - i * 0.107, 0.03]}><boxGeometry args={[1.38, 0.045, 0.01]} /><meshStandardMaterial color="#f8fafc" /></mesh>)}
      </group>
      {/* ceiling light panels */}
      {[[-1, -0.5], [1, -0.5], [0, 1.2]].map(([x, z], i) => <mesh key={i} position={[x, 2.99, z]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[1.1, 0.5]} /><meshBasicMaterial color="#ffffff" /></mesh>)}
      {/* wall monitor */}
      <group position={[0.75, 2.05, -2.25]}>
        <RoundedBox args={[0.64, 0.43, 0.06]} radius={0.02}><meshStandardMaterial color="#1f2a33" /></RoundedBox>
        <MonitorScreen />
      </group>
      {/* hand rub dispenser */}
      <group position={[2.0, 1.35, -2.25]}>
        <RoundedBox args={[0.14, 0.26, 0.1]} radius={0.02}><meshStandardMaterial color="#f8fafc" /></RoundedBox>
        <mesh position={[0, -0.02, 0.051]}><planeGeometry args={[0.07, 0.09]} /><meshStandardMaterial color="#2dd4bf" /></mesh>
      </group>
      {/* sink cabinet */}
      <RoundedBox args={[1.0, 0.9, 0.55]} radius={0.02} position={[2.45, 0.45, -1.95]} castShadow receiveShadow><meshStandardMaterial color="#dde4e9" /></RoundedBox>
      {/* curtain */}
      <mesh position={[-3.0, 1.45, -0.6]} rotation={[0, Math.PI / 2.4, 0]} castShadow>
        <boxGeometry args={[1.8, 2.5, 0.03]} /><meshStandardMaterial color="#5fb7ad" roughness={1} />
      </mesh>
      {/* IV pole */}
      <group position={[-1.45, 0, -1.4]}>
        <mesh position={[0, 0.95, 0]} castShadow><cylinderGeometry args={[0.015, 0.015, 1.9]} /><meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.3} /></mesh>
        <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.25, 0.25, 0.03, 5]} /><meshStandardMaterial color="#94a3b8" metalness={0.6} /></mesh>
        <mesh position={[0.1, 1.7, 0]} castShadow><boxGeometry args={[0.12, 0.2, 0.03]} /><meshPhysicalMaterial color="#e0f2fe" transmission={0.5} transparent opacity={0.8} /></mesh>
      </group>
      {/* trolley with instruments */}
      <group position={[0.55, 0, 0.9]} rotation={[0, -0.3, 0]}>
        <RoundedBox args={[0.6, 0.04, 0.4]} radius={0.01} position={[0, 0.85, 0]} castShadow><meshStandardMaterial color="#e5e7eb" metalness={0.3} /></RoundedBox>
        {[[-0.27, -0.17], [0.27, -0.17], [-0.27, 0.17], [0.27, 0.17]].map(([x, z], i) => <mesh key={i} position={[x, 0.42, z]}><cylinderGeometry args={[0.012, 0.012, 0.84]} /><meshStandardMaterial color="#9ca3af" metalness={0.7} /></mesh>)}
        {/* stethoscope */}
        <mesh position={[-0.12, 0.88, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.08, 0.008, 8, 32]} /><meshStandardMaterial color="#1f2937" /></mesh>
        <mesh position={[-0.12, 0.885, 0.08]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.025, 0.025, 0.012, 24]} /><meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} /></mesh>
        {/* BP cuff + pulse oximeter + thermometer */}
        <RoundedBox args={[0.18, 0.03, 0.1]} radius={0.01} position={[0.12, 0.885, -0.05]}><meshStandardMaterial color="#334155" /></RoundedBox>
        <RoundedBox args={[0.05, 0.03, 0.04]} radius={0.008} position={[0.15, 0.885, 0.1]}><meshStandardMaterial color="#f8fafc" /></RoundedBox>
        <mesh position={[0.0, 0.88, 0.12]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.01, 0.01, 0.14]} /><meshStandardMaterial color="#f1f5f9" /></mesh>
      </group>
    </group>
  )
}

function CameraRig() {
  const { camera } = useThree()
  useFrame(state => {
    const t = state.clock.elapsedTime
    camera.position.set(CAM.x + Math.sin(t * 0.3) * 0.015, CAM.y + Math.sin(t * 0.5) * 0.008, CAM.z)
    camera.lookAt(-0.15, 1.15, -0.3)
  })
  return null
}

function FpsProbe() {
  const acc = useRef({ n: 0, t: 0 })
  useFrame((_, dt) => {
    acc.current.n++; acc.current.t += dt
    if (acc.current.t > 2) { levels.fps.push(acc.current.n / acc.current.t); if (levels.fps.length > 300) levels.fps.shift(); acc.current = { n: 0, t: 0 } }
  })
  return null
}

export default function Room3D({ patientName, examinerRole, patientSpeaking, examinerSpeaking, onReady }: {
  patientName: string; examinerRole: string; patientSpeaking: boolean; examinerSpeaking: boolean; onReady?: () => void
}) {
  const [bedTop, setBedTop] = useState(0.62)
  const [dpr, setDpr] = useState(1.25)
  return (
    <Canvas shadows dpr={dpr} camera={{ fov: 50, position: CAM.toArray(), near: 0.05, far: 40 }} gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05 }} className="!absolute inset-0">
      <PerformanceMonitor onDecline={() => setDpr(0.8)} onIncline={() => setDpr(1.25)} />
      <AdaptiveDpr pixelated={false} />
      <color attach="background" args={['#dfe6ea']} />
      <hemisphereLight args={['#ffffff', '#b8c4cc', 0.9]} />
      <directionalLight position={[-2.5, 4, 2.5]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}
        shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} />
      <pointLight position={[0.5, 2.6, 0.8]} intensity={6} distance={6} color="#fff6ea" />
      <CameraRig />
      <FpsProbe />
      <Room />
      <Suspense fallback={<Html center><div className="rounded-lg bg-white/90 px-3 py-2 text-sm text-slate-600 shadow">Loading characters…</div></Html>}>
        <Bed top={bedTop} />
        <Character url={`${import.meta.env.BASE_URL}models/patient.glb`} height={1.3} seated position={[-0.5, 0, 0.28]} rotY={0.12}
          speaking={patientSpeaking} level="patient" label={patientName} role="AI Patient" tone="ring-sky-400"
          onFitted={({ hipsY }) => { setBedTop(Math.max(0.45, Math.min(0.8, hipsY - 0.06))); onReady?.() }} />
        <Character url={`${import.meta.env.BASE_URL}models/examiner.glb`} height={1.68} position={[0.95, 0, -0.45]} rotY={-0.45}
          speaking={examinerSpeaking} level="examiner" label="Dr Koh" role={examinerRole} tone="ring-teal-400" />
        <ContactShadows position={[0, 0.005, 0]} opacity={0.35} scale={8} blur={2.2} far={2} resolution={512} frames={1} />
      </Suspense>
    </Canvas>
  )
}

useGLTF.preload(`${import.meta.env.BASE_URL}models/patient.glb`)
useGLTF.preload(`${import.meta.env.BASE_URL}models/examiner.glb`)
