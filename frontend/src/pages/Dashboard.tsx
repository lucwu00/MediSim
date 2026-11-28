import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ClipboardCheck, FileUp, FlaskConical, GraduationCap, Mic, ShieldCheck, Timer, Trash2 } from 'lucide-react'
import { api, type Health, type ResultSummary, type Station } from '../api'
import { ErrorBox, Notice, Spinner, fmtDate } from '../components/ui'

export default function Dashboard() {
  const nav = useNavigate()
  const [health, setHealth] = useState<Health | null>(null)
  const [stations, setStations] = useState<Station[]>([])
  const [results, setResults] = useState<ResultSummary[]>([])
  const [err, setErr] = useState('')
  const [loadingSample, setLoadingSample] = useState(false)

  const load = () => Promise.all([api.health(), api.stations(), api.results()])
    .then(([h, s, r]) => { setHealth(h); setStations(s); setResults(r) })
    .catch(e => setErr(e.message))
  useEffect(() => { load() }, [])

  const openSample = async () => {
    setLoadingSample(true)
    try { const r = await api.sample(); nav(`/results/${r.id}`) } catch (e) { setErr((e as Error).message) } finally { setLoadingSample(false) }
  }

  return (
    <div className="space-y-8">
      <section className="card relative overflow-hidden p-6 sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-100/70 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-40 h-60 w-60 rounded-full bg-sky-100/70 blur-3xl" />
        <div className="relative max-w-2xl">
          <span className="chip bg-teal-50 text-teal-700 ring-1 ring-teal-200"><GraduationCap className="h-3.5 w-3.5" /> For medical &amp; nursing students</span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-navy-900 sm:text-5xl">
            Practise with AI.<br /><span className="text-teal-600">Perform with Confidence.</span>
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Turn your OSCE guides and clinical skills checklists into voice-powered examination stations, with an AI patient, an AI mentor or examiner, and structured feedback.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/setup?mode=lab" className="btn btn-primary px-5 py-3"><FlaskConical className="h-4 w-4" /> Start practice</Link>
            <Link to="/setup?mode=exam" className="btn btn-navy px-5 py-3"><Timer className="h-4 w-4" /> Start mock examination</Link>
            <Link to="/materials" className="btn btn-ghost px-5 py-3"><FileUp className="h-4 w-4" /> Upload materials</Link>
          </div>
        </div>
      </section>

      <ErrorBox>{err}</ErrorBox>
      {health && !health.openai_configured && (
        <Notice tone="warn">
          <strong>Live AI is not configured.</strong> Add <code>OPENAI_API_KEY</code> to <code>backend/.env</code> to enable voice simulation, document extraction and assessment.
          Meanwhile you can open a <button onClick={openSample} className="font-semibold underline" disabled={loadingSample}>pre-written sample session</button> (clearly labelled, not live AI output).
        </Notice>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { icon: Mic, t: 'Voice-first stations', d: 'Talk to a realistic AI patient in real time. Describe examination manoeuvres aloud and receive fixed, consistent findings.' },
          { icon: ClipboardCheck, t: 'Rubric-faithful scoring', d: 'Your uploaded marking criteria are preserved. Scores are calculated deterministically from criterion-level marks.' },
          { icon: ShieldCheck, t: 'Safe by design', d: 'Synthetic patients only, no audio stored, and every AI-generated item is clearly labelled.' },
        ].map(({ icon: Icon, t, d }) => (
          <div key={t} className="card p-5">
            <Icon className="h-5 w-5 text-teal-600" />
            <div className="mt-3 font-semibold text-navy-900">{t}</div>
            <p className="mt-1 text-sm text-slate-500">{d}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold text-navy-900">Examination stations</h2>
            <Link to="/materials" className="text-sm font-semibold text-teal-700 hover:underline">Manage</Link>
          </div>
          {!health && !err ? <Spinner label="Loading" /> : (
            <ul className="divide-y divide-slate-100">
              {stations.map(s => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-navy-900">{s.config.title}</div>
                    <div className="text-xs text-slate-500">
                      {s.origin === 'builtin' ? 'Preloaded demo' : s.filename} · {s.config.rubric.criteria.length} criteria ·{' '}
                      {s.config.rubric.type === 'official' ? 'Uploaded rubric' : 'Formative checklist'}
                      {!s.confirmed && <span className="ml-1 font-semibold text-amber-600">· needs review</span>}
                    </div>
                  </div>
                  <Link to={s.confirmed ? `/setup?station=${s.id}` : `/materials?review=${s.id}`} className="btn btn-ghost shrink-0 px-3 py-1.5">
                    {s.confirmed ? 'Start' : 'Review'} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-4 font-bold text-navy-900">Recent results</h2>
          {results.length === 0 ? <p className="text-sm text-slate-500">No sessions yet. Your completed stations will appear here.</p> : (
            <ul className="divide-y divide-slate-100">
              {results.slice(0, 8).map(r => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                  <Link to={`/results/${r.id}`} className="min-w-0 flex-1 hover:text-teal-700">
                    <div className="truncate font-medium">{r.station_title}{r.is_sample && <span className="chip ml-2 bg-violet-50 text-violet-700 ring-1 ring-violet-200">Sample</span>}</div>
                    <div className="text-xs text-slate-500">{r.mode === 'exam' ? 'Exam simulation' : 'Lab practice'} · {fmtDate(r.created_at)}</div>
                  </Link>
                  <div className="text-right">
                    <div className="text-lg font-bold text-navy-900">{r.score.percent ?? '–'}%</div>
                    <div className="text-[11px] text-slate-500">{r.score.earned}/{r.score.possible}</div>
                  </div>
                  <button aria-label="Delete result" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    onClick={async () => { await api.deleteResult(r.id); load() }}><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
