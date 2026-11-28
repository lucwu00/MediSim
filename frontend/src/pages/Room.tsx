import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Check, CheckCircle2, Circle, CircleDot, Flag, Keyboard, Lightbulb, Loader2, Mic, MicOff, PanelRightClose, PanelRightOpen,
  Pencil, PhoneOff, RefreshCw, Send, Stethoscope, Volume2, VolumeX, Wifi, WifiOff, X,
} from 'lucide-react'
import { api, type Discipline, type MentorRequest, type Mode, type Station, type Turn } from '../api'
import { RealtimeClient, type RTEvent } from '../realtime'
import { ExamRoom } from '../scene/ExamRoom'
import { guessAction, type VisualAction } from '../scene/types'
import { ErrorBox, Notice, Spinner, fmtTime } from '../components/ui'

type Phase = 'brief' | 'connecting' | 'live' | 'assessing'
type LiveTurn = Turn & { id?: string; unclear?: boolean }
type Tab = 'transcript' | 'checklist' | 'findings' | 'station'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export default function Room() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const stationId = params.get('station') ?? 'respiratory-demo'
  const mode = (params.get('mode') as Mode) || 'lab'
  const discipline = (params.get('discipline') as Discipline) || 'medicine'
  const minutes = Number(params.get('minutes') || 8)
  const examinerRole = mode === 'lab' ? 'AI Mentor' : 'AI Examiner'

  const [station, setStation] = useState<Station | null>(null)
  const [aiReady, setAiReady] = useState<boolean | null>(null)
  const [vivaLimit, setVivaLimit] = useState(3)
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
  const [elapsed, setElapsed] = useState(0)
  const [textInput, setTextInput] = useState('')
  const [viva, setViva] = useState(false)
  const [action, setAction] = useState<VisualAction>('none')
  const [drawer, setDrawer] = useState(() => window.innerWidth >= 1100)
  const [tab, setTab] = useState<Tab>('transcript')
  const [quickType, setQuickType] = useState(false)
  const [editing, setEditing] = useState<{ idx: number; text: string } | null>(null)

  const rt = useRef<RealtimeClient | null>(null)
  const micStream = useRef<MediaStream | null>(null)
  const progressRef = useRef<Record<string, 'met' | 'partial'>>({})
  const revealedRef = useRef<string[]>([])
  const patientSpeakingRef = useRef(false)
  const patientPendingRef = useRef(false)
  const micOnRef = useRef(true)
  const mentorVoiceRef = useRef(true)
  const mentorBusy = useRef(false)
  const mentorPending = useRef<null | { request: MentorRequest; allowPatient: boolean }>(null)
  const speechChain = useRef<Promise<void>>(Promise.resolve())
  const examinerSpeakingRef = useRef(false)
  const vivaRef = useRef(false)
  const vivaAsked = useRef(0)
  const finishing = useRef(false)
  const startTime = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const actionTimer = useRef<number | undefined>(undefined)
  const inputModeRef = useRef<'voice' | 'text'>('voice')
  // audio levels for speaking animation
  const audioCtx = useRef<AudioContext | null>(null)
  const patientAnalyser = useRef<AnalyserNode | null>(null)
  const examinerAnalyser = useRef<AnalyserNode | null>(null)
  const roomEl = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    api.station(stationId).then(setStation).catch(e => setErr(e.message))
    api.health().then(h => { setAiReady(h.openai_configured); if (h.viva_questions) setVivaLimit(h.viva_questions) }).catch(() => setAiReady(false))
    return () => { rt.current?.close(); micStream.current?.getTracks().forEach(t => t.stop()); audioCtx.current?.close().catch(() => {}) }
  }, [stationId])

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [transcript, patientDraft, tab, drawer])

  // Level meter loop -> CSS variables (no React re-render per frame)
  useEffect(() => {
    if (phase !== 'live') return
    const buf = new Uint8Array(256)
    const level = (a: AnalyserNode | null) => {
      if (!a) return 0
      a.getByteTimeDomainData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v }
      return Math.min(1, Math.sqrt(sum / buf.length) * 4)
    }
    let raf = 0
    const tick = () => {
      const el = roomEl.current
      if (el) { el.style.setProperty('--pl', level(patientAnalyser.current).toFixed(3)); el.style.setProperty('--el', level(examinerAnalyser.current).toFixed(3)) }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  const addTurn = useCallback((t: LiveTurn) => setTranscript(ts => [...ts, { ...t, t: (Date.now() - startTime.current) / 1000 }]), [])

  const showAction = useCallback((a: VisualAction) => {
    if (a === 'none') return
    setAction(a)
    window.clearTimeout(actionTimer.current)
    actionTimer.current = window.setTimeout(() => setAction('none'), 7000)
  }, [])

  // ---------- Turn-taking controller ----------
  /** Patient speaks only when the controller asks. */
  const triggerPatient = useCallback(async () => {
    if (inputModeRef.current === 'voice' && rt.current?.open) {
      patientPendingRef.current = true
      rt.current.requestPatientResponse()
      window.setTimeout(() => { patientPendingRef.current = false }, 9000) // safety
    } else {
      patientPendingRef.current = true
      try {
        const r = await api.patientReply(stationId, tRef.current.filter(t => t.text))
        if (r.text) addTurn({ speaker: 'patient', text: r.text })
      } catch (e) { setErr(`Patient unavailable: ${(e as Error).message}`) } finally { patientPendingRef.current = false }
    }
  }, [stationId, addTurn])

  /** Examiner/mentor voice: serialised, waits for the patient to finish, mic muted while speaking. */
  const speak = useCallback((text: string) => {
    speechChain.current = speechChain.current.then(async () => {
      const t0 = Date.now()
      while ((patientSpeakingRef.current || patientPendingRef.current) && Date.now() - t0 < 12000) await sleep(150)
      examinerSpeakingRef.current = true
      rt.current?.setMicEnabled(false)
      setMentorSpeaking(true)
      try {
        if (mentorVoiceRef.current) {
          const blob = await api.tts(text)
          const url = URL.createObjectURL(blob)
          const audio = new Audio(url)
          try {
            if (audioCtx.current) {
              const src = audioCtx.current.createMediaElementSource(audio)
              const an = audioCtx.current.createAnalyser(); an.fftSize = 512
              src.connect(an); an.connect(audioCtx.current.destination)
              examinerAnalyser.current = an
            }
          } catch { /* plays without level meter */ }
          await new Promise<void>(resolve => { audio.onended = () => resolve(); audio.onerror = () => resolve(); audio.play().catch(() => resolve()) })
          URL.revokeObjectURL(url)
        } else {
          await sleep(Math.min(5000, 500 + text.length * 30))
        }
      } catch { /* the text is already in the transcript */ }
      examinerAnalyser.current = null
      setMentorSpeaking(false)
      examinerSpeakingRef.current = false
      rt.current?.setMicEnabled(micOnRef.current)
    })
    return speechChain.current
  }, [])

  const finishRef = useRef<() => void>(() => {})

  const runMentor = useCallback(async (request: MentorRequest, allowPatient = request === 'turn') => {
    if (mentorBusy.current) {
      const p = mentorPending.current
      mentorPending.current = { request: p?.request === 'viva' ? 'viva' : request, allowPatient: allowPatient || !!p?.allowPatient }
      return
    }
    mentorBusy.current = true
    setMentorThinking(true)
    let patientDone = false
    const lastStudent = [...tRef.current].reverse().find(t => t.speaker === 'student')?.text ?? ''
    // If the examiner model is slow, let the patient answer ordinary conversation anyway.
    const fallback = allowPatient ? window.setTimeout(() => {
      if (!patientDone && guessAction(lastStudent) === 'none') { patientDone = true; triggerPatient() }
    }, 4500) : undefined
    try {
      const r = await api.mentor(stationId, mode, tRef.current.filter(t => t.text.trim()), progressRef.current, revealedRef.current, request,
        { viva_questions_asked: vivaAsked.current, minutes })
      window.clearTimeout(fallback)
      if (allowPatient && r.patient_should_respond && !patientDone) { patientDone = true; triggerPatient() }
      if (r.speech_unclear) {
        setTranscript(ts => { const i = ts.map(t => t.speaker).lastIndexOf('student'); return ts.map((t, j) => (j === i ? { ...t, unclear: true } : t)) })
      }
      if (r.criteria_updates.length) {
        const next = { ...progressRef.current }
        r.criteria_updates.forEach(u => { if (next[u.criterion_id] !== 'met') next[u.criterion_id] = u.status })
        progressRef.current = next; _setProgress(next)
      }
      revealedRef.current = [...revealedRef.current, ...r.findings.map(f => f.id)]
      showAction(r.visual_action)
      if (r.speak) {
        addTurn({ speaker: 'mentor', text: r.spoken_text, findings: r.findings })
        rt.current?.addSystemNote(`[Dr Koh, the ${mode === 'lab' ? 'mentor' : 'examiner'}, said to the student: "${r.spoken_text}". Do not reply to this; wait to be addressed.]`)
        if (request === 'viva' && !r.station_complete) vivaAsked.current += 1
        const done = speak(r.spoken_text)
        if (r.station_complete) done.then(() => finishRef.current())
      } else if (r.station_complete) {
        finishRef.current()
      }
    } catch (e) {
      window.clearTimeout(fallback)
      if (allowPatient && !patientDone) triggerPatient()
      setErr(`${mode === 'lab' ? 'Mentor' : 'Examiner'} unavailable: ${(e as Error).message}`)
    } finally {
      mentorBusy.current = false
      setMentorThinking(false)
      const p = mentorPending.current
      mentorPending.current = null
      if (p) runMentor(p.request, p.allowPatient)
    }
  }, [stationId, mode, minutes, addTurn, speak, triggerPatient, showAction])

  const onStudentTurn = useCallback((text: string) => {
    showAction(guessAction(text))
    if (vivaRef.current) runMentor('viva', false)
    else runMentor('turn', true)
  }, [runMentor, showAction])

  // ---------- Realtime events ----------
  const onEvent = useCallback((e: RTEvent) => {
    switch (e.type) {
      case 'input_audio_buffer.speech_started': setStudentSpeaking(true); break
      case 'input_audio_buffer.speech_stopped': setStudentSpeaking(false); break
      case 'input_audio_buffer.committed':
        addTurn({ speaker: 'student', text: '', id: e.item_id as string }); break
      case 'conversation.item.input_audio_transcription.completed': {
        const id = e.item_id as string, text = String(e.transcript ?? '').trim()
        setTranscript(ts => ts.some(t => t.id === id) ? ts.map(t => (t.id === id ? { ...t, text } : t)) : [...ts, { speaker: 'student', text, id }])
        if (text) onStudentTurn(text)
        break
      }
      case 'conversation.item.input_audio_transcription.failed':
        setTranscript(ts => ts.map(t => (t.id === e.item_id ? { ...t, text: '[inaudible]', unclear: true } : t))); break
      case 'response.created': patientPendingRef.current = true; break
      case 'response.done': patientPendingRef.current = false; break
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
        if (!/cancel|no active response|already has an active response/i.test(msg)) setErr(`Realtime: ${msg}`)
        break
      }
    }
  }, [addTurn, onStudentTurn])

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
      onRemoteStream: stream => {
        try {
          if (!audioCtx.current) return
          const an = audioCtx.current.createAnalyser(); an.fftSize = 512
          audioCtx.current.createMediaStreamSource(stream).connect(an) // analyse only; the <audio> element plays it
          patientAnalyser.current = an
        } catch { /* no level meter */ }
      },
    })
    await client.connect(s.client_secret, micStream.current)
    client.setMicEnabled(micOnRef.current && !examinerSpeakingRef.current)
    rt.current = client
    setConn('connected')
    if (resume) {
      const recap = tRef.current.filter(t => t.text).slice(-24).map(t => `${t.speaker}: ${t.text}`).join('\n')
      client.addSystemNote(`[Connection was restored. Conversation so far; stay consistent with it and wait to be addressed:\n${recap}]`)
    }
  }, [stationId, mode, onEvent])

  const start = async (as: 'voice' | 'text') => {
    setErr(''); setInputMode(as); inputModeRef.current = as; setPhase('connecting')
    try { audioCtx.current = new AudioContext(); await audioCtx.current.resume() } catch { audioCtx.current = null }
    startTime.current = Date.now()
    addTurn({ speaker: 'system', text: mode === 'lab'
      ? 'Lab Practice Mode. Talk to the patient and describe each examination step aloud. Dr Koh will teach, give findings and challenge you.'
      : 'Exam Simulation Mode. Dr Koh will only give findings you elicit and will ask assessment questions. Press "I have finished" for the viva.' })
    if (as === 'voice') {
      try {
        await connectVoice(false)
      } catch (e) {
        const m = (e as Error).message
        setErr(/Permission|NotAllowed|denied/i.test(m) ? 'Microphone access was denied. Continuing in text mode.' : `Voice connection failed: ${m}. Switched to text mode.`)
        setInputMode('text'); inputModeRef.current = 'text'; setConn('offline')
      }
    }
    setPhase('live')
    // Examiner opens the station, then the patient greets the student.
    await runMentor('start', false)
    speechChain.current.then(() => triggerPatient())
  }

  const sendText = () => {
    const text = textInput.trim()
    if (!text) return
    setTextInput(''); setQuickType(false)
    addTurn({ speaker: 'student', text })
    if (inputModeRef.current === 'voice' && rt.current?.open) rt.current.addUserText(text)
    onStudentTurn(text)
  }

  const saveEdit = () => {
    if (!editing) return
    const { idx, text } = editing
    const clean = text.trim()
    setEditing(null)
    if (!clean) return
    const original = tRef.current[idx]?.text
    setTranscript(ts => ts.map((t, i) => (i === idx ? { ...t, text: clean, unclear: false } : t)))
    rt.current?.addSystemNote(`[Transcription correction: the student actually said "${clean}" (not "${original}").]`)
    const lastStudentIdx = tRef.current.map(t => t.speaker).lastIndexOf('student')
    if (idx === lastStudentIdx) runMentor(vivaRef.current ? 'viva' : 'turn', false)
  }

  const beginViva = () => {
    vivaRef.current = true; setViva(true); vivaAsked.current = 0
    addTurn({ speaker: 'system', text: 'Viva started. Answer Dr Koh\'s questions aloud.' })
    runMentor('viva', false)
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
  finishRef.current = finish

  // ---------- Timer ----------
  useEffect(() => {
    if (phase !== 'live') return
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startTime.current) / 1000)), 1000)
    return () => clearInterval(id)
  }, [phase])
  const remaining = minutes * 60 - elapsed
  useEffect(() => { if (mode === 'exam' && phase === 'live' && remaining <= 0) finish() }, [mode, phase, remaining, finish])

  const toggleMic = () => { micOnRef.current = !micOnRef.current; setMicOn(micOnRef.current); if (!examinerSpeakingRef.current) rt.current?.setMicEnabled(micOnRef.current) }
  const toggleVoice = () => { mentorVoiceRef.current = !mentorVoiceRef.current; setMentorVoice(mentorVoiceRef.current) }

  const cfg = station?.config
  const sections = useMemo(() => {
    const m = new Map<string, NonNullable<typeof cfg>['rubric']['criteria']>()
    cfg?.rubric.criteria.forEach(c => { if (!m.has(c.section)) m.set(c.section, []); m.get(c.section)!.push(c) })
    return [...m.entries()]
  }, [cfg])
  const findings = transcript.flatMap(t => t.findings ?? [])
  const lastLine = [...transcript].reverse().find(t => t.speaker !== 'system' && t.text)
  const caption = patientDraft ? { speaker: 'patient' as const, text: patientDraft } : lastLine
  const mood = cfg?.patient.emotional_state.match(/\b(anxious|worried|nervous|calm|distressed|uncomfortable|frightened|upset|tired)\b/i)?.[1]

  if (!cfg) return <div className="py-20 text-center">{err ? <ErrorBox>{err}</ErrorBox> : <Spinner label="Loading station" />}</div>

  // ---------- Briefing ----------
  if (phase === 'brief' || phase === 'connecting') {
    return (
      <div className="mx-auto max-w-3xl space-y-5 py-6">
        <div className="card p-6 sm:p-8">
          <span className={`chip ring-1 ${mode === 'lab' ? 'bg-teal-50 text-teal-700 ring-teal-200' : 'bg-navy-900 text-white ring-navy-900'}`}>{mode === 'lab' ? 'Lab Practice Mode' : 'Exam Simulation Mode'}</span>
          <h1 className="mt-3 text-2xl font-bold">{cfg.title}</h1>
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <div className="label">Station instructions</div>
            <p className="text-sm leading-relaxed text-slate-700">{cfg.candidate_instructions}</p>
            <div className="mt-3 text-sm text-slate-600">{mode === 'exam' ? <>Time allowed: <strong>{minutes} minutes</strong>. The station ends automatically.</> : 'No compulsory time limit.'}</div>
          </div>
          <ul className="mt-4 space-y-1.5 text-sm text-slate-600">
            <li>• You will enter the examination room face to face with the patient and Dr Koh. Speak to either of them naturally.</li>
            <li>• To examine, describe what you do, e.g. <em>“I'm going to listen to the front of the chest with the diaphragm, comparing both sides.”</em> Your hands appear on screen as a visual cue; marks come only from what you say.</li>
            <li>• Dr Koh will {mode === 'lab' ? 'teach, correct and challenge you' : 'give findings and ask assessment questions, without hints'}. Press <strong>I have finished</strong> for the viva.</li>
            <li>• Headphones are recommended. If a line is mis-heard, edit it in the transcript panel.</li>
            <li>• MediSim assesses verbal procedural knowledge only, not physical technique.</li>
          </ul>
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-teal-600" />
            <span>I agree to use my microphone for this simulation. Audio is streamed to OpenAI for real-time processing; <strong>MediSim does not store raw audio</strong>. Only the text transcript is kept, and you can delete it from your results.</span>
          </label>
          {aiReady === false && <div className="mt-4"><Notice tone="warn">Live AI is not configured on the server (missing OPENAI_API_KEY). The simulation cannot start; open the sample demonstration from the dashboard instead.</Notice></div>}
          <div className="mt-4"><ErrorBox>{err}</ErrorBox></div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn btn-primary px-5 py-3" disabled={!consent || phase === 'connecting' || !aiReady} onClick={() => start('voice')}>
              {phase === 'connecting' ? <><Loader2 className="h-4 w-4 animate-spin" /> Entering room…</> : <><Mic className="h-4 w-4" /> Enter room with voice</>}
            </button>
            <button className="btn btn-ghost px-5 py-3" disabled={phase === 'connecting' || !aiReady} onClick={() => start('text')}><Keyboard className="h-4 w-4" /> Use text mode instead</button>
          </div>
        </div>
      </div>
    )
  }

  // ---------- Immersive room ----------
  const ctrl = 'grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 disabled:opacity-40'
  return (
    <div className="flex h-[calc(100vh-88px)] min-h-[540px] gap-3">
      <div className="relative min-w-0 flex-1 overflow-hidden rounded-3xl bg-slate-900 shadow-xl">
        <ExamRoom sex={cfg.patient.sex} patientName={`${cfg.patient.name}, ${cfg.patient.age}`} patientMood={mood ? mood[0].toUpperCase() + mood.slice(1).toLowerCase() : undefined}
          examinerRole={examinerRole} patientSpeaking={patientSpeaking} examinerSpeaking={mentorSpeaking} action={action}
          levelRef={el => { roomEl.current = el }}>

          {/* top-left status */}
          <div className="absolute left-4 top-4 z-30 max-w-[60%] space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`chip ${mode === 'lab' ? 'bg-teal-600 text-white' : 'bg-navy-900 text-white'}`}>{mode === 'lab' ? 'Lab Practice' : 'Exam Simulation'}</span>
              {viva && <span className="chip bg-amber-500 text-white">Viva · up to {vivaLimit} questions</span>}
              <ConnBadge conn={inputMode === 'text' ? 'text' : conn} />
              {inputMode === 'voice' && conn === 'connected' && (
                <span className="chip bg-black/50 text-white backdrop-blur"><span className={`h-1.5 w-1.5 rounded-full ${micOn && !mentorSpeaking ? 'animate-pulse bg-rose-500' : 'bg-slate-400'}`} />
                  {!micOn ? 'Mic muted' : mentorSpeaking ? 'Mic paused while examiner speaks' : studentSpeaking ? 'Hearing you…' : 'Mic live'}</span>
              )}
              {mentorThinking && <span className="chip bg-black/50 text-white backdrop-blur"><Loader2 className="h-3 w-3 animate-spin" /> Dr Koh is observing</span>}
            </div>
            <div className="truncate text-lg font-bold text-navy-900 drop-shadow-[0_1px_1px_rgba(255,255,255,.8)]">{cfg.title}</div>
          </div>

          {/* top-right timer */}
          <div className={`absolute right-4 top-4 z-30 rounded-2xl px-4 py-2 text-center text-2xl font-bold tabular-nums shadow-lg backdrop-blur ${mode === 'exam' && remaining < 60 ? 'bg-rose-600 text-white' : 'bg-white/85 text-navy-900'}`} aria-live="polite">
            {mode === 'exam' ? fmtTime(remaining) : fmtTime(elapsed)}
            <div className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{mode === 'exam' ? 'remaining' : 'elapsed'}</div>
          </div>

          {/* errors */}
          <div className="absolute left-1/2 top-20 z-40 w-[min(640px,90%)] -translate-x-1/2 space-y-2">
            {conn === 'lost' && inputMode === 'voice' && (
              <Notice tone="warn" icon={<WifiOff className="mt-0.5 h-4 w-4" />}>Voice connection lost. <button className="font-semibold underline" onClick={() => connectVoice(true).catch(e => setErr((e as Error).message))}>Reconnect</button> or type below.</Notice>
            )}
            <ErrorBox>{err && <span>{err} <button className="ml-2 underline" onClick={() => setErr('')}>Dismiss</button></span>}</ErrorBox>
          </div>

          {/* caption */}
          {caption && (
            <div className="absolute bottom-24 left-1/2 z-30 w-[min(760px,88%)] -translate-x-1/2 text-center">
              <span className="inline-block rounded-xl bg-black/65 px-4 py-2 text-[15px] leading-snug text-white backdrop-blur">
                <strong className={caption.speaker === 'patient' ? 'text-sky-300' : caption.speaker === 'mentor' ? 'text-teal-300' : 'text-slate-300'}>
                  {caption.speaker === 'patient' ? cfg.patient.name.split(' ')[0] : caption.speaker === 'mentor' ? 'Dr Koh' : 'You'}:
                </strong>{' '}{caption.text.length > 220 ? caption.text.slice(0, 220) + '…' : caption.text}
              </span>
            </div>
          )}

          {/* quick type */}
          {quickType && (
            <form className="absolute bottom-24 left-1/2 z-40 flex w-[min(640px,90%)] -translate-x-1/2 gap-2 rounded-2xl bg-white/95 p-2 shadow-xl" onSubmit={e => { e.preventDefault(); sendText() }}>
              <input autoFocus className="input" value={textInput} onChange={e => setTextInput(e.target.value)} placeholder="Type what you say or do…" aria-label="Type a message" />
              <button className="btn btn-primary" disabled={!textInput.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
            </form>
          )}

          {/* control bar */}
          <div className="absolute bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/55 px-3 py-2 shadow-2xl backdrop-blur-md">
            {inputMode === 'voice' && (
              <button className={`${ctrl} ${!micOn ? '!bg-rose-600' : ''}`} onClick={toggleMic} disabled={conn !== 'connected'} title={micOn ? 'Mute microphone' : 'Unmute microphone'} aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}>
                {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
              </button>
            )}
            <button className={ctrl} onClick={() => setQuickType(v => !v)} title="Type instead" aria-label="Type instead"><Keyboard className="h-5 w-5" /></button>
            <button className={ctrl} onClick={toggleVoice} title={mentorVoice ? 'Examiner voice on' : 'Examiner voice off'} aria-label="Toggle examiner voice">{mentorVoice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
            {mode === 'lab' && !viva && <button className={ctrl} onClick={() => runMentor('hint', false)} disabled={mentorThinking} title="Ask for a hint" aria-label="Ask for a hint"><Lightbulb className="h-5 w-5" /></button>}
            {!viva && <button className="flex h-11 items-center gap-2 rounded-full bg-amber-500 px-4 text-sm font-semibold text-white hover:bg-amber-600" onClick={beginViva}><Flag className="h-4 w-4" /> I have finished</button>}
            <button className="flex h-11 items-center gap-2 rounded-full bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700" onClick={finish}><PhoneOff className="h-4 w-4" /> {mode === 'exam' ? 'Submit' : 'End'}</button>
            <button className={ctrl} onClick={() => setDrawer(v => !v)} title="Transcript panel" aria-label="Toggle transcript panel">{drawer ? <PanelRightClose className="h-5 w-5" /> : <PanelRightOpen className="h-5 w-5" />}</button>
          </div>
        </ExamRoom>
      </div>

      {/* side panel */}
      {drawer && (
        <aside className="card flex w-[340px] shrink-0 flex-col overflow-hidden xl:w-[380px]">
          <div className="flex items-center gap-1 border-b border-slate-100 p-2">
            {(['transcript', ...(mode === 'lab' ? ['checklist'] : ['station']), 'findings'] as Tab[]).map(t => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold capitalize ${tab === t ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}>
                {t}{t === 'findings' && findings.length > 0 && ` (${findings.length})`}
              </button>
            ))}
            <button className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" onClick={() => setDrawer(false)} aria-label="Close panel"><X className="h-4 w-4" /></button>
          </div>

          {tab === 'transcript' && <>
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
              {transcript.map((t, i) => (t.text || t.speaker === 'student') && (
                <Bubble key={i} t={t} mode={mode} editing={editing?.idx === i ? editing.text : null}
                  onEdit={() => setEditing({ idx: i, text: t.text })} onChange={text => setEditing({ idx: i, text })} onSave={saveEdit} onCancel={() => setEditing(null)} />
              ))}
              {patientDraft && <Bubble t={{ speaker: 'patient', text: patientDraft + ' …' }} mode={mode} />}
            </div>
            <form className="flex gap-2 border-t border-slate-100 p-2" onSubmit={e => { e.preventDefault(); sendText() }}>
              <input className="input" value={textInput} onChange={e => setTextInput(e.target.value)} aria-label="Type a message"
                placeholder={inputMode === 'text' ? 'Type what you say or do…' : 'Type instead of speaking…'} />
              <button className="btn btn-primary" disabled={!textInput.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
            </form>
          </>}

          {tab === 'checklist' && (
            <div className="flex-1 overflow-y-auto p-4">
              <div className="mb-2 flex items-center justify-between text-sm"><span className="font-semibold">Progress</span>
                <span className="text-slate-500">{Object.values(progress).filter(v => v === 'met').length}/{cfg.rubric.criteria.length}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${(100 * Object.values(progress).filter(v => v === 'met').length) / cfg.rubric.criteria.length}%` }} />
              </div>
              <div className="mt-3 space-y-3">
                {sections.map(([sec, cs]) => (
                  <div key={sec}>
                    <div className="label !mb-1">{sec}</div>
                    <ul className="space-y-1.5">{cs.map(c => {
                      const s = progress[c.id]
                      return (
                        <li key={c.id} className="flex items-start gap-2 text-xs leading-snug">
                          {s === 'met' ? <CheckCircle2 className="mt-px h-4 w-4 shrink-0 text-emerald-500" /> : s === 'partial' ? <CircleDot className="mt-px h-4 w-4 shrink-0 text-amber-500" /> : <Circle className="mt-px h-4 w-4 shrink-0 text-slate-300" />}
                          <span className={s === 'met' ? 'text-slate-400 line-through' : 'text-slate-700'}>{c.description}{c.critical && <span className="ml-1 font-semibold text-rose-600">•critical</span>}</span>
                        </li>
                      )
                    })}</ul>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-slate-400">Live progress is an estimate; the final assessment re-checks the full transcript.</p>
            </div>
          )}

          {tab === 'station' && (
            <div className="flex-1 overflow-y-auto p-4 text-sm leading-relaxed text-slate-700">
              <div className="label">Candidate instructions</div>{cfg.candidate_instructions}
              <p className="mt-3 text-[11px] text-slate-400">The marking checklist is hidden in Exam Mode.</p>
            </div>
          )}

          {tab === 'findings' && (
            <div className="flex-1 overflow-y-auto p-4">
              {findings.length === 0 ? <p className="text-sm text-slate-500">Describe an examination manoeuvre to receive findings.</p> : (
                <ul className="space-y-2">{findings.map(f => (
                  <li key={f.id} className="rounded-lg bg-teal-50/60 p-2.5 text-sm"><Stethoscope className="mr-1 inline h-3.5 w-3.5 text-teal-600" /><span className="font-semibold capitalize text-teal-800">{f.category}: </span>{f.text}</li>
                ))}</ul>
              )}
            </div>
          )}
        </aside>
      )}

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
  if (conn === 'text') return <span className="chip bg-black/50 text-white backdrop-blur"><Keyboard className="h-3 w-3" /> Text mode</span>
  if (conn === 'connected') return <span className="chip bg-emerald-600 text-white"><Wifi className="h-3 w-3" /> Voice connected</span>
  if (conn === 'connecting') return <span className="chip bg-sky-600 text-white"><RefreshCw className="h-3 w-3 animate-spin" /> Connecting</span>
  if (conn === 'lost') return <span className="chip bg-amber-500 text-white"><WifiOff className="h-3 w-3" /> Connection lost</span>
  return <span className="chip bg-black/50 text-white"><WifiOff className="h-3 w-3" /> Offline</span>
}

function Bubble({ t, mode, editing, onEdit, onChange, onSave, onCancel }: {
  t: LiveTurn; mode: Mode; editing?: string | null; onEdit?: () => void; onChange?: (s: string) => void; onSave?: () => void; onCancel?: () => void
}) {
  if (t.speaker === 'system') return <div className="fade-up mx-auto max-w-xs rounded-lg bg-slate-50 px-3 py-2 text-center text-xs text-slate-500">{t.text}</div>
  const student = t.speaker === 'student'
  const c = t.speaker === 'patient'
    ? { name: 'Patient', cls: 'bg-sky-50 text-navy-900 ring-1 ring-sky-100', tag: 'text-sky-700' }
    : t.speaker === 'mentor'
      ? { name: mode === 'lab' ? 'Dr Koh · Mentor' : 'Dr Koh · Examiner', cls: 'bg-teal-50 text-navy-900 ring-1 ring-teal-100', tag: 'text-teal-700' }
      : { name: 'You', cls: 'bg-navy-900 text-white', tag: 'text-slate-500' }
  return (
    <div className={`fade-up group flex ${student ? 'justify-end' : 'justify-start'}`}>
      <div className="max-w-[90%]">
        <div className={`mb-0.5 flex items-center gap-2 text-[11px] font-semibold ${c.tag} ${student ? 'justify-end' : ''}`}>
          {c.name}
          {student && t.text && editing == null && onEdit && (
            <button onClick={onEdit} className="flex items-center gap-0.5 font-normal text-slate-400 hover:text-teal-700" aria-label="Correct transcription"><Pencil className="h-3 w-3" /> edit</button>
          )}
        </div>
        {editing != null ? (
          <div className="flex gap-1">
            <input autoFocus className="input py-1.5 text-sm" value={editing} onChange={e => onChange?.(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onSave?.(); if (e.key === 'Escape') onCancel?.() }} />
            <button className="btn btn-primary px-2" onClick={onSave} aria-label="Save correction"><Check className="h-4 w-4" /></button>
          </div>
        ) : (
          <div className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${c.cls} ${student ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}>
            {t.text || <span className="inline-flex items-center gap-1 opacity-70"><Loader2 className="h-3 w-3 animate-spin" /> transcribing…</span>}
          </div>
        )}
        {student && t.unclear && editing == null && (
          <button onClick={onEdit} className="mt-1 text-[11px] font-semibold text-amber-600 hover:underline">This may have been mis-heard. Tap to correct</button>
        )}
      </div>
    </div>
  )
}
