# MediSim implementation checklist

Status key: ✅ done and tested · 🟡 done, needs live verification on a real machine · ⛔ blocked or deferred (reason given)

Test environment note: Claude's build workspace cannot reach OpenAI, Google model storage or a real camera. Flows were tested in headless Chrome with a fake camera and microphone and a local OpenAI mock. Live voice, real MediaPipe tracking and real AI output must be verified on a laptop.

## Core (earlier phases)
- ✅ FastAPI backend, SQLite, React/Vite/TS/Tailwind frontend
- ✅ Preloaded respiratory station and sample rubric
- ✅ PDF/TXT upload → structured station, provenance tags, excerpt verification, review/edit/confirm
- ✅ Lab Mode and Exam Mode (checklist, hints, countdown, auto-submit)
- 🟡 OpenAI Realtime voice patient over WebRTC with an ephemeral key
- ✅ Examiner orchestration: opening, findings, clarification, stage checkpoints, viva, auto-close
- ✅ Turn-taking controller (patient replies only when addressed, no overlapping speech)
- ✅ Deterministic rubric scoring with evidence guard
- ✅ Immersive 2D first-person room; 🟡 photorealistic stills via `scripts/generate_scene_assets.py`
- ⛔ External guideline verification (WHO/MOH/NICE): not implemented; the UI states this everywhere

## Phase 1: webcam, consent, recording
- ✅ Separate consents: microphone (required), camera preview, local visual analysis, recording
- ✅ Mirrored webcam picture-in-picture, expandable; camera on/off; camera and microphone selection
- ✅ Voice-only fallback when the camera is declined ("visual feedback unavailable")
- ✅ MediaRecorder recording of webcam video, mic audio and AI voices (mixed), with REC indicator
- ✅ Stored locally in IndexedDB only; playback, download and delete on the results page
- ✅ Timestamped timeline (turns, actions, findings, interruptions, camera notes) with click-to-seek; evidence quotes seek too

## Phase 2: computer vision
- 🟡 MediaPipe Tasks Vision (face landmarker and pose landmarker lite) running locally in the browser, WASM bundled
- 🟡 Face visibility, head yaw/pitch, facing-screen %, nods, shoulder tilt/upright, framing, confidence, timestamped observations
- ✅ Reports "unavailable" when samples or face visibility are insufficient
- ✅ Adaptive sampling (5 fps, or 2 fps on slow machines); module lazy-loaded
- ⛔ Web Worker: runs on the main thread at low fps. Moving it to a worker (OffscreenCanvas + ImageBitmap transfer) is the next step
- ✅ No identity recognition, no emotion inference, never scored

## Phase 3: voice-triggered actions
- ✅ Structured action events: action, procedure, location, instrument, confidence, source, timestamp, animation id
- ✅ Triggered from the streaming partial transcript (before you finish speaking), refined by the examiner model
- ✅ Negation guard ("I would not palpate…"), 6 s duplicate suppression
- ✅ 15 actions incl. gloves, chest expansion, capillary refill, SpO2, RR, temperature, abdominal palpation
- ✅ Latency metrics: action event → paint, speech start → action, actions before end of speech; API call counts

## Phase 4: interactive 3D room
- ⛔ Not built. Blocked on licensed, rigged human 3D models, which cannot be downloaded from the build environment, and on time.
  Needed: rigged GLB characters with blendshapes or visemes (e.g. Mixamo/Character Creator, licence checked), placed in `frontend/public/models/`.
  Then: React Three Fiber room, idle/breathing/blink, audio-driven jaw/visemes, IK hands to anatomical targets.

## Phase 5: multimodal assessment
- ✅ Communication timing (pace, speaking time, interruptions) and camera observations sent with the transcript
- ✅ Used only for hedged communication feedback; never changes criterion status
- ✅ Results: session review, timeline, communication/observable-behaviour panel, performance panel
- ⛔ Per-category dashboard (clinical knowledge, safety, sequence, time management): deferred

## Not integrated
- ⛔ Inworld, Lovable: no integration in the app. ElevenLabs: optional mentor-voice adapter, not tested with a real key.
