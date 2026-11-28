"""Deterministic score calculation. The language model never produces the overall score."""

STATUS_FRACTION = {"met": 1.0, "partial": 0.5, "incorrect": 0.0, "not_demonstrated": 0.0, "unable_to_assess": 0.0}


def compute_score(rubric: dict, judgements: dict[str, dict]) -> dict:
    criteria = rubric["criteria"]
    has_marks = any(c.get("marks") is not None for c in criteria)
    earned = 0.0
    possible = 0.0
    assessable_possible = 0.0
    rows = []
    for c in criteria:
        j = judgements.get(c["id"], {"status": "not_demonstrated"})
        marks = float(c["marks"]) if c.get("marks") is not None else (None if has_marks else 1.0)
        frac = STATUS_FRACTION[j["status"]]
        got = None
        if marks is not None:
            possible += marks
            if j["status"] != "unable_to_assess":
                assessable_possible += marks
            got = round(marks * frac, 2)
            earned += got
        rows.append({**c, "status": j["status"], "awarded": got, "max": marks})

    critical_missed = [c["id"] for c in rows if c["critical"] and c["status"] not in ("met",)]
    pct = round(100 * earned / assessable_possible, 1) if assessable_possible else None
    official = rubric.get("type") == "official"
    return {
        "rows": rows,
        "earned": round(earned, 2),
        "possible": round(possible, 2),
        "assessable_possible": round(assessable_possible, 2),
        "percent": pct,
        "pass_mark": rubric.get("pass_mark"),
        "basis": "official_rubric" if official else "formative_checklist",
        "label": (
            "Practice score against the uploaded marking rubric (not an official examination result)"
            if official
            else "Formative practice checklist score (not an official examination mark)"
        ),
        "critical_missed": critical_missed,
        "counts": {s: sum(1 for r in rows if r["status"] == s) for s in STATUS_FRACTION},
    }
