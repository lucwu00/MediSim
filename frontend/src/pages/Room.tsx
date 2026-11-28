import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2, Circle, CircleDot, Flag, Keyboard, Lightbulb, Loader2, Mic, MicOff, PhoneOff, RefreshCw,
  Send, Stethoscope, Volume2, VolumeX, Wifi, WifiOff,
} from 'lucide-react'
import { api, type Discipline, type Mode, type Station, type Turn } from '../api'
import { RealtimeClient, type RTEvent } from '../realtime'
import { CharacterCard, ExaminerPortrait, PatientPortrait } from '../components/Avatar'
import { ErrorBox, Notice, Spinner, fmtTime } from '../components/ui'

type Phase = 'brief' | 'connecting' | 'live' | 'assessing'
type LiveTurn = Turn & { id?: string }

export default function Room() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const stationId = params.get('station') ?? 'respiratory-demo'
  const mode = (params.get('mode') as Mode) || 'lab'
  const discipline = (params.get('discipline') as Discipline) || 'medicine'
  const minutes = Number(params.get('minutes') || 8)

  const [station, setStation] = useState<Station | null>(null)
  const [aiReady, setAiReady] = useState<boolean | null>(null)
  const [phase, setPhase] = useState<Phase>('brief')
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice')
  const [consent, setConsent] = useState(false)
  const [err, setErr] = useState('')
  const [conn, setConn] = useState<'offline' | 'connecting' | 'connected' | 'lost'>('offline')

  const [transcript, _setTranscript] = useState<LiveTurn[]>([])
  const tRef = useRef<LiveTurn[]>([])
  const setTranscript = (fn: (t: LiveTurn[]) => LiveTurn[]) => { tRef.current = fn(tRef.current); _setTranscript(tRef.current) }
  const [patientDraft, setPatientDraft] = useState('')
  const [patientSpeaking, setPatientSpeaking] = useState(false)
  const [mentorSpeaking, setMentorSpeaking] = useState(false)
  const [studentSpeaking, setStudentSpeaking] = useState(false)
  const [mentorThinking, setMentorThinking] = useState(false)
  const [micOn, setMicOn] = useState(true)
  const [mentorVoice, setMentorVoice] = useState(true)
  const [progress, _setProgress] = useState<Record<string, 'met' | 'partial'>>({})
  const progressRef = useRef<Record<string, 'met' | 'partial'>>({})
  const revealedRef = useRef<string[]>([])
  const [elapsed, setElapsed] = useState(0)
  const [textInput, setTextInput] = useState('')
  const [finalAsked, setFinalAsked] = useState(false)

  const rt = useRef<RealtimeClient | null>(null)
  const micStream = useRef<MediaStream | null>(null)
  const patientSpeakingRef = useRef(false)
  const micOnRef = useRef(true)
  const mentorVoiceRef = useRef(true)
  const mentorBusy = useRef(false)
  const mentorPending = useRef<null | 'turn' | 'hint' | 'end'>(null)
  const speechQueue = useRef<string[]>([])
  const speaking = useRef(false)
  const finishing = useRef(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const startTime = useRef(0)

  useEffect(() => {
    api.station(stationId).then(setStation).catch(e => setErr(e.message))
    api.health().then(h => setAiReady(h.openai_configured)).catch(() => setAiReady(false))
    return () => { rt.current?.close(); micStream.current?.getTracks().forEach(t => t.stop()) }
  }, [stationId])

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [transcript, patientDraft])

  const addTurn = useCallback((t: LiveTurn) => setTranscript(ts => [...ts, { ...t, t: (Date.now() - startTime.current) / 1000 }]), [])

  // ---------- Mentor / examiner voice (queued, never overlaps the patient) ----------
  const pumpSpeech = useCallback(async () => {
    if (speaking.current) return
    const next = speechQueue.current.shift()
    if (!next) return
    speaking.current = true
    while (patientSpeakingRef.current) await new Promise(r => setTimeout(r, 200))
    rt.current?.setMicEnabled(false) // stop the mic hearing the examiner through the speakers
    setMentorSpeaking(true)
    try {
      if (mentorVoiceRef.current) {
        const blob = await api.tts(next)
        const url = URL.createObjectURL(blob)
        const audio = new Audio(url)
        await new Promise<void>(resolve => { audio.onended = () => resolve(); audio.onerror = () => resolve(); audio.play().catch(() => resolve()) })
        URL.revokeObjectURL(url)
      } else {
        await new Promise(r => setTimeout(r, Math.min(4000, 400 + next.length * 25)))
      }
    } catch { /* text is already in the transcript */ }
    setMentorSpeaking(false)
    rt.current?.setMicEnabled(micOnRef.current)
    speaking.current = false
    pumpSpeech()
  }, [])

  const runMentor = useCallback(async (request: 'turn' | 'hint' | 'end' = 'turn') => {
    if (mentorBusy.current) { mentorPending.current = mentorPending.current === 'end' ? 'end' : request; return }
    mentorBusy.current = true
    setMentorThinking(true)
    try {
      const turns = tRef.current.filter(t => t.text.trim())
      const r = await api.mentor(stationId, mode, turns, progressRef.current, revealedRef.current, request)
      if (r.criteria_updates.length) {
        const next = { ...progressRef.current }
        r.criteria_updates.forEach(u => { if (next[u.criterion_id] !== 'met') next[u.criterion_id] = u.status })
        progressRef.current = next; _setProgress(next)
      }
      revealedRef.current = [...revealedRef.current, ...r.findings.map(f => f.id)]
      if (r.speak) {
        addTurn({ speaker: 'mentor', text: r.spoken_text, findings: r.findings })
        rt.current?.addSystemNote(`[The ${mode === 'lab' ? 'mentor' : 'examiner'} said to the student: "${r.spoken_text}". Do not reply to this; wait for the student.]`)
        speechQueue.current.push(r.spoken_text)
        pumpSpeech()
      }
    } catch (e) {
      setErr(`Mentor unavailable: ${(e as Error).message}`)
    } finally {
      mentorBusy.current = false
      setMentorThinking(false)
      const p = mentorPending.current
      mentorPending.current = null
      if (p) runMentor(p)
    }
  }, [stationId, mode, addTurn, pumpSpeech])

  // ---------- Realtime events ----------
  const onEvent = useCallback((e: RTEvent) => {
    switch (e.type) {
      case 'input_audio_buffer.speech_started': setStudentSpeaking(true); break
      case 'input_audio_buffer.speech_stopped': setStudentSpeaking(false); break
      case 'input_audio_buffer.committed': // placeholder keeps the student turn in the right order
        addTurn({ speaker: 'student', text: '', id: e.item_id as string }); break
      case 'conversation.item.input_audio_transcription.completed': {
        const id = e.item_id as string, text = String(e.transcript ?? '').trim()
        setTranscript(ts => ts.some(t => t.id === id) ? ts.map(t => (t.id === id ? { ...t, text } : t)) : [...ts, { speaker: 'student', text, id }])
        if (text) runMentor('turn')
        break
      }
      case 'conversation.item.input_audio_transcription.failed':
        setTranscript(ts => ts.map(t => (t.id === e.item_id ? { ...t, text: '[inaudible]' } : t))); break
      case 'response.output_audio_transcript.delta': setPatientDraft(d => d + String(e.delta ?? '')); break
      case 'response.output_audio_transcript.done':
        setPatientDraft('')
        if (String(e.transcript ?? '').trim()) addTurn({ speaker: 'patient', text: String(e.transcript) })
        break
      case 'output_audio_buffer.started': patientSpeakingRef.current = true; setPatientSpeaking(true); break
      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared': patientSpeakingRef.current = false; setPatientSpeaking(false); break
      case 'error': {
        const msg = (e.error as { message?: string })?.message ?? 'Unknown realtime error'
        if (!/cancel|no active response/i.test(msg)) setErr(`Realtime: ${msg}`)
        break
      }
    }
  }, [addTurn, runMentor])

  const connectVoice = useCallback(async (resume: boolean) => {
    setConn('connecting')
    if (!micStream.current) {
      micStream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    }
    const s = await api.realtimeSession(stationId, mode)
    rt.current?.close()
    const client = new RealtimeClient({
      onEvent,
      onState: st => {
        if (st === 'datachannel-open' || st === 'connected') setConn('connected')
        if (st === 'failed' || st === 'disconnected') setConn('lost')
      },
    })
    await client.connect(s.client_secret, micStream.current)
    client.setMicEnabled(micOnRef.current)
    rt.current = client
    setConn('connected')
    if (resume) {
      const recap = tRef.current.filter(t => t.text).slice(-24).map(t => `${t.speaker}: ${t.text}`).join('\n')
      client.addSystemNote(`[Connection was restored. Conversation so far, stay consistent with it and wait for the student:\n${recap}]`)
    } else {
      client.send({ type: 'response.create' }) // patient greets the student
    }
  }, [stationId, mode, onEvent])

  const start = async (as: 'voice' | 'text') => {
    setErr(''); setInputMode(as); setPhase('connecting')
    startTime.current = Date.now()
    addTurn({ speaker: 'system', text: mode === 'lab'
      ? 'Lab Practice Mode. Talk to the patient, and describe each examination step aloud. The mentor will give findings, guidance and corrections.'
      : 'Exam Simulation Mode. The examiner is observing and will only give findings you explicitly elicit. Press "I have finished" when done.' })
    if (as === 'voice') {
      try {
        await connectVoice(false)
      } catch (e) {
        const m = (e as Error).message
        setErr(/Permission|NotAllowed|denied/i.test(m) ? 'Microphone access was denied. You can continue with the text fallback.' : `Voice connection failed: ${m}. Switched to text mode.`)
        setInputMode('text'); setConn('offline')
        await textPatient()
      }
    } else {
      await textPatient()
    }
    setPhase('live')
  }

  const textPatient = async () => {
    try {
      const r = await api.patientReply(stationId, tRef.current.filter(t => t.text))
      if (r.text) addTurn({ speaker: 'patient', text: r.text })
    } catch (e) { setErr(`Patient unavailable: ${(e as Error).message}`) }
  }

  const sendText = async () => {
    const text = textInput.trim()
    if (!text) return
    setTextInput('')
    addTurn({ speaker: 'student', text })
    runMentor('turn')
    if (rt.current?.open && inputMode === 'voice') rt.current.sendUserText(text)
    else await textPatient()
  }

  const finish = useCallback(async () => {
    if (finishing.current) return
    finishing.current = true
    rt.current?.close(); rt.current = null
    micStream.current?.getTracks().forEach(t => t.stop()); micStream.current = null
    setConn('offline'); setPhase('assessing')
    const turns = tRef.current.filter(t => t.text.trim())
    if (!turns.some(t => t.speaker === 'student')) {
      setErr('No student turns were recorded, so there is nothing to assess.'); setPhase('live'); finishing.current = false; return
    }
    try {
      const r = await api.assess(stationId, mode, discipline, turns, (Date.now() - startTime.current) / 1000)
      nav(`/results/${r.id}`)
    } catch (e) {
      setErr(`Assessment failed: ${(e as Error).message}`); setPhase('live'); finishing.current = false
    }
  }, [stationId, mode, discipline, nav])

  // ---------- Timer ----------
  useEffect(() => {
    if (phase !== 'live') return
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startTime.current) / 1000)), 1000)
    return () => clearInterval(id)
  }, [phase])
  const remaining = minutes * 60 - elapsed
  useEffect(() => { if (mode === 'exam' && phase === 'live' && remaining <= 0) finish() }, [mode, phase, remaining, finish])

  const toggleMic = () => { micOnRef.current = !micOnRef.current; setMicOn(micOnRef.current); if (!speaking.current) rt.current?.setMicEnabled(micOnRef.current) }
  const toggleVoice = () => { mentorVoiceRef.current = !mentorVoiceRef.current; setMentorVoice(mentorVoiceRef.current) }

  const cfg = station?.config
  const sections = useMemo(() => {
    const m = new Map<string, NonNullable<typeof cfg>['rubric']['criteria']>()
    cfg?.rubric.criteria.forEach(c => { if (!m.has(c.section)) m.set(c.section, []); m.get(c.section)!.push(c) })
    return [...m.entries()]
  }, [cfg])
  const findings = transcript.flatMap(t => t.findings ?? [])
  const mentorName = 'Dr Sarah Koh'

  if (!cfg) return <div className="py-20 text-center">{err ? <ErrorBox>{err}</ErrorBox> : <Spinner label="Loading station" />}</div>

  // ---------- Briefing ----------
  if (phase === 'brief' || phase === 'connecting') {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="card p-6 sm:p-8">
          <span className={`chip ring-1 ${mode === 'lab' ? 'bg-teal-50 text-teal-700 ring-teal-200' : 'bg-navy-900 text-white ring-navy-900'}`}>{mode === 'lab' ? 'Lab Practice Mode' : 'Exam Simulation Mode'}</span>
          <h1 className="mt-3 text-2xl font-bold">{cfg.title}</h1>
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <div className="label">Station instructions</div>
            <p className="text-sm leading-relaxed text-slate-700">{cfg.candidate_instructions}</p>
            <div className="mt-3 text-sm text-slate-600">{mode === 'exam' ? <>Time allowed: <strong>{minutes} minutes</strong>. The station ends automatically.</> : 'No compulsory time limit.'}</div>
          </div>
          <ul className="mt-4 space-y-1.5 text-sm text-slate-600">
            <li>• Speak to the patient naturally. To examine, describe what you would do, e.g. <em>“I would now percuss the chest, comparing both sides.”</em></li>
            <li>• The {mode === 'lab' ? 'mentor' : 'examiner'} provides fictional findings when you describe a manoeuvre clearly.</li>
            <li>• MediSim assesses verbal procedural knowledge only, not physical technique, dexterity or bedside skill.</li>
          </ul>
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-teal-600" />
            <span>I agree to use my microphone for this simulation. Audio is streamed to OpenAI for real-time processing; <strong>MediSim does not store raw audio</strong>. Only the text transcript is kept, and you can delete it from your results.</span>
          </label>
          {aiReady === false && <div className="mt-4"><Notice tone="warn">Live AI is not configured on the server (missing OPENAI_API_KEY). The simulation cannot start; open the sample demonstration from the dashboard instead.</Notice></div>}
          <div className="mt-4"><ErrorBox>{err}</ErrorBox></div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn btn-primary px-5 py-3" disabled={!consent || phase === 'connecting' || !aiReady} onClick={() => start('voice')}>
              {phase === 'connecting' ? <><Loader2 className="h-4 w-4 animate-spin" /> Connecting…</> : <><Mic className="h-4 w-4" /> Start voice simulation</>}
            </button>
            <button className="btn btn-ghost px-5 py-3" disabled={phase === 'connecting' || !aiReady} onClick={() => start('text')}><Keyboard className="h-4 w-4" /> Use text mode instead</button>
          </div>
        </div>
      </div>
    )
  }

  // ---------- Live room ----------
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`chip ring-1 ${mode === 'lab' ? 'bg-teal-50 text-teal-700 ring-teal-200' : 'bg-navy-900 text-white ring-navy-900'}`}>{mode === 'lab' ? 'Lab Practice' : 'Exam Simulation'}</span>
            <ConnBadge conn={inputMode === 'text' ? 'text' : conn} />
            {inputMode === 'voice' && conn === 'connected' && <span className="chip bg-rose-50 text-rose-700 ring-1 ring-rose-200"><span className={`h-1.5 w-1.5 rounded-full ${micOn ? 'animate-pulse bg-rose-500' : 'bg-slate-400'}`} />{micOn ? 'Mic live' : 'Mic muted'}</span>}
          </div>
          <h1 className="mt-1 truncate text-xl font-bold">{cfg.title}</h1>
        </div>
        <div className={`rounded-2xl px-4 py-2 text-center font-mono text-2xl font-bold tabular-nums ${mode === 'exam' && remaining < 60 ? 'bg-rose-600 text-white' : 'bg-white text-navy-900 ring-1 ring-slate-200'}`} aria-live="polite">
          {mode === 'exam' ? fmtTime(remaining) : fmtTime(elapsed)}
          <div className="font-sans text-[10px] font-semibold uppercase tracking-wide opacity-70">{mode === 'exam' ? 'remaining' : 'elapsed'}</div>
        </div>
      </div>

      {conn === 'lost' && inputMode === 'voice' && (
        <Notice tone="warn" icon={<WifiOff className="mt-0.5 h-4 w-4" />}>
          Voice connection lost. <button className="font-semibold underline" onClick={() => connectVoice(true).catch(e => setErr((e as Error).message))}>Reconnect</button> or keep going with the text box below.
        </Notice>
      )}
      <ErrorBox>{err && <span>{err} <button className="ml-2 underline" onClick={() => setErr('')}>Dismiss</button></span>}</ErrorBox>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Characters + controls */}
        <div className="space-y-4 lg:col-span-3">
          <CharacterCard name={`${cfg.patient.name}, ${cfg.patient.age}`} role="AI Patient" tone="patient" speaking={patientSpeaking}
            status={inputMode === 'text' ? 'Text mode' : conn === 'connected' ? 'Listening' : 'Offline'}>
            <PatientPortrait sex={cfg.patient.sex} />
          </CharacterCard>
          <CharacterCard name={mentorName} role={mode === 'lab' ? 'AI Mentor' : 'AI Examiner'} tone="mentor" speaking={mentorSpeaking}
            status={mentorThinking ? 'Observing…' : 'Observing'}>
            <ExaminerPortrait />
          </CharacterCard>
          <div className="card space-y-2 p-4">
            {inputMode === 'voice' && (
              <button className={`btn w-full ${micOn ? 'btn-ghost' : 'btn-danger'}`} onClick={toggleMic} disabled={conn !== 'connected'}>
                {micOn ? <><Mic className="h-4 w-4" /> Mute microphone</> : <><MicOff className="h-4 w-4" /> Unmute microphone</>}
              </button>
            )}
            <button className="btn btn-ghost w-full" onClick={toggleVoice}>{mentorVoice ? <><Volume2 className="h-4 w-4" /> {mode === 'lab' ? 'Mentor' : 'Examiner'} voice on</> : <><VolumeX className="h-4 w-4" /> {mode === 'lab' ? 'Mentor' : 'Examiner'} voice off</>}</button>
            {mode === 'lab' && <button className="btn btn-ghost w-full" onClick={() => runMentor('hint')} disabled={mentorThinking}><Lightbulb className="h-4 w-4" /> Ask for a hint</button>}
            {mode === 'exam' && !finalAsked && <button className="btn btn-ghost w-full" onClick={() => { setFinalAsked(true); runMentor('end') }}><Flag className="h-4 w-4" /> I have finished</button>}
            <button className="btn btn-navy w-full" onClick={finish}><PhoneOff className="h-4 w-4" /> {mode === 'exam' ? 'Submit station' : 'Finish session'}</button>
          </div>
        </div>

        {/* Transcript */}
        <section className="card flex min-h-[28rem] flex-col lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="font-semibold">Live transcript</h2>
            {studentSpeaking && <span className="chip bg-navy-900 text-white"><Mic className="h-3 w-3" /> You are speaking</span>}
          </div>
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: '60vh' }} aria-live="polite">
            {transcript.filter(t => t.text || t.speaker === 'student').map((t, i) => <Bubble key={i} t={t} mode={mode} />)}
            {patientDraft && <Bubble t={{ speaker: 'patient', text: patientDraft + ' …' }} mode={mode} />}
            {mentorThinking && mode === 'lab' && <div className="text-xs text-slate-400"><Spinner label="Mentor is considering…" /></div>}
          </div>
          <form className="flex gap-2 border-t border-slate-100 p-3" onSubmit={e => { e.preventDefault(); sendText() }}>
            <input className="input" value={textInput} onChange={e => setTextInput(e.target.value)} aria-label="Type a message"
              placeholder={inputMode === 'text' ? 'Type what you say or do…' : 'Text fallback: type instead of speaking…'} />
            <button className="btn btn-primary" disabled={!textInput.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
          </form>
        </section>

        {/* Checklist (lab only) / findings */}
        <div className="space-y-4 lg:col-span-3">
          {mode === 'lab' ? (
            <section className="card p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-semibold">Checklist</h2>
                <span className="text-xs text-slate-500">{Object.values(progress).filter(v => v === 'met').length}/{cfg.rubric.criteria.length}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${(100 * Object.values(progress).filter(v => v === 'met').length) / cfg.rubric.criteria.length}%` }} />
              </div>
              <div className="mt-3 max-h-[50vh] space-y-3 overflow-y-auto pr-1">
                {sections.map(([sec, cs]) => (
                  <div key={sec}>
                    <div className="label !mb-1">{sec}</div>
                    <ul className="space-y-1.5">
                      {cs.map(c => {
                        const s = progress[c.id]
                        return (
                          <li key={c.id} className="flex items-start gap-2 text-xs leading-snug">
                            {s === 'met' ? <CheckCircle2 className="mt-px h-4 w-4 shrink-0 text-emerald-500" /> : s === 'partial' ? <CircleDot className="mt-px h-4 w-4 shrink-0 text-amber-500" /> : <Circle className="mt-px h-4 w-4 shrink-0 text-slate-300" />}
                            <span className={s === 'met' ? 'text-slate-400 line-through' : 'text-slate-700'}>{c.description}{c.critical && <span className="ml-1 font-semibold text-rose-600">•critical</span>}</span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-slate-400">Live progress is an estimate; the final assessment re-checks the full transcript.</p>
            </section>
          ) : (
            <section className="card p-4">
              <h2 className="font-semibold">Station</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{cfg.candidate_instructions}</p>
              <p className="mt-3 text-[11px] text-slate-400">The marking checklist is hidden in Exam Mode.</p>
            </section>
          )}
          <section className="card p-4">
            <h2 className="flex items-center gap-2 font-semibold"><Stethoscope className="h-4 w-4 text-teal-600" /> Findings elicited</h2>
            {findings.length === 0 ? <p className="mt-2 text-xs text-slate-500">Describe an examination manoeuvre to receive findings.</p> : (
              <ul className="mt-2 space-y-2">{findings.map(f => <li key={f.id} className="rounded-lg bg-teal-50/60 p-2 text-xs"><span className="font-semibold capitalize text-teal-800">{f.category}: </span>{f.text}</li>)}</ul>
            )}
          </section>
        </div>
      </div>

      {phase === 'assessing' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/40 backdrop-blur-sm">
          <div className="card max-w-sm p-6 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-teal-600" />
            <div className="mt-3 font-semibold">Assessing your performance…</div>
            <p className="mt-1 text-sm text-slate-500">Evaluating the transcript against each criterion. This can take up to a minute.</p>
          </div>
        </div>
      )}
    </div>
  )
}

function ConnBadge({ conn }: { conn: string }) {
  if (conn === 'text') return <span className="chip bg-slate-100 text-slate-700 ring-1 ring-slate-200"><Keyboard className="h-3 w-3" /> Text mode</span>
  if (conn === 'connected') return <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Wifi className="h-3 w-3" /> Voice connected</span>
  if (conn === 'connecting') return <span className="chip bg-sky-50 text-sky-700 ring-1 ring-sky-200"><RefreshCw className="h-3 w-3 animate-spin" /> Connecting</span>
  if (conn === 'lost') return <span className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200"><WifiOff className="h-3 w-3" /> Connection lost</span>
  return <span className="chip bg-slate-100 text-slate-600 ring-1 ring-slate-200"><WifiOff className="h-3 w-3" /> Offline</span>
}

function Bubble({ t, mode }: { t: LiveTurn; mode: Mode }) {
  if (t.speaker === 'system') return <div className="fade-up mx-auto max-w-md rounded-lg bg-slate-50 px-3 py-2 text-center text-xs text-slate-500">{t.text}</div>
  const student = t.speaker === 'student'
  const cfg = t.speaker === 'patient'
    ? { name: 'Patient', cls: 'bg-sky-50 text-navy-900 ring-1 ring-sky-100', tag: 'text-sky-700' }
    : t.speaker === 'mentor'
      ? { name: mode === 'lab' ? 'Mentor' : 'Examiner', cls: 'bg-teal-50 text-navy-900 ring-1 ring-teal-100', tag: 'text-teal-700' }
      : { name: 'You', cls: 'bg-navy-900 text-white', tag: 'text-slate-500' }
  return (
    <div className={`fade-up flex ${student ? 'justify-end' : 'justify-start'}`}>
      <div className="max-w-[85%]">
        <div className={`mb-0.5 text-[11px] font-semibold ${cfg.tag} ${student ? 'text-right' : ''}`}>{cfg.name}</div>
        <div className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${cfg.cls} ${student ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}>
          {t.text || <span className="inline-flex items-center gap-1 opacity-70"><Loader2 className="h-3 w-3 animate-spin" /> transcribing…</span>}
        </div>
      </div>
    </div>
  )
}
