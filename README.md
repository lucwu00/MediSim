# MediSim

**Practise with AI. Perform with Confidence.**

MediSim is an OSCE and clinical-examination practice simulator for medical and nursing students. Students upload their own exam guides or marking rubrics, and MediSim turns them into voice-powered stations. Each station has an AI patient (OpenAI Realtime over WebRTC), an AI mentor or examiner, and transcript-based structured feedback.

> Educational simulation only. It is not a medical device or a patient consultation service. All patients are synthetic. Do not upload real patient records.

## Quick start

Prerequisites: Python 3.11+ and Node 20+.

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then set OPENAI_API_KEY
uvicorn app.main:app --reload --port 8000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                     # http://localhost:5173 (proxies /api to :8000)
```

**Single-port demo or deployment:** run `cd frontend && npm run build`, then start uvicorn. FastAPI serves the built app at http://localhost:8000. Any host that runs a Python web process (Render, Railway, Fly) works. Set `OPENAI_API_KEY` there. WebRTC microphone access needs HTTPS or localhost.

**Photorealistic examination room (recommended, about 2–5 minutes, uses your OpenAI image credits):**
```bash
cd backend
python scripts/generate_scene_assets.py          # writes frontend/public/scene/*.png
```
This generates the room, two fictional patients, the examiner and 8 first-person hand poses. Refresh the browser to use them. Until then, the room uses a clearly labelled illustrated fallback. Use `--force` to regenerate and `--only examiner` to redo one image.

**Without an API key:** the dashboard offers a **pre-written sample session**. It is labelled as sample content and is never presented as live AI output.

## Demo script (4 runs, about 3 min each)
Two preloaded stations fit the 3D characters (a man in his late 20s and the examiner). Switching discipline on the Simulation page selects the matching station.

| Run | Station | Mode | Say, for example |
|---|---|---|---|
| 1 | Respiratory Examination (Medicine Demo): Daniel Lim, 28, right lower lobe pneumonia | Lab | "I've cleaned my hands…", "I'd percuss the back of the chest comparing both sides", then ask "why?" and press the hint button |
| 2 | Same | Exam | Elicit dullness and bronchial breathing, press **I have finished**, answer the viva (CURB-65) |
| 3 | Vital Signs and Escalation (Nursing Demo): Ryan Tan, 27, day 1 after appendicectomy | Lab | "I'll take a tympanic temperature", "count the respiratory rate for 60 seconds", "calculate NEWS2" |
| 4 | Same | Exam | Measure all vitals, recognise NEWS2 = 7, give an ISBAR handover in the viva |

Uploaded documents are adapted to the same character (`PATIENT_PROFILE` in `.env`): if a document describes a different patient, the scenario's condition is changed to fit, and the document's marking criteria are kept unchanged.

## Architecture

```
frontend (React + Vite + TS + Tailwind)          backend (FastAPI + SQLite)
 ├─ Room: WebRTC ⇄ OpenAI Realtime (patient)  ←── POST /api/realtime/session  (mints ek_ client secret; key stays server-side)
 ├─ Room: student transcript → /api/mentor    ──→ gpt-5.4-mini structured output → finding IDs + criteria updates
 ├─ Room: mentor speech → /api/tts            ──→ OpenAI TTS (or ElevenLabs adapter)
 ├─ Materials: upload → /api/materials/upload ──→ PyMuPDF → gpt-5.4 structured StationConfig → validation
 └─ Results  ← /api/assess                    ──→ gpt-5.4 per-criterion judgements → deterministic scoring.py
```

Key design decisions:
- **Immersive room:** a first-person, face-to-face scene takes about 80% of the screen. The patient sits on the examination bed and Dr Koh stands beside it, with Zoom-style name tags, live captions, overlaid timer and controls, and a collapsible transcript, checklist and findings panel.
- **Turn-taking controller:** the Realtime session no longer replies automatically (`create_response: false`). After each student utterance, the examiner model routes the turn. The patient replies only to words addressed to them; descriptions of examination steps go to the examiner. Examiner speech is queued until the patient has finished, and the mic pauses while the examiner talks. If the examiner model is slow (over 4.5 s), the patient answers ordinary conversation anyway.
- **Examiner orchestration:** Dr Koh opens the station, gives findings, asks for clarification on vague descriptions, asks checkpoint questions after major stages (at most once per stage in Exam Mode), and teaches and challenges in Lab Mode. "I have finished" starts a viva of up to `VIVA_QUESTIONS` questions that builds on your earlier answers, then the station closes and is assessed automatically.
- **First-person hands:** hand hygiene, inspection, palpation, percussion, auscultation, pulse, blood pressure and positioning each trigger a hand or instrument overlay. A keyword guess shows it instantly and the examiner model refines it. It is labelled "visual cue only, not scored"; marks come only from the transcript.
- **Speech recognition:** `gpt-4o-transcribe` with an English-language, accent-aware prompt of station vocabulary. Garbled turns are flagged rather than guessed: nothing is awarded, and the patient or examiner asks you to repeat. Every student line in the transcript can be edited, and the correction is passed to the patient and re-checked by the examiner.
- **Consistent findings:** every station has fixed findings with IDs. The mentor model can only choose IDs, and the server reads out the stored text. Unknown IDs are discarded, so findings cannot drift or be invented.
- **Rubric security:** the patient prompt never contains the rubric or the findings. The examiner is told never to reveal criteria. Document text is wrapped as untrusted data.
- **Honest scoring:** the model judges each criterion and cites student-turn indices. Any "met", "partial" or "incorrect" without valid student evidence is downgraded to *not demonstrated*. The percentage is computed in Python from criterion marks (`scoring.py`). Rubric-based and formative scores are labelled differently.
- **Provenance:** every extracted item is tagged *From document* or *AI-generated*. Criterion excerpts are checked verbatim against the document, mismatches are flagged, and unverifiable "references" are removed. Without a marking scheme in the document, the score is a formative checklist score.

## Implemented (P0)
Preloaded respiratory station and sample rubric · PDF/TXT upload · extraction with review, edit and confirm · Lab Mode (checklist, live progress, hints, corrections, "why" questions) · Exam Mode (countdown, auto-submit, no coaching, end-of-station follow-up questions) · real-time voice patient · mentor/examiner with distinct voice · verbal examination recognition · transcript assessment · results page · text fallback (typed input over the realtime channel, or a fully text-based patient if WebRTC or the mic fails) · reconnect with context recap · saved results with deletion · disclaimers, PII warning, mic consent, no audio storage.

## 3D examination room
Put the model files in `frontend/public/models/`: `patient_young_male.glb`, `patient_older_male.glb`, `patient_older_female.glb`, `examiner_female.glb` (and optionally `examiner_male.glb`). The room picks the patient that fits the station: female → older woman, male aged 50+ → older man, otherwise → young man. The female examiner is used when present. The 3D room switches on automatically, with a 2D/3D toggle in the control bar.
The models are Mixamo characters (Adobe Mixamo licence, free to use in projects) and are deliberately not committed to git. To use other characters, download an FBX "with skin" from mixamo.com, convert it to GLB, then shrink it:
`npx gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 1024`.
Mixamo models have no facial blendshapes, so there is no lip-sync or blinking. Characters move with the voice through body and head animation.

## Webcam, recording and visual analysis
On the briefing screen there are three **separate, optional** consents:
- **Camera preview:** your mirrored webcam in a corner window. Switch camera or microphone with the gear icon.
- **Visual analysis (local):** MediaPipe face and pose tracking runs in your browser (first use downloads about 10 MB of model files from Google). It notes observable behaviour only: face in frame, facing the screen, nods, shoulder posture, framing. No face recognition, no emotion detection, never scored.
- **Recording:** webcam, your voice and the AI voices, stored **only in this browser** (IndexedDB). Play, download, delete and jump through the timeline on the results page.

Hands appear from the streaming transcript, often before you finish the sentence. "I would not…" is ignored. See `IMPLEMENTATION_CHECKLIST.md` for exact status.

## Simulated vs live
| Element | Status |
|---|---|
| Patient voice | **Live**: OpenAI Realtime, speech-to-speech |
| Examiner voice and decisions | **Live**: OpenAI text model decides, OpenAI TTS (or ElevenLabs) speaks |
| Characters | **Simulated**: AI-generated still images (or the illustrated fallback) animated by audio level (speaking motion, glow, mouth movement on the illustrations). Not live video avatars, no facial expressions or lip-sync |
| Hands and instruments | **Simulated**: pre-drawn or pre-generated overlays triggered by what you say |
| Physical findings | **Scripted**: fixed per station, selected by the examiner model |
| Camera observations | **Live, local**: MediaPipe in the browser; observable behaviour only, not scored |
| 3D room | **Live 3D rendering** with skeletal animation; no facial lip-sync (models lack blendshapes); hands are 2D overlays |

## Deferred / limitations
- **External guideline verification (WHO / MOH / NICE) is not implemented.** The UI states this on every station and result.
- Inworld integration was not added. Live video avatars and facial expressions are not implemented (see the table above). ElevenLabs is an optional mentor-voice adapter (`ELEVENLABS_*` in `.env`) and was not tested live.
- Scanned (image-only) PDFs are not supported (no OCR).
- MediSim assesses verbal procedural knowledge only. Virtual hands show your stated intentions, not that you can physically perform a procedure. Camera observations describe observable behaviour, not emotion, empathy or competence. It cannot assess palpation pressure, dexterity or bedside technique.
- No authentication. The SQLite database is local and single-user.
- Live OpenAI calls were not exercised in the build environment. API shapes were checked against the official OpenAI Python SDK, and the backend was tested end-to-end against a local mock. Model IDs are configurable in `.env` if your account lacks access to the defaults.

## Configuration (`backend/.env`)
| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | – | Required for live features |
| `OPENAI_REALTIME_MODEL` | `gpt-realtime-2` | Patient voice |
| `OPENAI_TRANSCRIBE_MODEL` | `gpt-4o-mini-transcribe` | Student speech transcription |
| `OPENAI_TEXT_MODEL` | `gpt-5.4` | Extraction and assessment |
| `OPENAI_FAST_TEXT_MODEL` | `gpt-5.4-mini` | Mentor turns and text-mode patient |
| `OPENAI_TTS_MODEL` / `OPENAI_MENTOR_VOICE` | `gpt-4o-mini-tts` / `coral` | Mentor voice |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | – | Optional mentor voice provider |
