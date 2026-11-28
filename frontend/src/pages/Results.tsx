import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertOctagon, ChevronDown, Info, MessageSquareQuote, RotateCcw, Trash2 } from 'lucide-react'
import { api, type Result, type ResultRow } from '../api'
import { ErrorBox, Notice, PageHeader, SourceBadge, Spinner, StatusChip, fmtTime } from '../components/ui'
import { MultimodalPanel, SessionReview } from '../components/SessionReview'
import { recordings } from '../media/recording'

export default function Results() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [r, setR] = useState<Result | null>(null)
  const [err, setErr] = useState('')
  const [showTranscript, setShowTranscript] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const recOffset = useRef(0)
  useEffect(() => { recordings.get(id).then(x => { recOffset.current = x?.startOffset ?? 0 }) }, [id])
  const seek = (t: number) => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = Math.max(0, t - recOffset.current); v.play().catch(() => {})
    v.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  useEffect(() => { api.result(id).then(setR).catch(e => setErr(e.message)) }, [id])

  const sections = useMemo(() => {
    const m = new Map<string, ResultRow[]>()
    r?.criteria.forEach(c => { if (!m.has(c.section)) m.set(c.section, []); m.get(c.section)!.push(c) })
    return [...m.entries()]
  }, [r])

  if (err) return <ErrorBox>{err}</ErrorBox>
  if (!r) return <Spinner label="Loading results" />
  const s = r.score
  const pct = s.percent ?? 0
  const critical = r.criteria.filter(c => s.critical_missed.includes(c.id))
  const group = (st: string[]) => r.criteria.filter(c => st.includes(c.status))

  return (
    <div className="space-y-6">
      <PageHeader title="Session results" subtitle={<>{r.station_title} · {r.mode === 'exam' ? 'Exam Simulation' : 'Lab Practice'} · <span className="capitalize">{r.discipline}</span>{r.duration_seconds ? ` · ${fmtTime(r.duration_seconds)}` : ''}</>}
        actions={<>
          <Link className="btn btn-primary" to={`/setup?station=${r.station_id}&mode=${r.mode}`}><RotateCcw className="h-4 w-4" /> Retry examination</Link>
          <button className="btn btn-danger" onClick={async () => { if (confirm('Delete this result and its transcript?')) { await api.deleteResult(r.id); nav('/') } }}><Trash2 className="h-4 w-4" /> Delete</button>
        </>} />

      {r.is_sample && (
        <Notice tone="sample" icon={<Info className="mt-0.5 h-4 w-4 shrink-0" />}>
          <strong>Sample demonstration.</strong> This transcript and feedback were written in advance for demonstration without API credentials. They are <strong>not live AI output</strong>. The score is still calculated deterministically from the criterion marks.
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card flex flex-col items-center p-6 text-center">
          <ScoreRing pct={pct} />
          <div className="mt-3 text-sm text-slate-600"><strong className="text-navy-900">{s.earned}</strong> of {s.assessable_possible} assessable marks{s.possible !== s.assessable_possible && ` (${s.possible} total)`}</div>
          <div className={`mt-3 chip ring-1 ${s.basis === 'official_rubric' ? 'bg-sky-50 text-sky-700 ring-sky-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>{s.basis === 'official_rubric' ? 'Uploaded rubric' : 'Formative checklist'}</div>
          <p className="mt-2 text-xs text-slate-500">{s.label}</p>
          {s.pass_mark != null && <p className="mt-1 text-xs text-slate-500">Pass mark stated in document: {s.pass_mark}</p>}
        </section>
        <section className="card p-6 lg:col-span-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat n={s.counts.met} label="Completed" cls="text-emerald-600" />
            <Stat n={s.counts.partial} label="Partial" cls="text-amber-600" />
            <Stat n={s.counts.not_demonstrated} label="Missed" cls="text-slate-600" />
            <Stat n={s.counts.incorrect} label="Incorrect" cls="text-rose-600" />
          </div>
          {critical.length > 0 && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4">
              <div className="flex items-center gap-2 font-semibold text-rose-800"><AlertOctagon className="h-4 w-4" /> Critical safety omissions</div>
              <ul className="mt-2 space-y-1 text-sm text-rose-900">{critical.map(c => <li key={c.id}>• {c.description} <span className="text-rose-600">({c.status.replace('_', ' ')})</span></li>)}</ul>
            </div>
          )}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Feedback title="Communication" text={r.communication_feedback} />
            <Feedback title="Clinical reasoning" text={r.clinical_reasoning_feedback} />
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="font-bold">Recommended improvements</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">{r.improvements.map((x, i) => <li key={i} className="flex gap-2"><span className="text-teal-600">→</span>{x}</li>)}</ul>
        </section>
        <section className="card p-5">
          <h2 className="font-bold">Missed steps</h2>
          {group(['not_demonstrated']).length === 0 ? <p className="mt-3 text-sm text-slate-500">None.</p> :
            <ul className="mt-3 space-y-1.5 text-sm text-slate-700">{group(['not_demonstrated']).map(c => <li key={c.id}>• {c.description}</li>)}</ul>}
          {r.incorrect_procedures.length > 0 && <>
            <h3 className="mt-4 text-sm font-bold text-rose-700">Incorrectly described</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-rose-800">{r.incorrect_procedures.map((x, i) => <li key={i}>• {x}</li>)}</ul>
          </>}
        </section>
        <section className="card p-5">
          <h2 className="font-bold">Suggested next session</h2>
          <p className="mt-3 text-sm text-slate-700">{r.next_session}</p>
          <Link to={`/setup?station=${r.station_id}&mode=lab`} className="btn btn-ghost mt-4 w-full">Practise in Lab Mode</Link>
        </section>
      </div>

      {!r.is_sample && <SessionReview r={r} videoRef={videoRef} seek={seek} />}
      <MultimodalPanel r={r} />

      <section className="card p-5">
        <h2 className="mb-4 font-bold">Criterion-by-criterion breakdown</h2>
        <div className="space-y-5">
          {sections.map(([sec, rows]) => (
            <div key={sec}>
              <div className="label">{sec}</div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {rows.map(c => (
                  <div key={c.id} className="grid gap-2 p-3 sm:grid-cols-12 sm:items-start">
                    <div className="sm:col-span-6">
                      <div className="text-sm font-medium text-navy-900">{c.description}{c.critical && <span className="chip ml-2 bg-rose-50 text-rose-700 ring-1 ring-rose-200">Critical</span>}</div>
                      <div className="mt-1 text-xs text-slate-500">{c.feedback}</div>
                      {c.evidence.map(ev => {
                        const t = r.transcript[ev.turn]?.t
                        return (
                          <button key={ev.turn} onClick={() => t != null && seek(t)} disabled={t == null} className="mt-1.5 flex items-start gap-1.5 text-left text-xs italic text-slate-600 enabled:hover:text-teal-700">
                            <MessageSquareQuote className="mt-px h-3.5 w-3.5 shrink-0 text-teal-600" />“{ev.text}” <span className="not-italic text-slate-400">({t != null ? `▶ ${fmtTime(t)}` : `turn ${ev.turn}`})</span>
                          </button>
                        )
                      })}
                      {c.source_ref && <div className="mt-1 text-[11px] text-slate-400">Source: “{c.source_ref}”</div>}
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-3"><StatusChip status={c.status} /><SourceBadge source={c.source} /></div>
                    <div className="text-sm font-semibold sm:col-span-3 sm:text-right">{c.awarded ?? '–'} / {c.max ?? '–'}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <button className="flex w-full items-center justify-between font-bold" onClick={() => setShowTranscript(v => !v)} aria-expanded={showTranscript}>
          Full transcript ({r.transcript.length} turns) <ChevronDown className={`h-4 w-4 transition ${showTranscript ? 'rotate-180' : ''}`} />
        </button>
        {showTranscript && (
          <ol className="mt-4 space-y-1.5 text-sm">
            {r.transcript.map((t, i) => (
              <li key={i} className="flex gap-2"><span className="w-8 shrink-0 text-right text-xs text-slate-400">{i}</span>
                <span className={`w-20 shrink-0 text-xs font-semibold uppercase ${t.speaker === 'student' ? 'text-navy-900' : t.speaker === 'patient' ? 'text-sky-700' : 'text-teal-700'}`}>{t.speaker === 'mentor' ? (r.mode === 'lab' ? 'mentor' : 'examiner') : t.speaker === 'student' ? 'you' : t.speaker}</span>
                <span className="text-slate-700">{t.text}</span></li>
            ))}
          </ol>
        )}
      </section>

      <Notice icon={<Info className="mt-0.5 h-4 w-4 shrink-0" />}>
        <strong>Limitations.</strong> MediSim assesses what you <em>said</em>, i.e. verbal procedural knowledge and communication. It cannot assess palpation pressure, manual dexterity, instrument handling or bedside technique, and it does not certify clinical competence.
        Criterion judgements are AI-generated formative feedback; the score is calculated deterministically from those judgements and the criterion marks. External guideline verification was not performed.
      </Notice>
    </div>
  )
}

function ScoreRing({ pct }: { pct: number }) {
  const r = 52, c = 2 * Math.PI * r
  const color = pct >= 75 ? '#059669' : pct >= 50 ? '#d97706' : '#e11d48'
  return (
    <div className="relative h-36 w-36">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#e2e8f0" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset 1s ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center"><div><div className="text-3xl font-extrabold text-navy-900">{pct}%</div><div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">practice score</div></div></div>
    </div>
  )
}
const Stat = ({ n, label, cls }: { n: number; label: string; cls: string }) => (
  <div className="rounded-xl bg-slate-50 p-3 text-center"><div className={`text-2xl font-bold ${cls}`}>{n}</div><div className="text-xs text-slate-500">{label}</div></div>
)
const Feedback = ({ title, text }: { title: string; text: string }) => (
  <div className="rounded-xl bg-slate-50 p-4"><div className="label">{title}</div><p className="text-sm text-slate-700">{text}</p></div>
)
