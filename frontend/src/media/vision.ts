/* Local, in-browser observable-behaviour tracking with MediaPipe Tasks Vision.
   - No identity recognition, no emotion inference. Only face presence, head orientation, nods, shoulder posture, framing.
   - Models run on this device (WASM/WebGL). Model files are downloaded from Google's MediaPipe model storage on first use.
   - Adaptive sampling (≈5 fps, dropping to ≈2 fps if processing is slow) so voice and rendering stay smooth. */
import { FaceLandmarker, FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'

const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

export interface VisionLive { faceVisible: boolean; facing: boolean; yaw: number; pitch: number; shouldersVisible: boolean; fps: number }
export interface VisionObservation { t: number; kind: string; detail: string }
export interface VisionSummary {
  available: boolean; reason?: string
  samples: number; face_visible_pct: number | null; facing_screen_pct: number | null; nods: number | null
  posture: string | null; framing: string | null; confidence: string
  avg_process_ms: number | null; avg_fps: number | null
  observations: VisionObservation[]
}

const deg = (r: number) => (r * 180) / Math.PI

export class VisionTracker {
  private face: FaceLandmarker | null = null
  private pose: PoseLandmarker | null = null
  private timer = 0
  private running = false
  private interval = 200
  private t0 = 0
  private samples = 0; private faceVisible = 0; private facing = 0; private framedWell = 0
  private shoulderSamples = 0; private tiltSum = 0; private uprightCount = 0
  private procSum = 0; private nods = 0
  private pitchHist: { t: number; p: number }[] = []
  private lastNodAt = 0
  private awaySince: number | null = null; private lostSince: number | null = null
  private obs: VisionObservation[] = []
  private fpsWindow: number[] = []
  onLive?: (l: VisionLive) => void

  async init() {
    const files = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}mediapipe/wasm`)
    const make = async (delegate: 'GPU' | 'CPU') => Promise.all([
      FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: FACE_MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true }),
      PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: POSE_MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 }),
    ])
    try { [this.face, this.pose] = await make('GPU') } catch { [this.face, this.pose] = await make('CPU') }
  }

  start(video: HTMLVideoElement, sessionStart: number) {
    this.t0 = sessionStart
    this.running = true
    const loop = () => {
      if (!this.running) return
      if (video.readyState >= 2 && this.face && this.pose) this.sample(video)
      this.timer = window.setTimeout(loop, this.interval)
    }
    loop()
  }

  stop() { this.running = false; window.clearTimeout(this.timer) }

  private note(kind: string, detail: string, now: number) { this.obs.push({ t: (now - this.t0) / 1000, kind, detail }) }

  private sample(video: HTMLVideoElement) {
    const now = performance.now()
    const wall = Date.now()
    const fr = this.face!.detectForVideo(video, now)
    const pr = this.pose!.detectForVideo(video, now)
    const took = performance.now() - now
    this.procSum += took
    this.interval = took > 60 ? 500 : 200 // adaptive sampling on slower laptops
    this.samples++
    this.fpsWindow.push(wall); this.fpsWindow = this.fpsWindow.filter(x => wall - x < 2000)

    let yaw = 0, pitch = 0, visible = false, facing = false
    if (fr.faceLandmarks.length) {
      visible = true; this.faceVisible++
      const m = fr.facialTransformationMatrixes?.[0]?.data
      if (m) { yaw = deg(Math.atan2(-m[2], Math.hypot(m[6], m[10]))); pitch = deg(Math.atan2(m[6], m[10])) }
      facing = Math.abs(yaw) < 20 && Math.abs(pitch) < 20
      if (facing) this.facing++
      const xs = fr.faceLandmarks[0].map(p => p.x), ys = fr.faceLandmarks[0].map(p => p.y)
      const w = Math.max(...xs) - Math.min(...xs), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2
      if (w > 0.12 && w < 0.65 && cx > 0.2 && cx < 0.8 && cy > 0.15 && cy < 0.8) this.framedWell++
      // nod: pitch dips >7° and returns within 1.2 s
      this.pitchHist.push({ t: wall, p: pitch }); this.pitchHist = this.pitchHist.filter(h => wall - h.t < 1200)
      const ps = this.pitchHist.map(h => h.p)
      if (ps.length >= 4 && Math.max(...ps) - Math.min(...ps) > 7 && Math.abs(ps[0] - ps[ps.length - 1]) < 3 && wall - this.lastNodAt > 1500) {
        this.nods++; this.lastNodAt = wall
      }
    }
    // sustained-state observations
    if (!visible) { this.lostSince ??= wall; if (wall - this.lostSince > 3000 && wall - this.lostSince < 3000 + this.interval + 50) this.note('face_not_visible', 'Face not visible to the camera for over 3 s', wall) }
    else this.lostSince = null
    if (visible && !facing) { this.awaySince ??= wall; if (wall - this.awaySince > 4000 && wall - this.awaySince < 4000 + this.interval + 50) this.note('turned_away', `Head turned away from the screen for over 4 s (yaw ${yaw.toFixed(0)}°)`, wall) }
    else this.awaySince = null

    let shouldersVisible = false
    const lm = pr.landmarks?.[0]
    if (lm && (lm[11].visibility ?? 0) > 0.5 && (lm[12].visibility ?? 0) > 0.5) {
      shouldersVisible = true; this.shoulderSamples++
      const tilt = Math.abs(deg(Math.atan2(lm[11].y - lm[12].y, lm[11].x - lm[12].x)))
      const norm = tilt > 90 ? 180 - tilt : tilt
      this.tiltSum += norm
      if ((lm[0].visibility ?? 0) > 0.5 && lm[0].y < Math.min(lm[11].y, lm[12].y)) this.uprightCount++
    }
    this.onLive?.({ faceVisible: visible, facing, yaw, pitch, shouldersVisible, fps: this.fpsWindow.length / 2 })
  }

  summary(): VisionSummary {
    const pct = (n: number) => Math.round((100 * n) / Math.max(1, this.samples))
    const base = { samples: this.samples, observations: this.obs.slice(0, 200), avg_process_ms: this.samples ? Math.round(this.procSum / this.samples) : null }
    if (this.samples < 25 || this.faceVisible / Math.max(1, this.samples) < 0.3) {
      return { ...base, available: false, reason: this.samples < 25 ? 'Too few camera samples' : 'Face visible in under 30% of samples, so tracking confidence is too low',
        face_visible_pct: this.samples ? pct(this.faceVisible) : null, facing_screen_pct: null, nods: null, posture: null, framing: null, confidence: 'insufficient', avg_fps: null }
    }
    const tilt = this.shoulderSamples ? this.tiltSum / this.shoulderSamples : null
    const conf = this.faceVisible / this.samples > 0.8 && this.shoulderSamples / this.samples > 0.5 ? 'moderate' : 'low'
    return {
      ...base, available: true,
      face_visible_pct: pct(this.faceVisible),
      facing_screen_pct: Math.round((100 * this.facing) / Math.max(1, this.faceVisible)),
      nods: this.nods,
      posture: this.shoulderSamples / this.samples < 0.3 ? 'shoulders not in frame (unavailable)'
        : `${tilt! < 6 ? 'level' : tilt! < 12 ? 'slightly tilted' : 'tilted'} shoulders (avg ${tilt!.toFixed(0)}°), upright in ${Math.round(100 * this.uprightCount / this.shoulderSamples)}% of samples`,
      framing: `${pct(this.framedWell)}% of samples well framed`,
      confidence: conf,
      avg_fps: Math.round((this.samples / Math.max(1, (Date.now() - this.t0) / 1000)) * 10) / 10,
    }
  }

  close() { this.stop(); this.face?.close(); this.pose?.close() }
}
