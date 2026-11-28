import { useEffect, useState, type RefObject } from 'react'
import { Activity, Camera, Clock, Download, Film, Gauge, MessageCircle, Trash2 } from 'lucide-react'
import type { Result } from '../api'
import { recordings, type StoredRecording } from '../media/recording'
import { fmtTime } from './ui'

/** Local recording player (IndexedDB) with timeline navigation. */
export function useRecording(id: string) {
  const [rec, setRec] = useState<StoredRecording | null | undefined>(undefined)
  const [url, setUrl] = useState('')
  useEffect(() => {
    let u = ''
    recordings.get(id).then(r => { setRec(r ?? null); if (r) { u = URL.createObjectURL(r.blob); setUrl(u) } })
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [id])
  return { rec, url, remove: async () => { await recordings.delete(id); setRec(null); setUrl('') } }
}

const TYPE_STYLE: Record<string, string> = {
  student: 'bg-navy-900', patient: 'bg-sky-500', mentor: 'bg-teal-500', action: 'bg-violet-500', finding: 'bg-emerald-500',
  vision: 'bg-amber-500', interruption: 'bg-rose-500', recording: 'bg-slate-400', camera: 'bg-slate-400',
}

export function SessionReview({ r, videoRef, seek }: { r: Result; videoRef: RefObject<HTMLVideoElement | null>; seek: (t: number) => void }) {
  const { rec, url, remove } = useRecording(r.id)
  const turns = r.transcript.map((t, i) => ({ t: t.t ?? null, type: t.speaker, label: `${t.speaker === 'mentor' ? 'Examiner' : t.speaker === 'student' ? 'You' : 'Patient'}: ${t.text}`, i }))
    .filter(x => x.t != null && x.type !== 'system') as { t: number; type: string; label: string; i: number }[]
  const timeline = [...turns, ...(r.events ?? []).map(e => ({ ...e, i: -1 }))].sort((a, b) => a.t - b.t)
  const duration = Math.max(r.duration_seconds ?? 0, ...timeline.map(x => x.t), 1)
  const [filter, setFilter] = useState<'key' | 'all'>('key')
  const shown = filter === 'all' ? timeline : timeline.filter(x => ['action', 'finding', 'vision', 'interruption', 'recording', 'mentor'].includes(x.type))

  const download = () => {
    if (!url || !rec) return
    const a = document.createElement('a')
    a.href = url; a.download = `medisim-${r.id}.${rec.mime.includes('mp4') ? 'mp4' : 'webm'}`; a.click()
  }

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold"><Film className="h-4 w-4 text-teal-600" /> Session review</h2>
        {rec && <div className="flex gap-2">
          <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={download}><Download className="h-3.5 w-3.5" /> Download</button>
          <button className="btn btn-danger px-3 py-1.5 text-xs" onClick={() => { if (confirm('Delete this recording from this browser? This cannot be undone.')) remove() }}><Trash2 className="h-3.5 w-3.5" /> Delete recording</button>
        </div>}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {rec === undefined ? null : rec ? (
            <>
              <video ref={videoRef} src={url} controls className="aspect-video w-full rounded-xl bg-black" />
              <p className="mt-1 text-[11px] text-slate-500">Stored only in this browser. Recording began {fmtTime(rec.startOffset)} into the session; timeline links jump to the matching moment.</p>
            </>
          ) : (
            <div className="grid aspect-video w-full place-items-center rounded-xl bg-slate-50 text-center text-sm text-slate-500">
              <div><Camera className="mx-auto mb-2 h-6 w-6" />No recording for this session in this browser.<br /><span className="text-xs">Turn on "Record the session" before your next attempt.</span></div>
            </div>
          )}
          {/* timeline bar */}
          <div className="relative mt-3 h-6 rounded-full bg-slate-100">
            {timeline.filter(x => x.type !== 'student').map((x, k) => (
              <button key={k} title={`${fmtTime(x.t)} · ${x.label}`} onClick={() => seek(x.t)}
                className={`absolute top-1 h-4 w-1.5 -translate-x-1/2 rounded ${TYPE_STYLE[x.type] ?? 'bg-slate-400'} hover:scale-y-125`} style={{ left: `${(100 * x.t) / duration}%` }} />
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-[10px] text-slate-500">
            {[['patient', 'Patient'], ['mentor', 'Examiner'], ['action', 'Action'], ['finding', 'Finding'], ['vision', 'Camera note'], ['interruption', 'Interruption']].map(([k, l]) => (
              <span key={k} className="flex items-center gap-1"><span className={`h-2 w-2 rounded ${TYPE_STYLE[k]}`} />{l}</span>
            ))}
          </div>
        </div>
        <div className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="label !mb-0">Examination timeline</span>
            <div className="flex gap-1 text-xs">{(['key', 'all'] as const).map(f => <button key={f} onClick={() => setFilter(f)} className={`rounded px-2 py-0.5 ${filter === f ? 'bg-teal-50 font-semibold text-teal-700' : 'text-slate-500'}`}>{f === 'key' ? 'Key events' : 'Everything'}</button>)}</div>
          </div>
          <ol className="max-h-80 space-y-1 overflow-y-auto pr-1 text-xs">
            {shown.length === 0 && <li className="text-slate-500">No timestamped events recorded.</li>}
            {shown.map((x, k) => (
              <li key={k}><button onClick={() => seek(x.t)} className="flex w-full gap-2 rounded px-1 py-0.5 text-left hover:bg-slate-50">
                <span className="w-10 shrink-0 font-mono text-slate-400">{fmtTime(x.t)}</span>
                <span className={`mt-1 h-2 w-2 shrink-0 rounded ${TYPE_STYLE[x.type] ?? 'bg-slate-400'}`} />
                <span className="line-clamp-2 text-slate-700">{x.label}</span>
              </button></li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

const val = (v: unknown, suffix = '') => (v === null || v === undefined ? <span className="text-slate-400">unavailable</span> : <>{String(v)}{suffix}</>)

export function MultimodalPanel({ r }: { r: Result }) {
  const m = r.multimodal
  if (!m) return null
  const c = (m.communication ?? {}) as Record<string, unknown>
  const v = (m.vision ?? {}) as Record<string, unknown>
  const met = (m.metrics ?? {}) as Record<string, unknown>
  return (
    <section className="card p-5">
      <h2 className="font-bold">Communication and observable behaviour</h2>
      <p className="mt-1 text-xs text-slate-500">Supplementary self-review data measured in your browser. <strong>Not scored</strong> and kept separate from the rubric. Observations describe what the camera and microphone could see or hear; they are not judgements of empathy, confidence or professionalism.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4 text-sm">
          <div className="label flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> Conversation timing</div>
          <ul className="space-y-1">
            <li>Speaking pace: {val(c.speaking_pace_wpm, ' words/min')}</li>
            <li>Your speaking time: {val(c.student_speaking_seconds, ' s')} · patient: {val(c.patient_speaking_seconds, ' s')}</li>
            <li>Times you spoke over the patient: {val(c.interruptions_of_patient)}</li>
            <li className="text-xs text-slate-500">{String(c.measured ?? '')}</li>
          </ul>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 text-sm">
          <div className="label flex items-center gap-1"><Camera className="h-3.5 w-3.5" /> Camera observations</div>
          {v.available ? (
            <ul className="space-y-1">
              <li>Face in frame: {val(v.face_visible_pct, '%')} of samples</li>
              <li>Facing the screen: {val(v.facing_screen_pct, '%')} of the time your face was visible</li>
              <li>Nods detected: {val(v.nods)}</li>
              <li>Posture: {val(v.posture)}</li>
              <li>Framing: {val(v.framing)}</li>
              <li className="text-xs text-slate-500">Tracking confidence: {String(v.confidence)}. Looking at the screen is not the same as eye contact, and different communication styles are equally valid.</li>
            </ul>
          ) : <p className="text-slate-500">Unavailable: {String(v.reason ?? 'not enabled')}.</p>}
        </div>
        <div className="rounded-xl bg-slate-50 p-4 text-sm">
          <div className="label flex items-center gap-1"><Gauge className="h-3.5 w-3.5" /> Performance (this session)</div>
          <ul className="space-y-1">
            <li>Action event → on screen: {val(met.action_event_to_paint_ms_median, ' ms')} (median)</li>
            <li>Start of your speech → hands: {val(met.speech_start_to_action_ms_median, ' ms')} (median)</li>
            <li>Actions shown before you finished speaking: {val(met.actions_triggered_before_end_of_speech)} of {val(met.action_events)}</li>
            <li>Room: {val(met.render_mode)} at {val(met.render_fps_avg, ' fps')}</li>
            <li>Vision processing: {val(met.vision_avg_process_ms, ' ms/frame')} at {val(met.vision_avg_fps, ' fps')}</li>
            <li className="flex items-center gap-1 text-xs text-slate-500"><Activity className="h-3 w-3" /> API calls: {val(met.mentor_calls)} examiner, {val(met.tts_calls)} voice</li>
          </ul>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-1 text-[11px] text-slate-400"><Clock className="h-3 w-3" /> Virtual hand animations show your stated intentions. They do not demonstrate that you can physically perform the procedure.</p>
    </section>
  )
}
