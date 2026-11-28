import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2, Settings, VideoOff } from 'lucide-react'
import type { VisionLive } from './vision'

export function StudentCam({ stream, recording, visionOn, live, onVideo, cams, mics, camId, micId, onPickCam, onPickMic }: {
  stream: MediaStream | null; recording: boolean; visionOn: boolean; live: VisionLive | null
  onVideo: (v: HTMLVideoElement | null) => void
  cams: MediaDeviceInfo[]; mics: MediaDeviceInfo[]; camId: string; micId: string
  onPickCam: (id: string) => void; onPickMic: (id: string) => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [big, setBig] = useState(false)
  const [menu, setMenu] = useState(false)
  useEffect(() => { if (ref.current) ref.current.srcObject = stream; onVideo(stream ? ref.current : null) }, [stream, onVideo])

  return (
    <div className={`absolute right-4 top-[92px] z-30 overflow-hidden rounded-2xl bg-slate-900 shadow-2xl ring-2 ring-white/70 transition-all duration-300 ${big ? 'w-[min(420px,40%)]' : 'w-[min(220px,24%)]'}`}>
      <div className="relative aspect-video">
        {stream
          ? <video ref={ref} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" aria-label="Your webcam (mirrored)" />
          : <div className="grid h-full w-full place-items-center text-center text-[11px] text-white/80"><div><VideoOff className="mx-auto mb-1 h-5 w-5" />Camera off<br />visual feedback unavailable</div></div>}
        <div className="absolute left-1.5 top-1.5 flex flex-wrap gap-1">
          <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">You</span>
          {recording && <span className="flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />REC</span>}
        </div>
        {stream && (
          <div className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
            {!visionOn ? 'Visual analysis off' : !live ? 'Loading tracker…' : !live.faceVisible ? 'Face not detected' : live.facing ? 'Face tracked · facing screen' : 'Face tracked · turned away'}
          </div>
        )}
        <div className="absolute right-1 top-1 flex gap-1">
          <button onClick={() => setMenu(m => !m)} className="rounded bg-black/50 p-1 text-white hover:bg-black/70" aria-label="Camera and microphone settings"><Settings className="h-3.5 w-3.5" /></button>
          <button onClick={() => setBig(b => !b)} className="rounded bg-black/50 p-1 text-white hover:bg-black/70" aria-label={big ? 'Shrink preview' : 'Expand preview'}>{big ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}</button>
        </div>
      </div>
      {menu && (
        <div className="space-y-2 bg-white p-2 text-xs">
          <label className="block">Camera
            <select className="input mt-0.5 py-1 text-xs" value={camId} onChange={e => onPickCam(e.target.value)}>
              {cams.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
            </select></label>
          <label className="block">Microphone
            <select className="input mt-0.5 py-1 text-xs" value={micId} onChange={e => onPickMic(e.target.value)}>
              {mics.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Microphone ${i + 1}`}</option>)}
            </select></label>
        </div>
      )}
    </div>
  )
}
