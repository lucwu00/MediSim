"""Pydantic models. Station models double as OpenAI structured-output schemas,
so every field is required (nullable where optional)."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Source = Literal["document", "generated"]
CriterionStatus = Literal["met", "partial", "not_demonstrated", "incorrect", "unable_to_assess"]


class ProvItem(BaseModel):
    text: str
    source: Source


class HistoryItem(BaseModel):
    topic: str = Field(description="e.g. presenting complaint, past medical history, medications, social")
    detail: str
    source: Source


class Patient(BaseModel):
    name: str
    age: int
    sex: Literal["male", "female"]
    occupation: str
    presenting_complaint: str
    history: List[HistoryItem]
    emotional_state: str
    personality: str
    opening_line: str


class Finding(BaseModel):
    id: str
    category: Literal["inspection", "palpation", "percussion", "auscultation", "vitals", "general", "other"]
    trigger: str = Field(description="The examination manoeuvre that elicits this finding")
    finding: str = Field(description="The fixed fictional finding the examiner reports")
    source: Source


class Criterion(BaseModel):
    id: str
    section: str
    description: str
    marks: Optional[float] = Field(description="Marks exactly as allocated in the document; null if not given")
    critical: bool = Field(description="True for critical safety steps (e.g. hand hygiene, consent, identity)")
    source: Source
    source_ref: Optional[str] = Field(description="Short verbatim excerpt from the document supporting this criterion; null if generated")


class Rubric(BaseModel):
    type: Literal["official", "formative"] = Field(
        description="official only when the document itself provides marking criteria; otherwise formative"
    )
    total_marks: Optional[float]
    pass_mark: Optional[float]
    criteria: List[Criterion]


class SourceRef(BaseModel):
    label: str
    excerpt: str


class StationConfig(BaseModel):
    title: str
    discipline: Literal["medicine", "nursing", "both"]
    summary: str
    candidate_instructions: str
    time_limit_minutes: int
    time_limit_source: Source
    learning_objectives: List[ProvItem]
    equipment: List[ProvItem]
    communication_requirements: List[ProvItem]
    patient: Patient
    findings: List[Finding]
    rubric: Rubric
    critical_omissions: List[str]
    followup_questions: List[ProvItem]
    source_references: List[SourceRef]


# ---------- Mentor ----------
class CriterionUpdate(BaseModel):
    criterion_id: str
    status: Literal["met", "partial"]


VisualAction = Literal["none", "hand_hygiene", "gloves", "inspection", "palpation", "chest_expansion", "percussion", "auscultation", "pulse",
                       "capillary_refill", "blood_pressure", "respiratory_rate", "temperature", "oxygen_saturation", "abdominal_palpation", "positioning"]


class MentorDecision(BaseModel):
    patient_should_respond: bool = Field(
        description="True if the student's latest words are addressed to the patient (greeting, questions, consent, instructions such as 'take a deep breath') and need a spoken patient reply. False if addressed only to the examiner/mentor.")
    speech_unclear: bool = Field(description="True if the latest student turn looks garbled or mis-transcribed so its meaning cannot be determined")
    should_speak: bool
    message: str = Field(description="What the mentor/examiner says aloud. Empty if should_speak is false.")
    reveal_finding_ids: List[str]
    criteria_updates: List[CriterionUpdate]
    visual_action: VisualAction = Field(description="Physical examination action the student just described performing, for a visual cue only")
    station_complete: bool = Field(description="True only when closing the station after the viva is finished")


class TranscriptTurn(BaseModel):
    speaker: Literal["student", "patient", "mentor", "system"]
    text: str
    t: Optional[float] = None


class MentorRequest(BaseModel):
    station_id: str
    mode: Literal["lab", "exam"]
    transcript: List[TranscriptTurn]
    progress: dict = {}
    revealed_finding_ids: List[str] = []
    request: Literal["start", "turn", "hint", "viva"] = "turn"
    viva_questions_asked: int = 0
    minutes: Optional[int] = None


# ---------- Assessment ----------
class CriterionJudgement(BaseModel):
    criterion_id: str
    status: CriterionStatus
    evidence_turns: List[int] = Field(description="Indices of STUDENT turns that evidence this criterion")
    feedback: str


class AssessmentLLM(BaseModel):
    judgements: List[CriterionJudgement]
    incorrect_procedures: List[str]
    communication_feedback: str
    clinical_reasoning_feedback: str
    improvements: List[str]
    next_session: str


class AssessRequest(BaseModel):
    station_id: str
    mode: Literal["lab", "exam"]
    discipline: Literal["medicine", "nursing"] = "medicine"
    transcript: List[TranscriptTurn]
    duration_seconds: Optional[float] = None
    # Supplementary, browser-computed and never scored: communication timing, computer-vision observations, event timeline.
    communication: Optional[dict] = None
    vision: Optional[dict] = None
    events: Optional[List[dict]] = None
    metrics: Optional[dict] = None


class PatientTextRequest(BaseModel):
    station_id: str
    transcript: List[TranscriptTurn]


class RealtimeRequest(BaseModel):
    station_id: str
    mode: Literal["lab", "exam"]


class TTSRequest(BaseModel):
    text: str
