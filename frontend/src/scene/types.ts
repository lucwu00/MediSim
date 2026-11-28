export type VisualAction =
  | 'none' | 'hand_hygiene' | 'gloves' | 'inspection' | 'palpation' | 'chest_expansion' | 'percussion' | 'auscultation'
  | 'pulse' | 'capillary_refill' | 'blood_pressure' | 'respiratory_rate' | 'temperature' | 'oxygen_saturation'
  | 'abdominal_palpation' | 'positioning'

export const ACTION_LABEL: Record<VisualAction, string> = {
  none: '', hand_hygiene: 'Hand hygiene', gloves: 'Gloves', inspection: 'Inspection', palpation: 'Palpation',
  chest_expansion: 'Chest expansion', percussion: 'Percussion', auscultation: 'Auscultation', pulse: 'Radial pulse',
  capillary_refill: 'Capillary refill', blood_pressure: 'Blood pressure', respiratory_rate: 'Respiratory rate',
  temperature: 'Temperature', oxygen_saturation: 'Oxygen saturation', abdominal_palpation: 'Abdominal palpation', positioning: 'Positioning',
}

/** Instrument per action (reported in the structured action event). */
export const INSTRUMENT: Partial<Record<VisualAction, string>> = {
  auscultation: 'stethoscope', blood_pressure: 'blood pressure cuff', oxygen_saturation: 'pulse oximeter', temperature: 'thermometer',
  inspection: 'penlight', hand_hygiene: 'alcohol hand rub', gloves: 'nitrile gloves', respiratory_rate: 'watch',
}

/** Which hand artwork to use when an action has no dedicated asset. */
export const ART_ALIAS: Record<VisualAction, VisualAction> = {
  none: 'none', hand_hygiene: 'hand_hygiene', gloves: 'hand_hygiene', inspection: 'inspection', palpation: 'palpation',
  chest_expansion: 'palpation', percussion: 'percussion', auscultation: 'auscultation', pulse: 'pulse', capillary_refill: 'pulse',
  blood_pressure: 'blood_pressure', respiratory_rate: 'pulse', temperature: 'inspection', oxygen_saturation: 'pulse',
  abdominal_palpation: 'palpation', positioning: 'positioning',
}

export interface ActionEvent {
  action: VisualAction; procedure: string; location: string | null; instrument: string | null
  confidence: number; source: 'partial-transcript' | 'final-transcript' | 'examiner-model'; t: number; animation: string
}

/* Ordered most specific first. Purely visual; never used for scoring. */
const RULES: [VisualAction, RegExp][] = [
  ['gloves', /\b(put(ting)? on (some |a pair of )?gloves|don(ning)? gloves|glove up)\b/i],
  ['hand_hygiene', /\b(hand ?(hygiene|rub|gel|wash)|wash(ing|ed)? (my |your )?hands|clean(ing|ed)? my hands|sani?ti[sz]|alcohol (gel|rub))/i],
  ['oxygen_saturation', /\b(oxygen sat|o2 sat|sats\b|spo2|pulse ox)/i],
  ['blood_pressure', /\b(blood pressure|\bbp\b|sphygmo|cuff)/i],
  ['respiratory_rate', /\b(respiratory rate|count(ing)? (the |his |her )?(breaths|respirations|breathing rate))/i],
  ['temperature', /\b(temperature|thermometer|tympanic)\b/i],
  ['capillary_refill', /\b(capillary refill|cap refill|crt\b)/i],
  ['auscultation', /\b(auscultat|listen(ing)? (to|with|over)|stethoscope|breath sounds|heart sounds)/i],
  ['percussion', /\b(percuss|percussion|tap(ping)? (on|over) )/i],
  ['chest_expansion', /\b(chest expansion|expansion|thumbs? (meet|together|in the midline))/i],
  ['abdominal_palpation', /\b(palpat\w* (the )?abdomen|abdominal palpation|feel (the |his |her )?(tummy|abdomen))/i],
  ['pulse', /\b(pulse|radial|heart rate)/i],
  ['palpation', /\b(palpat|feel(ing)? (for|the)|fremitus|trachea|lymph nodes?|apex beat)/i],
  ['positioning', /\b(position|sit (you )?up|45 degrees|lie (you )?(down|flat|back)|lean forward|sit forward|raise (your|the) (arms|bed))/i],
  ['inspection', /\b(inspect|look(ing)? (at|for)|observe|end of the bed|pen ?(torch|light))/i],
]
const NEGATION = /\b(not|never|no need to|without|won'?t|don'?t|wouldn'?t|shouldn'?t|skip|avoid)\b[^.!?]{0,28}$/i
const LOCATIONS: [RegExp, string][] = [
  [/anterior|front/i, 'anterior chest'], [/posterior|back/i, 'posterior chest'], [/axill|side/i, 'axillae'],
  [/\bbase/i, 'lung bases'], [/apex|apices/i, 'apices'], [/wrist|radial/i, 'wrist'], [/abdom|tummy/i, 'abdomen'],
  [/neck|trachea/i, 'neck'], [/hand|nail|finger/i, 'hands'], [/face|eye|mouth/i, 'face'], [/arm/i, 'upper arm'], [/chest|lung/i, 'chest'],
]

export function detectAction(text: string, source: ActionEvent['source'], t: number): ActionEvent | null {
  for (const [action, re] of RULES) {
    const m = re.exec(text)
    if (!m) continue
    if (NEGATION.test(text.slice(0, m.index))) return null // "I would not palpate…" → no action
    const loc = LOCATIONS.find(([r]) => r.test(text))?.[1] ?? null
    return {
      action, procedure: ACTION_LABEL[action], location: loc, instrument: INSTRUMENT[action] ?? null,
      confidence: source === 'final-transcript' ? 0.8 : 0.65, source, t, animation: `hand_${ART_ALIAS[action]}`,
    }
  }
  return null
}

/** Back-compat helper. */
export function guessAction(text: string): VisualAction { return detectAction(text, 'final-transcript', 0)?.action ?? 'none' }
