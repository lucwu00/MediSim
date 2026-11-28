import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, FileText, Info, Trash2, Upload } from 'lucide-react'
import { api, type Discipline, type Station, type StationConfig } from '../api'
import { ErrorBox, Notice, PageHeader, SourceBadge, Spinner } from '../components/ui'

export default function Materials() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const [stations, setStations] = useState<Station[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [discipline, setDiscipline] = useState<Discipline>('medicine')
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [review, setReview] = useState<Station | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const load = () => api.stations().then(setStations).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  useEffect(() => {
    const id = params.get('review')
    if (id) api.station(id).then(setReview).catch(e => setErr(e.message))
    else setReview(null)
  }, [params])

  const upload = async () => {
    if (!file) return
    setBusy(true); setErr('')
    try {
      const s = await api.upload(file, discipline)
      setFile(null); if (inputRef.current) inputRef.current.value = ''
      await load(); setParams({ review: s.id })
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  if (review) return <Review station={review} onBack={() => setParams({})} onSaved={s => { setReview(s); load() }} onStart={() => nav(`/setup?station=${review.id}`)} />

  return (
    <div>
      <PageHeader title="Examination materials" subtitle="Upload a practical examination guide, lecture notes, clinical skills checklist or OSCE marking rubric. MediSim extracts the station and lets you confirm it before you practise." />
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-6 lg:col-span-3">
          <h2 className="mb-4 font-bold">Upload a document</h2>
          <label
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFile(f) }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center transition hover:border-teal-400 hover:bg-teal-50/40">
            <Upload className="h-8 w-8 text-teal-600" />
            <span className="mt-3 font-semibold">{file ? file.name : 'Drop a PDF or text file here, or click to browse'}</span>
            <span className="mt-1 text-xs text-slate-500">PDF, TXT or MD · up to 15 MB · text-based PDFs only</span>
            <input ref={inputRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" className="sr-only" onChange={e => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">Discipline</span>
              <div className="flex gap-2">
                {(['medicine', 'nursing'] as const).map(d => (
                  <button key={d} onClick={() => setDiscipline(d)} className={`btn flex-1 capitalize ${discipline === d ? 'btn-primary' : 'btn-ghost'}`}>{d}</button>
                ))}
              </div>
            </div>
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} className="mt-0.5 h-4 w-4 accent-teal-600" />
            <span>I confirm this document contains <strong>no real patient records or personally identifiable clinical information</strong>. It will be sent to OpenAI for processing.</span>
          </label>
          <div className="mt-5 flex items-center gap-3">
            <button className="btn btn-primary" disabled={!file || !ack || busy} onClick={upload}>
              {busy ? <Spinner label="Extracting station (≈20–60 s)…" /> : <><FileText className="h-4 w-4" /> Extract examination station</>}
            </button>
          </div>
          <div className="mt-4"><ErrorBox>{err}</ErrorBox></div>
        </section>

        <section className="card p-6 lg:col-span-2">
          <h2 className="mb-4 font-bold">Your stations</h2>
          <ul className="space-y-3">
            {stations.map(s => (
              <li key={s.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{s.config.title}</div>
                    <div className="text-xs text-slate-500">{s.origin === 'builtin' ? 'Preloaded demonstration' : s.filename}</div>
                  </div>
                  {s.confirmed ? <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">Confirmed</span>
                    : <span className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200">Needs review</span>}
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setParams({ review: s.id })}>Review</button>
                  {s.confirmed && <Link className="btn btn-primary px-3 py-1.5 text-xs" to={`/setup?station=${s.id}`}>Start</Link>}
                  {s.origin !== 'builtin' && (
                    <button className="btn btn-danger ml-auto px-3 py-1.5 text-xs" onClick={async () => {
                      if (confirm('Delete this material, its extracted text and its results? This cannot be undone.')) { await api.deleteStation(s.id); load() }
                    }}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function Review({ station, onBack, onSaved, onStart }: { station: Station; onBack: () => void; onSaved: (s: Station) => void; onStart: () => void }) {
  const [cfg, setCfg] = useState<StationConfig>(station.config)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const builtin = station.origin === 'builtin'
  useEffect(() => setCfg(station.config), [station])

  const setCrit = (i: number, patch: Partial<StationConfig['rubric']['criteria'][number]>) =>
    setCfg(c => ({ ...c, rubric: { ...c.rubric, criteria: c.rubric.criteria.map((x, j) => (j === i ? { ...x, ...patch } : x)) } }))

  const save = async (confirmed: boolean) => {
    setSaving(true); setErr('')
    try { onSaved(await api.updateStation(station.id, cfg, confirmed)) } catch (e) { setErr((e as Error).message) } finally { setSaving(false) }
  }
  const total = cfg.rubric.criteria.reduce((a, c) => a + (c.marks ?? 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader title={cfg.title} subtitle={cfg.summary}
        actions={<>
          <button className="btn btn-ghost" onClick={onBack}>Back</button>
          {!builtin && <button className="btn btn-ghost" disabled={saving} onClick={() => save(station.confirmed)}>Save edits</button>}
          {!builtin && !station.confirmed && <button className="btn btn-primary" disabled={saving} onClick={() => save(true)}><CheckCircle2 className="h-4 w-4" /> Confirm criteria</button>}
          {station.confirmed && <button className="btn btn-primary" onClick={onStart}>Generate simulation</button>}
        </>} />
      <ErrorBox>{err}</ErrorBox>

      <div className="grid gap-3">
        {cfg.rubric.type === 'official'
          ? <Notice icon={<Info className="mt-0.5 h-4 w-4 shrink-0" />}>Marking criteria were found in your document and are preserved with their original mark allocations. Practice scores use these marks but are <strong>not an official examination result</strong>.</Notice>
          : <Notice tone="warn" icon={<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}>{builtin ? 'This demo station uses a MediSim sample rubric.' : 'No marking scheme was found in the document.'} Scores are a <strong>formative practice checklist</strong>, not an institutional mark.</Notice>}
        {(cfg.extraction_notes ?? []).map(n => <Notice key={n} tone="warn" icon={<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}>{n}</Notice>)}
        <Notice icon={<Info className="mt-0.5 h-4 w-4 shrink-0" />}>External guideline verification (WHO, MOH Singapore, NICE) has <strong>not been performed</strong> for this station. Your uploaded material is treated as the authority.</Notice>
        {!builtin && !station.confirmed && <Notice tone="warn">Review the extracted criteria below. You can edit wording, marks and critical flags, then confirm before starting.</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Marking criteria</h2>
            <span className="text-sm text-slate-500">{cfg.rubric.criteria.length} criteria · {total} marks</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-2">Criterion</th><th className="w-20 px-2">Marks</th><th className="w-20 px-2">Critical</th><th className="w-32 pl-2">Source</th>
              </tr></thead>
              <tbody>
                {cfg.rubric.criteria.map((c, i) => (
                  <tr key={c.id} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-2">
                      <div className="text-[11px] font-semibold text-slate-400">{c.id} · {c.section}</div>
                      {builtin ? <div>{c.description}</div> : <textarea className="input mt-1 min-h-[2.5rem] resize-y py-1.5" value={c.description} onChange={e => setCrit(i, { description: e.target.value })} />}
                      {c.source_ref && <div className={`mt-1 text-xs italic ${c.source_ref_verified ? 'text-slate-500' : 'text-amber-700'}`}>“{c.source_ref}”{!c.source_ref_verified && ' (not matched verbatim)'}</div>}
                    </td>
                    <td className="px-2 py-2">{builtin ? c.marks : <input type="number" min={0} step={0.5} className="input py-1.5" value={c.marks ?? ''} onChange={e => setCrit(i, { marks: e.target.value === '' ? null : Number(e.target.value) })} />}</td>
                    <td className="px-2 py-2"><input type="checkbox" disabled={builtin} checked={c.critical} onChange={e => setCrit(i, { critical: e.target.checked })} className="h-4 w-4 accent-rose-600" aria-label="Critical step" /></td>
                    <td className="py-2 pl-2"><SourceBadge source={c.source} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-2 font-bold">Simulated patient</h2>
            <div className="text-sm"><strong>{cfg.patient.name}</strong>, {cfg.patient.age}, {cfg.patient.sex} · {cfg.patient.occupation}</div>
            <p className="mt-2 text-sm text-slate-600">{cfg.patient.presenting_complaint}</p>
            <p className="mt-2 text-xs text-slate-500">Emotional state: {cfg.patient.emotional_state}</p>
            <p className="mt-2 text-[11px] text-slate-400">Patient details are fictional and hidden from you during the station.</p>
          </section>
          <section className="card p-5">
            <h2 className="mb-2 font-bold">Station details</h2>
            <div className="mb-3 flex items-center gap-2 text-sm">Time limit: <strong>{cfg.time_limit_minutes} min</strong> <SourceBadge source={cfg.time_limit_source} /></div>
            <Group title="Learning objectives" items={cfg.learning_objectives} />
            <Group title="Required equipment" items={cfg.equipment} />
            <Group title="Communication requirements" items={cfg.communication_requirements} />
            <div className="mt-3 text-xs text-slate-500">{cfg.findings.length} fixed examination findings prepared (hidden until elicited).</div>
          </section>
          {cfg.source_references.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-2 font-bold">Source references</h2>
              <ul className="space-y-2 text-xs text-slate-600">{cfg.source_references.map((r, i) => <li key={i}><strong>{r.label}:</strong> “{r.excerpt}”</li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function Group({ title, items }: { title: string; items: { text: string; source: 'document' | 'generated' }[] }) {
  if (!items.length) return null
  return (
    <div className="mt-3">
      <div className="label">{title}</div>
      <ul className="space-y-1.5 text-sm">{items.map((x, i) => <li key={i} className="flex items-start justify-between gap-2"><span>{x.text}</span><SourceBadge source={x.source} /></li>)}</ul>
    </div>
  )
}
