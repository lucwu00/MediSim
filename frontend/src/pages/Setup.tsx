import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardList, Eye, EyeOff, FlaskConical, Lightbulb, Play, Timer } from 'lucide-react'
import { api, type Discipline, type Mode, type Station } from '../api'
import { ErrorBox, PageHeader, Spinner } from '../components/ui'

export default function Setup() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [stations, setStations] = useState<Station[] | null>(null)
  const [stationId, setStationId] = useState(params.get('station') ?? 'respiratory-demo')
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) || 'lab')
  const [discipline, setDiscipline] = useState<Discipline>('medicine')
  const [minutes, setMinutes] = useState(8)
  const [err, setErr] = useState('')

  useEffect(() => { api.stations().then(s => setStations(s.filter(x => x.confirmed))).catch(e => setErr(e.message)) }, [])
  const station = stations?.find(s => s.id === stationId)
  useEffect(() => { if (station) setMinutes(station.config.time_limit_minutes || 8) }, [station])

  // Demo convenience: switching discipline selects that discipline's preloaded station.
  const pickDiscipline = (d: Discipline) => {
    setDiscipline(d)
    const demo = d === 'nursing' ? 'nursing-vitals-demo' : 'respiratory-demo'
    if (stationId === 'respiratory-demo' || stationId === 'nursing-vitals-demo') setStationId(demo)
  }
  useEffect(() => { if (station?.config.discipline === 'nursing') setDiscipline('nursing'); else if (station?.config.discipline === 'medicine') setDiscipline('medicine') }, [station])

  const begin = () => nav(`/room?station=${stationId}&mode=${mode}&discipline=${discipline}&minutes=${minutes}`)

  return (
    <div>
      <PageHeader title="Simulation setup" subtitle="Choose a station and how you want to practise." />
      <ErrorBox>{err}</ErrorBox>
      {!stations ? <Spinner label="Loading stations" /> : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <section className="card p-5">
              <span className="label">1 · Examination station</span>
              <div className="grid gap-3 sm:grid-cols-2">
                {stations.map(s => (
                  <button key={s.id} onClick={() => setStationId(s.id)}
                    className={`rounded-xl border p-4 text-left transition ${stationId === s.id ? 'border-teal-500 bg-teal-50/50 ring-2 ring-teal-500/20' : 'border-slate-200 hover:border-slate-300'}`}>
                    <div className="font-semibold">{s.config.title}</div>
                    <div className="mt-1 line-clamp-2 text-xs text-slate-500">{s.config.summary}</div>
                  </button>
                ))}
              </div>
            </section>
            <section className="card p-5">
              <span className="label">2 · Mode</span>
              <div className="grid gap-3 sm:grid-cols-2">
                <ModeCard active={mode === 'lab'} onClick={() => setMode('lab')} icon={<FlaskConical className="h-5 w-5" />} title="Lab Practice Mode"
                  points={[[ClipboardList, 'Visible checklist & live progress'], [Lightbulb, 'Mentor guidance, hints & corrections'], [Timer, 'No compulsory time limit']]} />
                <ModeCard active={mode === 'exam'} onClick={() => setMode('exam')} icon={<Timer className="h-5 w-5" />} title="Exam Simulation Mode"
                  points={[[EyeOff, 'No checklist, hints or coaching'], [Timer, 'Countdown with automatic finish'], [Eye, 'Detailed assessment after the station']]} />
              </div>
            </section>
          </div>
          <section className="card h-fit space-y-5 p-5">
            <div>
              <span className="label">3 · Discipline</span>
              <div className="flex gap-2">
                {(['medicine', 'nursing'] as const).map(d => <button key={d} onClick={() => pickDiscipline(d)} className={`btn flex-1 capitalize ${discipline === d ? 'btn-primary' : 'btn-ghost'}`}>{d}</button>)}
              </div>
            </div>
            <div>
              <label htmlFor="min" className="label">4 · Duration {mode === 'lab' && '(optional guide)'}</label>
              <div className="flex items-center gap-3">
                <input id="min" type="range" min={3} max={20} value={minutes} onChange={e => setMinutes(Number(e.target.value))} className="flex-1 accent-teal-600" />
                <span className="w-16 text-right font-semibold">{minutes} min</span>
              </div>
            </div>
            {station && <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><strong className="text-slate-800">Candidate instructions:</strong> {station.config.candidate_instructions}</div>}
            <button className="btn btn-primary w-full py-3" disabled={!station} onClick={begin}><Play className="h-4 w-4" /> Enter examination room</button>
          </section>
        </div>
      )}
    </div>
  )
}

function ModeCard({ active, onClick, icon, title, points }: { active: boolean; onClick: () => void; icon: ReactNode; title: string; points: [typeof Timer, string][] }) {
  return (
    <button onClick={onClick} className={`rounded-xl border p-4 text-left transition ${active ? 'border-teal-500 bg-teal-50/50 ring-2 ring-teal-500/20' : 'border-slate-200 hover:border-slate-300'}`}>
      <div className="flex items-center gap-2 font-semibold text-navy-900"><span className="text-teal-600">{icon}</span>{title}</div>
      <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
        {points.map(([I, t]) => <li key={t} className="flex items-center gap-2"><I className="h-3.5 w-3.5 text-slate-400" />{t}</li>)}
      </ul>
    </button>
  )
}
