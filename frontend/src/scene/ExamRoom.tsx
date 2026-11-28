import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { IllustratedExaminer, IllustratedHands, IllustratedPatient, IllustratedRoom } from './Illustrated'
import { ACTION_LABEL, ART_ALIAS, type ActionEvent, type VisualAction } from './types'

const Room3D = lazy(() => import('./Room3D'))

class GLBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

export type Models = { patient: string; examiner: string }

/** Picks the character models that fit the station's patient (models live in /models, not committed; see README). */
export function useModels(sex?: 'male' | 'female', age?: number) {
  const [m, setM] = useState<Models | null | false>(null)
  useEffect(() => {
    if (!sex) return
    const base = `${import.meta.env.BASE_URL}models/`
    const exists = (n: string) => fetch(`${base}${n}.glb`, { method: 'HEAD' })
      .then(r => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')).catch(() => false)
    const first = async (names: string[]) => { for (const n of names) if (await exists(n)) return `${base}${n}.glb`; return null }
    const patientCandidates = sex === 'female' ? ['patient_older_female']
      : (age ?? 30) >= 50 ? ['patient_older_male', 'patient_young_male', 'patient'] : ['patient_young_male', 'patient_older_male', 'patient']
    const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()
    Promise.all([first(patientCandidates), first(['examiner_female', 'examiner_male', 'examiner'])])
      .then(([p, e]) => setM(gl && p && e ? { patient: p, examiner: e } : false))
  }, [sex, age])
  return m
}

/** Returns the URL of /scene/<name>.png if it exists, otherwise null (illustrated fallback). */
function useAsset(name: string): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    const src = `${import.meta.env.BASE_URL}scene/${name}.png`
    const img = new Image()
    img.onload = () => setUrl(src)
    img.onerror = () => setUrl(null)
    img.src = src
  }, [name])
  return url
}

export function useSceneAssets(sex: 'male' | 'female') {
  const room = useAsset('room')
  const patient = useAsset(sex === 'male' ? 'patient_male' : 'patient_female')
  const examiner = useAsset('examiner')
  const photo = !!(room && patient && examiner)
  return { room, patient, examiner, photo, ready: room !== undefined && patient !== undefined && examiner !== undefined }
}

const HAND_POS: Partial<Record<VisualAction, { left: string; height: string }>> = {
  hand_hygiene: { left: '50%', height: '46%' },
  inspection: { left: '38%', height: '52%' },
  palpation: { left: '34%', height: '50%' },
  percussion: { left: '34%', height: '50%' },
  auscultation: { left: '33%', height: '56%' },
  pulse: { left: '36%', height: '46%' },
  blood_pressure: { left: '38%', height: '50%' },
  positioning: { left: '38%', height: '46%' },
}

function Hands({ event }: { event: ActionEvent | null }) {
  const action: VisualAction = event?.action ?? 'none'
  const art = ART_ALIAS[action]
  const own = useAsset(`hand_${action}`)
  const alias = useAsset(`hand_${art}`)
  const photo = own || alias
  const pos = HAND_POS[art] ?? { left: '40%', height: '50%' }
  const shown = action !== 'none'
  return (
    <div className={`pointer-events-none absolute bottom-0 z-20 aspect-[10/7] -translate-x-1/2 transition-all duration-300 ease-out ${shown ? 'translate-y-0 opacity-100' : 'translate-y-[40%] opacity-0'}`}
      style={{ left: pos.left, height: pos.height }}>
      {shown && (photo ? <img src={photo} alt="" className="h-full w-full object-contain object-bottom drop-shadow-2xl" /> : <IllustratedHands action={art} />)}
      {shown && event && (
        <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
          {ACTION_LABEL[action]}{event.location ? ` · ${event.location}` : ''}{event.instrument ? ` · ${event.instrument}` : ''} · visual cue only, not scored
        </span>
      )}
    </div>
  )
}

function NameTag({ name, role, speaking, tone, mood }: { name: string; role: string; speaking: boolean; tone: 'patient' | 'mentor'; mood?: string }) {
  return (
    <div className={`flex items-center gap-2 whitespace-nowrap rounded-xl bg-black/55 px-3 py-1.5 text-white shadow-lg backdrop-blur transition ${speaking ? (tone === 'patient' ? 'ring-2 ring-sky-400' : 'ring-2 ring-teal-400') : ''}`}>
      {speaking
        ? <span className="eq inline-flex h-3.5 items-end gap-0.5">{[0, 1, 2, 3].map(i => <span key={i} className={`block h-3.5 w-1 rounded ${tone === 'patient' ? 'bg-sky-300' : 'bg-teal-300'}`} />)}</span>
        : <span className="h-2 w-2 rounded-full bg-white/50" />}
      <span className="text-sm font-semibold">{name}</span>
      <span className="text-[11px] text-white/70">{role}</span>
      {mood && <span className="rounded-full bg-white/15 px-1.5 text-[10px]">{mood}</span>}
    </div>
  )
}

export function ExamRoom(props: {
  sex: 'male' | 'female'; patientName: string; patientMood?: string; examinerRole: string
  patientSpeaking: boolean; examinerSpeaking: boolean; action: ActionEvent | null; children?: ReactNode
  levelRef?: (el: HTMLDivElement | null) => void
  use3D?: boolean; on3DFail?: () => void; models?: Models | null | false
}) {
  const a = useSceneAssets(props.sex)
  const [ready3D, setReady3D] = useState(false)
  if (props.use3D && props.models) {
    return (
      <div ref={props.levelRef} className="exam-room absolute inset-0 overflow-hidden bg-slate-300">
        <GLBoundary onFail={() => props.on3DFail?.()}>
          <Suspense fallback={<div className="absolute inset-0 grid place-items-center text-sm text-slate-600">Loading 3D examination room…</div>}>
            <Room3D patientUrl={props.models.patient} examinerUrl={props.models.examiner} patientName={props.patientName} examinerRole={props.examinerRole} patientSpeaking={props.patientSpeaking}
              examinerSpeaking={props.examinerSpeaking} onReady={() => setReady3D(true)} />
          </Suspense>
        </GLBoundary>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-1/4 bg-gradient-to-t from-black/40 to-transparent" />
        <Hands event={props.action} />
        {ready3D && (
          <span className="absolute left-4 top-[84px] z-30 max-w-[45%] rounded-md bg-black/45 px-2 py-1 text-[10px] text-white/85 backdrop-blur">
            3D room · Mixamo characters chosen to fit the patient · skeletal animation and voice-driven motion · no facial lip-sync
          </span>
        )}
        {props.children}
      </div>
    )
  }
  return (
    <div ref={props.levelRef} className="exam-room absolute inset-0 overflow-hidden bg-slate-300">
      {a.room ? <img src={a.room} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <IllustratedRoom />}

      {/* Patient on the examination bed */}
      <div className={`char char-p absolute bottom-[2%] left-[6%] z-10 h-[78%] w-[40%] ${props.patientSpeaking ? 'is-speaking' : ''}`}>
        {a.patient ? <img src={a.patient} alt={`Simulated patient ${props.patientName}`} className="h-full w-full object-contain object-bottom" />
          : <IllustratedPatient sex={props.sex} />}
        <div className="absolute bottom-[17%] left-1/2 z-20 -translate-x-1/2">
          <NameTag name={props.patientName} role="AI Patient" speaking={props.patientSpeaking} tone="patient" mood={props.patientMood} />
        </div>
      </div>

      {/* Examiner standing beside the bed */}
      <div className={`char char-e absolute bottom-0 right-[9%] z-10 h-[90%] w-[26%] ${props.examinerSpeaking ? 'is-speaking' : ''}`}>
        {a.examiner ? <img src={a.examiner} alt="Simulated examiner Dr Koh" className="h-full w-full object-contain object-bottom" />
          : <IllustratedExaminer />}
        <div className="absolute bottom-[17%] left-1/2 z-20 -translate-x-1/2">
          <NameTag name="Dr Koh" role={props.examinerRole} speaking={props.examinerSpeaking} tone="mentor" />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-1/3 bg-gradient-to-t from-black/45 to-transparent" />
      <Hands event={props.action} />
      {a.ready && (
        <span className="absolute left-4 top-[84px] z-30 max-w-[45%] rounded-md bg-black/45 px-2 py-1 text-[10px] text-white/85 backdrop-blur">
          {a.photo ? 'AI-generated photorealistic stills with speaking animation · not live video'
            : 'Illustrated fallback scene · run scripts/generate_scene_assets.py for photorealistic characters'}
        </span>
      )}
      {props.children}
    </div>
  )
}
