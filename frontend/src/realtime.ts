/* OpenAI Realtime over WebRTC using a short-lived client secret minted by our backend.
   Flow: browser -> POST /api/realtime/session (backend creates ek_ secret) ->
   browser POSTs SDP offer to https://api.openai.com/v1/realtime/calls with the ephemeral key. */

export type RTEvent = { type: string; [k: string]: unknown }

export interface RealtimeHandlers {
  onEvent: (e: RTEvent) => void
  onState: (s: RTCPeerConnectionState | 'datachannel-open') => void
  onRemoteStream?: (s: MediaStream) => void
}

export class RealtimeClient {
  private pc: RTCPeerConnection | null = null
  private dc: RTCDataChannel | null = null
  private audioEl: HTMLAudioElement
  private micTrack: MediaStreamTrack | null = null
  private sender: RTCRtpSender | null = null
  private handlers: RealtimeHandlers

  constructor(handlers: RealtimeHandlers) {
    this.handlers = handlers
    this.audioEl = document.createElement('audio')
    this.audioEl.autoplay = true
  }

  async connect(ephemeralKey: string, mic: MediaStream) {
    const pc = new RTCPeerConnection()
    this.pc = pc
    pc.ontrack = e => { this.audioEl.srcObject = e.streams[0]; this.handlers.onRemoteStream?.(e.streams[0]) }
    pc.onconnectionstatechange = () => this.handlers.onState(pc.connectionState)
    this.micTrack = mic.getAudioTracks()[0]
    this.sender = pc.addTrack(this.micTrack, mic)

    const dc = pc.createDataChannel('oai-events')
    this.dc = dc
    dc.onmessage = m => { try { this.handlers.onEvent(JSON.parse(m.data)) } catch { /* ignore */ } }
    const opened = new Promise<void>((resolve, reject) => {
      dc.onopen = () => { this.handlers.onState('datachannel-open'); resolve() }
      setTimeout(() => reject(new Error('Timed out opening the realtime data channel')), 15000)
    })

    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    const r = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      body: offer.sdp,
      headers: { Authorization: `Bearer ${ephemeralKey}`, 'Content-Type': 'application/sdp' },
    })
    if (!r.ok) throw new Error(`Realtime connection failed (${r.status}): ${(await r.text()).slice(0, 200)}`)
    await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() })
    await opened
  }

  send(e: RTEvent) {
    if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(e))
  }

  /** Add context the patient should know without triggering a reply. */
  addSystemNote(text: string) {
    this.send({ type: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text }] } })
  }

  /** Add typed student text to the conversation (the turn-taking controller decides whether the patient replies). */
  addUserText(text: string) {
    this.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } })
  }

  /** Ask the patient to speak now. */
  requestPatientResponse() { this.send({ type: 'response.create' }) }

  /** Switch microphone without reconnecting. */
  async replaceMic(track: MediaStreamTrack) {
    const enabled = this.micTrack?.enabled ?? true
    track.enabled = enabled
    await this.sender?.replaceTrack(track)
    this.micTrack = track
  }

  setMicEnabled(on: boolean) { if (this.micTrack) this.micTrack.enabled = on }
  setPatientMuted(m: boolean) { this.audioEl.muted = m }
  get open() { return this.dc?.readyState === 'open' }

  close() {
    try { this.dc?.close() } catch { /* ignore */ }
    try { this.pc?.getSenders().forEach(s => s.track?.stop()) } catch { /* ignore */ }
    try { this.pc?.close() } catch { /* ignore */ }
    this.audioEl.srcObject = null
    this.pc = null; this.dc = null
  }
}
