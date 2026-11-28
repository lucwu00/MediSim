/* Preview build only: answers /api/* in the browser so the UI can be explored without the backend.
   Live AI (voice, mentor, upload extraction, assessment) is disabled. */
import station from './station.json'
import sample from './sample.json'

type Json = unknown
const results: Record<string, Json & { id: string; created_at: number }> = {}
const ok = (b: Json) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
const no = (status: number, detail: string) => new Response(JSON.stringify({ detail }), { status, headers: { 'Content-Type': 'application/json' } })
const LIVE = 'This is a preview build without the MediSim backend. Run the app locally with an OPENAI_API_KEY to use live AI features.'

export function installPreviewApi() {
  const realFetch = window.fetch.bind(window)
  window.confirm = () => true // the artifact sandbox blocks native dialogs
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith('/api/')) return realFetch(input, init)
    const method = (init?.method || 'GET').toUpperCase()
    const path = url.split('?')[0]
    await new Promise(r => setTimeout(r, 150))
    if (path === '/api/health') return ok({ ok: true, openai_configured: false, preview: true, realtime_model: 'gpt-realtime-2', text_model: 'gpt-5.4', mentor_voice_provider: 'openai' })
    if (path === '/api/stations') return ok([station])
    if (path === '/api/stations/respiratory-demo') return ok(station)
    if (path === '/api/results' && method === 'GET') {
      return ok(Object.values(results).sort((a, b) => b.created_at - a.created_at).map(r => {
        const x = r as Record<string, unknown>
        return { id: x.id, station_id: x.station_id, station_title: x.station_title, mode: x.mode, created_at: x.created_at, score: x.score, is_sample: true }
      }))
    }
    if (path === '/api/demo/sample-result') {
      const id = Math.random().toString(16).slice(2, 14)
      results[id] = { ...(sample as object), id, station_id: 'respiratory-demo', station_title: station.config.title, mode: 'exam', created_at: Date.now() / 1000 } as never
      return ok(results[id])
    }
    const m = path.match(/^\/api\/results\/(\w+)$/)
    if (m) {
      if (method === 'DELETE') { delete results[m[1]]; return ok({ deleted: m[1] }) }
      return results[m[1]] ? ok(results[m[1]]) : no(404, 'Result not found (preview results are kept only until the page reloads).')
    }
    return no(503, LIVE)
  }
}
export const IS_PREVIEW = true
