import io
import re

import pymupdf as fitz

from . import config, prompts
from .llm import parse
from .schemas import StationConfig


def extract_text(filename: str, data: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        with fitz.open(stream=io.BytesIO(data), filetype="pdf") as doc:
            parts = [f"[Page {i + 1}]\n{page.get_text()}" for i, page in enumerate(doc)]
        return "\n".join(parts).strip()
    if name.endswith((".txt", ".md", ".text")):
        return data.decode("utf-8", errors="replace").strip()
    raise ValueError("Unsupported file type. Please upload a PDF or plain-text (.txt/.md) file.")


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def post_validate(cfg: dict, doc_text: str) -> dict:
    """Guard against fabrication: verify excerpts against the document and downgrade unsupported claims."""
    notes = []
    ndoc = _norm(doc_text)
    crit = cfg["rubric"]["criteria"]
    seen = set()
    for i, c in enumerate(crit):
        if not c["id"] or c["id"] in seen:
            c["id"] = f"C{i + 1:02d}"
        seen.add(c["id"])
        ref = c.get("source_ref")
        verified = bool(ref) and _norm(ref)[:120] in ndoc
        c["source_ref_verified"] = verified
        if c["source"] == "document" and not verified:
            notes.append(f"{c['id']}: excerpt could not be matched verbatim in the document; please check this criterion.")
    fseen = set()
    for i, f in enumerate(cfg["findings"]):
        if not f["id"] or f["id"] in fseen:
            f["id"] = f"F{i + 1:02d}"
        fseen.add(f["id"])

    doc_criteria = [c for c in crit if c["source"] == "document"]
    if cfg["rubric"]["type"] == "official" and not doc_criteria:
        cfg["rubric"]["type"] = "formative"
        notes.append("No marking criteria were found in the document, so a formative practice checklist was generated.")
    if cfg["rubric"]["type"] == "formative":
        for c in crit:
            if c.get("marks") is None:
                c["marks"] = 1
    marks = [c["marks"] for c in crit if c.get("marks") is not None]
    computed_total = sum(marks) if marks else None
    if cfg["rubric"].get("total_marks") is None:
        cfg["rubric"]["total_marks"] = computed_total
    elif computed_total is not None and abs(cfg["rubric"]["total_marks"] - computed_total) > 0.01:
        notes.append(
            f"Stated total marks ({cfg['rubric']['total_marks']}) differ from the sum of criterion marks ({computed_total}). "
            "Scores are calculated from criterion marks."
        )
    cfg["source_references"] = [r for r in cfg.get("source_references", []) if _norm(r["excerpt"])[:120] in ndoc]
    cfg["extraction_notes"] = notes
    cfg["external_verification"] = "not_performed"
    return cfg


async def build_station(doc_text: str, discipline: str) -> dict:
    truncated = len(doc_text) > config.MAX_DOC_CHARS
    body = doc_text[: config.MAX_DOC_CHARS]
    user = f"Discipline: {discipline}\n<document>\n{body}\n</document>"
    result: StationConfig = await parse(config.TEXT_MODEL, prompts.extraction_system(discipline, config.PATIENT_PROFILE), user, StationConfig, effort="medium")
    cfg = post_validate(result.model_dump(), doc_text)
    if truncated:
        cfg["extraction_notes"].append(f"Document was long; only the first {config.MAX_DOC_CHARS:,} characters were analysed.")
    return cfg
