export type Source = 'document' | 'generated'
export type Status = 'met' | 'partial' | 'not_demonstrated' | 'incorrect' | 'unable_to_assess'
export type Mode = 'lab' | 'exam'
export type Discipline = 'medicine' | 'nursing'

export interface ProvItem { text: string; source: Source }
export interface Criterion {
  id: string; section: string; description: string; marks: number | null; critical: boolean
  source: Source; source_ref: string | null; source_ref_verified?: boolean
}
export interface Finding { id: string; category: string; trigger: string; finding: string; source: Source }
export interface StationConfig {
  title: string; discipline: 'medicine' | 'nursing' | 'both'; summary: string; candidate_instructions: string
  time_limit_minutes: number; time_limit_source: Source
  learning_objectives: ProvItem[]; equipment: ProvItem[]; communication_requirements: ProvItem[]
  patient: { name: string; age: number; sex: 'male' | 'female'; occupation: string; presenting_complaint: string
    history: { topic: string; detail: string; source: Source }[]; emotional_state: string; personality: string; opening_line: string }
  findings: Finding[]
  rubric: { type: 'official' | 'formative'; total_marks: number | null; pass_mark: number | null; criteria: Criterion[] }
  critical_omissions: string[]; followup_questions: ProvItem[]; source_references: { label: string; excerpt: string }[]
  extraction_notes?: string[]
}
export interface Station { id: string; origin: 'builtin' | 'upload'; filename: string | null; confirmed: boolean; created_at: number; config: StationConfig }
export interface Turn { speaker: 'student' | 'patient' | 'mentor' | 'system'; text: string; t?: number; findings?: { id: string; category: string; text: string }[] }
export interface Score {
  earned: number; possible: number; assessable_possible: number; percent: number | null; pass_mark: number | null
  basis: 'official_rubric' | 'formative_checklist'; label: string; critical_missed: string[]; counts: Record<Status, number>
}
export interface ResultRow extends Criterion { status: Status; awarded: number | null; max: number | null; feedback: string; evidence: { turn: number; text: string }[] }
export interface Result {
  id: string; station_id: string; station_title?: string; mode: Mode; created_at?: number; is_sample: boolean
  discipline: Discipline; duration_seconds: number | null; score: Score; criteria: ResultRow[]
  incorrect_procedures: string[]; communication_feedback: string; clinical_reasoning_feedback: string
  improvements: string[]; next_session: string; transcript: Turn[]; external_verification: string
  multimodal?: { communication?: Record<string, unknown> | null; vision?: Record<string, unknown> & { available?: boolean; reason?: string } | null; metrics?: Record<string, unknown> | null }
  events?: { t: number; type: string; label: string }[]
}
export interface ResultSummary { id: string; station_id: string; station_title: string; mode: Mode; created_at: number; score: Score; is_sample: boolean }
export interface Health { ok: boolean; openai_configured: boolean; realtime_model: string; text_model: string; mentor_voice_provider: string; viva_questions?: number }
export interface MentorReply {
  speak: boolean; message: string; findings: { id: string; category: string; text: string }[]; spoken_text: string
  criteria_updates: { criterion_id: string; status: 'met' | 'partial' }[]
  patient_should_respond: boolean; speech_unclear: boolean; visual_action: import('./scene/types').VisualAction; station_complete: boolean
}
export type MentorRequest = 'start' | 'turn' | 'hint' | 'viva'

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response
  try {
    r = await fetch(path, init)
  } catch {
    throw new Error('Cannot reach the MediSim server. Is the backend running on port 8000?')
  }
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`
    try { const j = await r.json(); msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail) } catch { /* ignore */ }
    throw new Error(msg)
  }
  return r.json() as Promise<T>
}
const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const clean = (t: Turn[]) => t.filter(x => x.speaker !== 'system').map(({ speaker, text, t }) => ({ speaker, text, t }))

export const api = {
  health: () => req<Health>('/api/health'),
  stations: () => req<Station[]>('/api/stations'),
  station: (id: string) => req<Station>(`/api/stations/${id}`),
  updateStation: (id: string, config: StationConfig, confirmed?: boolean) => req<Station>(`/api/stations/${id}`, json({ config, confirmed }, 'PUT')),
  deleteStation: (id: string) => req(`/api/stations/${id}`, { method: 'DELETE' }),
  upload: (file: File, discipline: Discipline) => {
    const fd = new FormData(); fd.append('file', file); fd.append('discipline', discipline)
    return req<Station>('/api/materials/upload', { method: 'POST', body: fd })
  },
  realtimeSession: (station_id: string, mode: Mode) => req<{ client_secret: string; model: string; voice: string }>('/api/realtime/session', json({ station_id, mode })),
  patientReply: (station_id: string, transcript: Turn[]) => req<{ text: string }>('/api/patient/reply', json({ station_id, transcript: clean(transcript) })),
  mentor: (station_id: string, mode: Mode, transcript: Turn[], progress: Record<string, string>, revealed: string[], request: MentorRequest, extra: { viva_questions_asked?: number; minutes?: number } = {}) =>
    req<MentorReply>('/api/mentor', json({ station_id, mode, transcript: clean(transcript), progress, revealed_finding_ids: revealed, request, ...extra })),
  tts: async (text: string): Promise<Blob> => {
    const r = await fetch('/api/tts', json({ text }))
    if (!r.ok) throw new Error('TTS failed')
    return r.blob()
  },
  assess: (station_id: string, mode: Mode, discipline: Discipline, transcript: Turn[], duration_seconds: number, extra: Record<string, unknown> = {}) =>
    req<Result>('/api/assess', json({ station_id, mode, discipline, transcript: clean(transcript), duration_seconds, ...extra })),
  sample: () => req<Result>('/api/demo/sample-result', { method: 'POST' }),
  results: () => req<ResultSummary[]>('/api/results'),
  result: (id: string) => req<Result>(`/api/results/${id}`),
  deleteResult: (id: string) => req(`/api/results/${id}`, { method: 'DELETE' }),
}
