import json
import logging

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from . import config, db, prompts
from .extraction import build_station, extract_text
from .llm import client, parse, text
from .schemas import (AssessmentLLM, AssessRequest, MentorDecision, MentorRequest,
                      PatientTextRequest, RealtimeRequest, TTSRequest)
from .scoring import compute_score
from .tts import synthesize

log = logging.getLogger("medisim")
app = FastAPI(title="MediSim API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def _startup():
    db.init_db()


def _require_key():
    if not config.openai_configured():
        raise HTTPException(503, "OPENAI_API_KEY is not configured on the server. Live AI features are unavailable; try the sample demonstration.")


def _station_or_404(sid: str) -> dict:
    s = db.get_station(sid)
    if not s:
        raise HTTPException(404, "Station not found")
    return s


def _ai_error(e: Exception, what: str):
    log.exception("%s failed", what)
    raise HTTPException(502, f"{what} failed: {type(e).__name__}: {str(e)[:300]}")


def _numbered(transcript) -> str:
    return "\n".join(f"[{i}] {t.speaker.upper()}: {t.text}" for i, t in enumerate(transcript))


# ---------------- Health ----------------
@app.get("/api/health")
def health():
    return {
        "ok": True,
        "openai_configured": config.openai_configured(),
        "realtime_model": config.REALTIME_MODEL,
        "text_model": config.TEXT_MODEL,
        "mentor_voice_provider": "elevenlabs" if (config.ELEVENLABS_API_KEY and config.ELEVENLABS_VOICE_ID) else "openai",
        "external_verification": "not_implemented",
        "viva_questions": config.VIVA_QUESTIONS,
    }


# ---------------- Stations / materials ----------------
@app.get("/api/stations")
def stations():
    return db.list_stations()


@app.get("/api/stations/{sid}")
def station(sid: str):
    return _station_or_404(sid)


@app.put("/api/stations/{sid}")
def update_station(sid: str, body: dict):
    s = _station_or_404(sid)
    if s["origin"] == "builtin":
        raise HTTPException(400, "The demo station cannot be edited.")
    cfg = body.get("config", s["config"])
    db.update_station(sid, cfg, confirmed=body.get("confirmed"))
    return db.get_station(sid)


@app.delete("/api/stations/{sid}")
def delete_station(sid: str):
    s = _station_or_404(sid)
    if s["origin"] == "builtin":
        raise HTTPException(400, "The demo station cannot be deleted.")
    db.delete_station(sid)
    return {"deleted": sid}


@app.post("/api/materials/upload")
async def upload(file: UploadFile = File(...), discipline: str = Form("medicine")):
    _require_key()
    data = await file.read()
    if len(data) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {config.MAX_UPLOAD_MB} MB).")
    try:
        doc_text = extract_text(file.filename or "upload.txt", data)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception:
        raise HTTPException(400, "Could not read this file. Is it a valid PDF?")
    if len(doc_text) < 80:
        raise HTTPException(400, "Very little text could be extracted. Scanned/image-only PDFs are not supported in this MVP.")
    try:
        cfg = await build_station(doc_text, discipline if discipline in ("medicine", "nursing") else "medicine")
    except Exception as e:
        _ai_error(e, "Document extraction")
    sid = db.create_station(cfg, file.filename or "upload", doc_text)
    return db.get_station(sid)


# ---------------- Realtime patient ----------------
@app.post("/api/realtime/session")
async def realtime_session(req: RealtimeRequest):
    _require_key()
    s = _station_or_404(req.station_id)
    cfg = s["config"]
    voice = "cedar" if cfg["patient"]["sex"] == "male" else "marin"
    try:
        secret = await client().realtime.client_secrets.create(
            expires_after={"anchor": "created_at", "seconds": 600},
            session={
                "type": "realtime",
                "model": config.REALTIME_MODEL,
                "instructions": prompts.patient_instructions(cfg, req.mode),
                "audio": {
                    "input": {
                        "transcription": {"model": config.TRANSCRIBE_MODEL, "language": "en",
                                          "prompt": prompts.transcription_prompt(cfg)},
                        # Responses are triggered by MediSim's turn-taking controller, not automatically,
                        # so the patient only answers words addressed to them and never talks over the examiner.
                        "turn_detection": {"type": "semantic_vad", "eagerness": "low",
                                           "create_response": False, "interrupt_response": True},
                        "noise_reduction": {"type": "near_field"},
                    },
                    "output": {"voice": voice},
                },
            },
        )
    except Exception as e:
        _ai_error(e, "Creating realtime session")
    return {"client_secret": secret.value, "expires_at": secret.expires_at, "model": config.REALTIME_MODEL, "voice": voice}


@app.post("/api/patient/reply")
async def patient_text_reply(req: PatientTextRequest):
    """Text fallback for the patient when WebRTC voice is unavailable."""
    _require_key()
    cfg = _station_or_404(req.station_id)["config"]
    convo = "\n".join(f"{t.speaker.upper()}: {t.text}" for t in req.transcript[-30:] if t.speaker in ("student", "patient", "mentor"))
    try:
        out = await text(config.FAST_TEXT_MODEL, prompts.patient_instructions(cfg, "lab") + "\n" + prompts.GUARD,
                         f"<transcript>\n{convo}\n</transcript>\nReply as the patient to the student's last message. Output only the patient's words.")
    except Exception as e:
        _ai_error(e, "Patient reply")
    return {"text": out.strip()}


# ---------------- Mentor / examiner ----------------
@app.post("/api/mentor")
async def mentor(req: MentorRequest):
    _require_key()
    cfg = _station_or_404(req.station_id)["config"]
    turns = req.transcript[-60:]
    since = 0
    for t in reversed(turns):
        if t.speaker == "mentor":
            break
        if t.speaker == "student":
            since += 1
    sections: dict[str, list[str]] = {}
    for c in cfg["rubric"]["criteria"]:
        sections.setdefault(c["section"], []).append(req.progress.get(c["id"], "not yet"))
    stage_lines = "\n".join(f"- {sec}: {sum(v != 'not yet' for v in vs)}/{len(vs)} criteria in progress" for sec, vs in sections.items())
    request_note = {
        "start": f"The station is starting now (time allowed: {req.minutes or cfg['time_limit_minutes']} minutes). Speak first.",
        "turn": "Decide your response to the latest student turn.",
        "hint": "The student pressed the hint button.",
        "viva": f"VIVA phase. Viva questions asked so far: {req.viva_questions_asked} of {config.VIVA_QUESTIONS}.",
    }[req.request]
    user = (
        f"Request: {req.request}. {request_note}\n"
        f"Student turns since you last spoke: {since}\n"
        f"Already revealed finding ids: {req.revealed_finding_ids or 'none'}\n"
        f"Stage progress:\n{stage_lines}\n"
        f"Criteria in progress: {json.dumps(req.progress) if req.progress else 'none'}\n"
        f"<transcript>\n{_numbered(turns)}\n</transcript>"
    )
    try:
        d: MentorDecision = await parse(config.FAST_TEXT_MODEL, prompts.mentor_system(cfg, req.mode), user, MentorDecision,
                                        effort=config.MENTOR_REASONING_EFFORT)
    except Exception as e:
        _ai_error(e, "Mentor")
    by_id = {f["id"]: f for f in cfg["findings"]}
    new_ids = [i for i in dict.fromkeys(d.reveal_finding_ids) if i in by_id and i not in req.revealed_finding_ids]
    findings = [{"id": i, "category": by_id[i]["category"], "text": by_id[i]["finding"]} for i in new_ids]
    valid_c = {c["id"] for c in cfg["rubric"]["criteria"]}
    updates = [u.model_dump() for u in d.criteria_updates if u.criterion_id in valid_c]
    message = d.message.strip() if d.should_speak else ""
    spoken = " ".join([message] + [f["text"] for f in findings]).strip()
    if d.speech_unclear:
        findings, updates, spoken = [], [], message  # never award or reveal on unclear speech
    station_complete = d.station_complete or (req.request == "viva" and req.viva_questions_asked > config.VIVA_QUESTIONS)
    return {
        "speak": bool(spoken), "message": message, "findings": findings, "spoken_text": spoken,
        "criteria_updates": updates,
        "patient_should_respond": d.patient_should_respond and req.request in ("turn", "hint"),
        "speech_unclear": d.speech_unclear,
        "visual_action": d.visual_action,
        "station_complete": station_complete,
    }


@app.post("/api/tts")
async def tts(req: TTSRequest):
    _require_key()
    if not req.text.strip():
        raise HTTPException(400, "Empty text")
    try:
        audio, mime, provider = await synthesize(req.text[:1500])
    except Exception as e:
        _ai_error(e, "Text-to-speech")
    return Response(content=audio, media_type=mime, headers={"X-Voice-Provider": provider})


# ---------------- Assessment ----------------
def _supplementary(req: AssessRequest) -> str:
    """Browser-measured observations, offered as context for communication feedback only."""
    parts = []
    if req.communication:
        parts.append(f"Communication timing (measured): {json.dumps(req.communication)[:1500]}")
    if req.vision and req.vision.get("available"):
        v = {k: req.vision.get(k) for k in ("face_visible_pct", "facing_screen_pct", "nods", "posture", "framing", "confidence")}
        parts.append(f"Camera observations (measured, approximate): {json.dumps(v)}")
    if not parts:
        return ""
    return ("\n<supplementary>\n" + "\n".join(parts) + "\n</supplementary>\n"
            "Supplementary data may inform communication_feedback as gentle, hedged self-review points only. "
            "It must NEVER change any criterion status, and never infer emotions, empathy or personality from it.")



@app.post("/api/assess")
async def assess(req: AssessRequest):
    _require_key()
    s = _station_or_404(req.station_id)
    cfg = s["config"]
    student_idx = {i for i, t in enumerate(req.transcript) if t.speaker == "student"}
    if not student_idx:
        raise HTTPException(400, "The transcript contains no student turns to assess.")
    try:
        a: AssessmentLLM = await parse(
            config.TEXT_MODEL, prompts.assessment_system(cfg, req.mode),
            f"<transcript>\n{_numbered(req.transcript)}\n</transcript>" + _supplementary(req), AssessmentLLM, effort="medium")
    except Exception as e:
        _ai_error(e, "Assessment")
    judgements = {}
    for j in a.judgements:
        ev = [i for i in j.evidence_turns if i in student_idx]
        status, feedback = j.status, j.feedback
        if status in ("met", "partial", "incorrect") and not ev:
            status = "not_demonstrated"  # never award without transcript evidence
            feedback = "No supporting statement was found in your transcript for this step."
        judgements[j.criterion_id] = {
            "status": status, "feedback": feedback,
            "evidence": [{"turn": i, "text": req.transcript[i].text} for i in ev[:3]],
        }
    score = compute_score(cfg["rubric"], judgements)
    for row in score["rows"]:
        jj = judgements.get(row["id"], {})
        row["feedback"] = jj.get("feedback", "No evidence found in the transcript.")
        row["evidence"] = jj.get("evidence", [])
    result = {
        "is_sample": False,
        "discipline": req.discipline,
        "duration_seconds": req.duration_seconds,
        "score": {k: v for k, v in score.items() if k != "rows"},
        "criteria": score["rows"],
        "incorrect_procedures": a.incorrect_procedures,
        "communication_feedback": a.communication_feedback,
        "clinical_reasoning_feedback": a.clinical_reasoning_feedback,
        "improvements": a.improvements,
        "next_session": a.next_session,
        "transcript": [t.model_dump() for t in req.transcript],
        "source_references": cfg.get("source_references", []),
        "external_verification": "not_performed",
        "multimodal": {"communication": req.communication, "vision": req.vision, "metrics": req.metrics},
        "events": (req.events or [])[:500],
    }
    rid = db.save_result(req.station_id, cfg["title"], req.mode, result)
    return {"id": rid, **result}


@app.post("/api/demo/sample-result")
def sample_result():
    """Clearly labelled, pre-written sample session for use without API credentials."""
    sample = json.loads((config.DATA_DIR / "sample_session.json").read_text(encoding="utf-8"))
    cfg = db.get_station("respiratory-demo")["config"]
    score = compute_score(cfg["rubric"], sample["judgements"])
    for row in score["rows"]:
        jj = sample["judgements"].get(row["id"], {})
        row["feedback"] = jj.get("feedback", "")
        row["evidence"] = [{"turn": i, "text": sample["transcript"][i]["text"]} for i in jj.get("evidence_turns", [])]
    result = {
        "is_sample": True,
        "discipline": "medicine",
        "duration_seconds": sample.get("duration_seconds"),
        "score": {k: v for k, v in score.items() if k != "rows"},
        "criteria": score["rows"],
        **{k: sample[k] for k in ("incorrect_procedures", "communication_feedback", "clinical_reasoning_feedback", "improvements", "next_session")},
        "transcript": sample["transcript"],
        "source_references": cfg.get("source_references", []),
        "external_verification": "not_performed",
    }
    rid = db.save_result("respiratory-demo", cfg["title"], "exam", result)
    return {"id": rid, **result}


@app.get("/api/results")
def results():
    return db.list_results()


@app.get("/api/results/{rid}")
def result(rid: str):
    r = db.get_result(rid)
    if not r:
        raise HTTPException(404, "Result not found")
    return r


@app.delete("/api/results/{rid}")
def delete_result(rid: str):
    db.delete_result(rid)
    return {"deleted": rid}


# ---------------- Serve built frontend (single-port deployment) ----------------
if config.FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    import mimetypes
    mimetypes.add_type("model/gltf-binary", ".glb")

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def spa(path: str):
        root = config.FRONTEND_DIST.resolve()
        f = (root / path).resolve()
        if path and f.is_relative_to(root) and f.is_file():
            return FileResponse(f)
        return FileResponse(config.FRONTEND_DIST / "index.html")
