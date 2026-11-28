/* Local-only session recording (MediaRecorder) stored in this browser's IndexedDB. Never uploaded. */

export interface StoredRecording { id: string; blob: Blob; mime: string; startOffset: number; createdAt: number }

const DB = 'medisim-local', STORE = 'recordings'
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' })
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export const recordings = {
  save: (r: StoredRecording) => tx('readwrite', s => s.put(r)),
  get: (id: string) => tx<StoredRecording | undefined>('readonly', s => s.get(id)).catch(() => undefined),
  delete: (id: string) => tx('readwrite', s => s.delete(id)),
  clear: () => tx('readwrite', s => s.clear()),
}

export class SessionRecorder {
  private rec: MediaRecorder | null = null
  private chunks: Blob[] = []
  mime = ''
  startedAt = 0

  start(stream: MediaStream) {
    const hasVideo = stream.getVideoTracks().length > 0
    const candidates = hasVideo ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
    this.mime = candidates.find(m => MediaRecorder.isTypeSupported(m)) ?? ''
    this.chunks = []
    this.rec = new MediaRecorder(stream, this.mime ? { mimeType: this.mime, videoBitsPerSecond: 900_000 } : undefined)
    this.rec.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data) }
    this.rec.start(1000)
    this.startedAt = Date.now()
  }

  get active() { return this.rec?.state === 'recording' }

  stop(): Promise<Blob | null> {
    return new Promise(resolve => {
      if (!this.rec || this.rec.state === 'inactive') return resolve(this.chunks.length ? new Blob(this.chunks, { type: this.mime }) : null)
      this.rec.onstop = () => resolve(new Blob(this.chunks, { type: this.mime || 'video/webm' }))
      this.rec.stop()
    })
  }
}
