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

**Without an API key:** the dashboard offers a **pre-written sample session**. It is labelled as sample content and is never presented as live AI output.

## Demo script (≈3 min)
1. Dashboard → **Start practice** → Respiratory Examination (Demo) → Lab Mode → **Enter examination room**.
2. Tick the mic consent box → **Start voice simulation**. The patient (Mr Lim) greets you.
3. Say: *"Hi, I'm Alex, a medical student. Can I confirm your name and date of birth?"* → *"I've cleaned my hands. I'd like to examine your chest, is that okay?"* → *"I'd now percuss the chest, comparing left and right."* The mentor reads out the fixed finding, and the checklist updates.
4. Press **Ask for a hint**, then **Finish session** to see the scored, criterion-by-criterion results with transcript evidence.
5. Materials → upload `samples/nursing_vital_signs_osce.txt` (Nursing) → review the extracted rubric (it keeps the original 20-mark allocation) → **Confirm** → run it in **Exam Mode**. In Exam Mode there is a countdown, no checklist and no coaching, and the station ends automatically.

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
- **Turn-taking:** the patient is the only Realtime session. The mentor/examiner speaks through queued TTS that waits until the patient finishes. The mic is muted while the mentor speaks, so the two characters never talk over each other. Mentor lines are added to the patient's context as system notes.
- **Consistent findings:** every station has fixed findings with IDs. The mentor model can only choose IDs, and the server reads out the stored text. Unknown IDs are discarded, so findings cannot drift or be invented.
- **Rubric security:** the patient prompt never contains the rubric or the findings. The examiner is told never to reveal criteria. Document text is wrapped as untrusted data.
- **Honest scoring:** the model judges each criterion and cites student-turn indices. Any "met", "partial" or "incorrect" without valid student evidence is downgraded to *not demonstrated*. The percentage is computed in Python from criterion marks (`scoring.py`). Rubric-based and formative scores are labelled differently.
- **Provenance:** every extracted item is tagged *From document* or *AI-generated*. Criterion excerpts are checked verbatim against the document, mismatches are flagged, and unverifiable "references" are removed. Without a marking scheme in the document, the score is a formative checklist score.

## Implemented (P0)
Preloaded respiratory station and sample rubric · PDF/TXT upload · extraction with review, edit and confirm · Lab Mode (checklist, live progress, hints, corrections, "why" questions) · Exam Mode (countdown, auto-submit, no coaching, end-of-station follow-up questions) · real-time voice patient · mentor/examiner with distinct voice · verbal examination recognition · transcript assessment · results page · text fallback (typed input over the realtime channel, or a fully text-based patient if WebRTC or the mic fails) · reconnect with context recap · saved results with deletion · disclaimers, PII warning, mic consent, no audio storage.

## Deferred / limitations
- **External guideline verification (WHO / MOH / NICE) is not implemented.** The UI states this on every station and result.
- Inworld integration was not added. ElevenLabs is an optional mentor-voice adapter (`ELEVENLABS_*` in `.env`) and was not tested live.
- Scanned (image-only) PDFs are not supported (no OCR).
- MediSim assesses verbal procedural knowledge only. It cannot assess palpation pressure, dexterity or bedside technique.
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
