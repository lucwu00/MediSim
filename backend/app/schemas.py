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


class MentorDecision(BaseModel):
    should_speak: bool
    message: str = Field(description="What the mentor/examiner says aloud. Empty if should_speak is false.")
    reveal_finding_ids: List[str]
    criteria_updates: List[CriterionUpdate]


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
    request: Literal["turn", "hint", "end"] = "turn"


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


class PatientTextRequest(BaseModel):
    station_id: str
    transcript: List[TranscriptTurn]


class RealtimeRequest(BaseModel):
    station_id: str
    mode: Literal["lab", "exam"]


class TTSRequest(BaseModel):
    text: str
