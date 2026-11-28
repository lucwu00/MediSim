export type VisualAction = 'none' | 'hand_hygiene' | 'inspection' | 'palpation' | 'percussion' | 'auscultation' | 'pulse' | 'blood_pressure' | 'positioning'

export const ACTION_LABEL: Record<VisualAction, string> = {
  none: '', hand_hygiene: 'Hand hygiene', inspection: 'Inspection', palpation: 'Palpation', percussion: 'Percussion',
  auscultation: 'Auscultation', pulse: 'Pulse', blood_pressure: 'Blood pressure', positioning: 'Positioning',
}

/** Instant client-side guess so the hands appear immediately; the examiner model's visual_action refines it.
 *  Purely visual: never used for scoring. Order matters (most specific first). */
const RULES: [VisualAction, RegExp][] = [
  ['hand_hygiene', /\b(hand ?(hygiene|rub|gel|wash)|wash(ing|ed)? (my|your)? ?hands|clean(ing|ed)? my hands|sani?ti[sz]|alcohol (gel|rub))/i],
  ['auscultation', /\b(auscultat|listen(ing)? (to|with)|stethoscope|breath sounds|heart sounds)/i],
  ['percussion', /\b(percuss|percussion|tap(ping)? (on|over) )/i],
  ['blood_pressure', /\b(blood pressure|\bbp\b|sphygmo|cuff)/i],
  ['pulse', /\b(pulse|radial|heart rate)/i],
  ['palpation', /\b(palpat|feel(ing)? (for|the)|chest expansion|fremitus|trachea|lymph nodes?|apex beat)/i],
  ['positioning', /\b(position|sit (you )?up|45 degrees|lie (you )?(down|flat|back)|lean forward|sit forward)/i],
  ['inspection', /\b(inspect|look(ing)? (at|for)|observe|end of the bed|pen ?torch)/i],
]
export function guessAction(text: string): VisualAction {
  for (const [a, re] of RULES) if (re.test(text)) return a
  return 'none'
}
