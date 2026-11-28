import json
import sqlite3
import time
import uuid
from contextlib import contextmanager
from typing import Any, Optional

from .config import DATA_DIR, DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS stations (
    id TEXT PRIMARY KEY,
    config TEXT NOT NULL,
    origin TEXT NOT NULL,           -- builtin | upload
    filename TEXT,
    doc_text TEXT,
    confirmed INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS results (
    id TEXT PRIMARY KEY,
    station_id TEXT NOT NULL,
    station_title TEXT NOT NULL,
    mode TEXT NOT NULL,
    result TEXT NOT NULL,
    created_at REAL NOT NULL
);
"""


@contextmanager
def conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()


def init_db() -> None:
    with conn() as c:
        c.executescript(SCHEMA)
        for sid, fname, order in (("respiratory-demo", "respiratory_station.json", 1), ("nursing-vitals-demo", "nursing_station.json", 0)):
            builtin = json.loads((DATA_DIR / fname).read_text(encoding="utf-8"))
            c.execute(
                "INSERT OR REPLACE INTO stations (id, config, origin, filename, doc_text, confirmed, created_at) VALUES (?,?,?,?,?,?,?)",
                (sid, json.dumps(builtin), "builtin", None, None, 1, order),
            )


def _station_row(r: sqlite3.Row, full: bool = True) -> dict:
    d = {
        "id": r["id"],
        "origin": r["origin"],
        "filename": r["filename"],
        "confirmed": bool(r["confirmed"]),
        "created_at": r["created_at"],
        "config": json.loads(r["config"]),
    }
    if full:
        d["doc_chars"] = len(r["doc_text"] or "")
    return d


def list_stations() -> list[dict]:
    with conn() as c:
        rows = c.execute("SELECT * FROM stations ORDER BY origin='builtin' DESC, created_at DESC").fetchall()
    return [_station_row(r) for r in rows]


def get_station(sid: str) -> Optional[dict]:
    with conn() as c:
        r = c.execute("SELECT * FROM stations WHERE id=?", (sid,)).fetchone()
    return _station_row(r) if r else None


def get_doc_text(sid: str) -> str:
    with conn() as c:
        r = c.execute("SELECT doc_text FROM stations WHERE id=?", (sid,)).fetchone()
    return (r["doc_text"] or "") if r else ""


def create_station(config: dict, filename: str, doc_text: str) -> str:
    sid = uuid.uuid4().hex[:12]
    with conn() as c:
        c.execute(
            "INSERT INTO stations (id, config, origin, filename, doc_text, confirmed, created_at) VALUES (?,?,?,?,?,?,?)",
            (sid, json.dumps(config), "upload", filename, doc_text, 0, time.time()),
        )
    return sid


def update_station(sid: str, config: dict, confirmed: Optional[bool] = None) -> None:
    with conn() as c:
        if confirmed is None:
            c.execute("UPDATE stations SET config=? WHERE id=?", (json.dumps(config), sid))
        else:
            c.execute("UPDATE stations SET config=?, confirmed=? WHERE id=?", (json.dumps(config), int(confirmed), sid))


def delete_station(sid: str) -> None:
    with conn() as c:
        c.execute("DELETE FROM stations WHERE id=? AND origin!='builtin'", (sid,))
        c.execute("DELETE FROM results WHERE station_id=?", (sid,))


def save_result(station_id: str, title: str, mode: str, result: dict) -> str:
    rid = uuid.uuid4().hex[:12]
    with conn() as c:
        c.execute(
            "INSERT INTO results (id, station_id, station_title, mode, result, created_at) VALUES (?,?,?,?,?,?)",
            (rid, station_id, title, mode, json.dumps(result), time.time()),
        )
    return rid


def list_results() -> list[dict[str, Any]]:
    with conn() as c:
        rows = c.execute("SELECT * FROM results ORDER BY created_at DESC LIMIT 50").fetchall()
    out = []
    for r in rows:
        res = json.loads(r["result"])
        out.append({
            "id": r["id"], "station_id": r["station_id"], "station_title": r["station_title"],
            "mode": r["mode"], "created_at": r["created_at"],
            "score": res.get("score", {}), "is_sample": res.get("is_sample", False),
        })
    return out


def get_result(rid: str) -> Optional[dict]:
    with conn() as c:
        r = c.execute("SELECT * FROM results WHERE id=?", (rid,)).fetchone()
    if not r:
        return None
    return {"id": r["id"], "station_id": r["station_id"], "station_title": r["station_title"],
            "mode": r["mode"], "created_at": r["created_at"], **json.loads(r["result"])}


def delete_result(rid: str) -> None:
    with conn() as c:
        c.execute("DELETE FROM results WHERE id=?", (rid,))
