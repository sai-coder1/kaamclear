import sqlite3
import os
import json
import secrets
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List

DEFAULT_DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sessions.db")


def get_db_path(db_path: Optional[str] = None) -> str:
    return db_path or os.getenv("DATABASE_PATH") or DEFAULT_DB_PATH


def get_db_connection(db_path: Optional[str] = None) -> sqlite3.Connection:
    path = get_db_path(db_path)
    db_dir = os.path.dirname(path)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Optional[str] = None):
    """
    Initializes the SQLite schema for persistent shared sessions and responses.
    """
    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()

        # 1. Sessions table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                daily_wage REAL,
                working_hours REAL,
                overtime REAL,
                overtime_unit TEXT NOT NULL DEFAULT 'unconfirmed',
                payment_schedule TEXT,
                scope_of_work TEXT,
                contractor_language TEXT NOT NULL DEFAULT 'te',
                worker_language TEXT NOT NULL DEFAULT 'hi',
                transcript TEXT,
                translated_text TEXT,
                translated_audio_base64 TEXT,
                status TEXT NOT NULL DEFAULT 'awaiting_worker_response',
                agreement_version INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)

        # 2. Worker responses table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS session_responses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                agreement_version INTEGER NOT NULL,
                response_type TEXT NOT NULL,
                message TEXT,
                selected_terms TEXT,
                audio_base64 TEXT,
                is_stale INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (session_id) REFERENCES sessions(session_id) ON DELETE CASCADE
            )
        """)

        # Indexes for fast lookup
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_id ON sessions(session_id)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_responses_session ON session_responses(session_id, agreement_version)")

        # Backwards-compatible migrations for new response and reply columns
        new_cols = [
            ("translated_message", "TEXT"),
            ("contractor_reply", "TEXT"),
            ("contractor_reply_translated", "TEXT"),
            ("contractor_reply_audio_base64", "TEXT"),
            ("contractor_reply_at", "TEXT"),
        ]
        for col_name, col_type in new_cols:
            try:
                cursor.execute(f"ALTER TABLE session_responses ADD COLUMN {col_name} {col_type}")
            except sqlite3.OperationalError:
                pass  # Column already exists

        conn.commit()


def generate_unique_session_id(db_path: Optional[str] = None) -> str:
    """
    Generates a cryptographically random, URL-safe session ID that does not collide.
    """
    for _ in range(10):
        # 16 bytes of entropy produces ~22 characters URL-safe token
        candidate = secrets.token_urlsafe(12)
        with get_db_connection(db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1 FROM sessions WHERE session_id = ?", (candidate,))
            if cursor.fetchone() is None:
                return candidate
    raise RuntimeError("Failed to generate a unique session ID after multiple attempts.")


def create_session(data: Dict[str, Any], db_path: Optional[str] = None) -> Dict[str, Any]:
    """
    Inserts a new contractor agreement session into SQLite.
    """
    session_id = data.get("session_id") or generate_unique_session_id(db_path)
    now = datetime.now(timezone.utc).isoformat()

    daily_wage = data.get("daily_wage")
    working_hours = data.get("working_hours")
    overtime = data.get("overtime")
    overtime_unit = data.get("overtime_unit", "unconfirmed")
    payment_schedule = data.get("payment_schedule")
    scope_of_work = data.get("scope_of_work")
    contractor_language = data.get("contractor_language", "te")
    worker_language = data.get("worker_language", "hi")
    transcript = data.get("transcript")
    translated_text = data.get("translated_text")
    translated_audio_base64 = data.get("translated_audio_base64")
    status = "awaiting_worker_response"
    agreement_version = 1

    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO sessions (
                session_id, daily_wage, working_hours, overtime, overtime_unit,
                payment_schedule, scope_of_work, contractor_language, worker_language,
                transcript, translated_text, translated_audio_base64,
                status, agreement_version, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            session_id, daily_wage, working_hours, overtime, overtime_unit,
            payment_schedule, scope_of_work, contractor_language, worker_language,
            transcript, translated_text, translated_audio_base64,
            status, agreement_version, now, now
        ))
        conn.commit()

    return get_session(session_id, db_path=db_path)


def get_session(session_id: str, db_path: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """
    Retrieves a session by session_id. Returns None if not found.
    """
    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sessions WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        if not row:
            return None

        session_dict = dict(row)
        # Determine unresolved overtime rule
        overtime_unit = session_dict.get("overtime_unit", "unconfirmed")
        session_dict["is_overtime_unresolved"] = overtime_unit in ("unconfirmed", "undecided")
        return session_dict


def list_sessions(limit: int = 100, db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Retrieves all agreement sessions from SQLite, newest first.
    """
    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM sessions
            ORDER BY created_at DESC, rowid DESC
            LIMIT ?
        """, (limit,))
        rows = cursor.fetchall()
        result = []
        for row in rows:
            session_dict = dict(row)
            overtime_unit = session_dict.get("overtime_unit", "unconfirmed")
            session_dict["is_overtime_unresolved"] = overtime_unit in ("unconfirmed", "undecided")
            result.append(session_dict)
        return result


def update_session(session_id: str, data: Dict[str, Any], db_path: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """
    Updates an existing session. If agreement terms are modified, increments agreement_version
    and marks previous responses as stale.
    """
    existing = get_session(session_id, db_path=db_path)
    if not existing:
        return None

    now = datetime.now(timezone.utc).isoformat()
    current_version = existing["agreement_version"]

    # Check if core terms changed
    terms_changed = False
    core_keys = ["daily_wage", "working_hours", "overtime", "overtime_unit", "payment_schedule", "scope_of_work"]
    for k in core_keys:
        if k in data and data[k] != existing.get(k):
            terms_changed = True
            break

    new_version = current_version + 1 if terms_changed else current_version
    new_status = "awaiting_worker_response" if terms_changed else existing["status"]

    daily_wage = data.get("daily_wage", existing["daily_wage"])
    working_hours = data.get("working_hours", existing["working_hours"])
    overtime = data.get("overtime", existing["overtime"])
    overtime_unit = data.get("overtime_unit", existing["overtime_unit"])
    payment_schedule = data.get("payment_schedule", existing["payment_schedule"])
    scope_of_work = data.get("scope_of_work", existing["scope_of_work"])
    contractor_language = data.get("contractor_language", existing["contractor_language"])
    worker_language = data.get("worker_language", existing["worker_language"])
    transcript = data.get("transcript", existing["transcript"])
    translated_text = data.get("translated_text", existing["translated_text"])
    translated_audio_base64 = data.get("translated_audio_base64", existing["translated_audio_base64"])

    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE sessions SET
                daily_wage = ?, working_hours = ?, overtime = ?, overtime_unit = ?,
                payment_schedule = ?, scope_of_work = ?, contractor_language = ?, worker_language = ?,
                transcript = ?, translated_text = ?, translated_audio_base64 = ?,
                status = ?, agreement_version = ?, updated_at = ?
            WHERE session_id = ?
        """, (
            daily_wage, working_hours, overtime, overtime_unit,
            payment_schedule, scope_of_work, contractor_language, worker_language,
            transcript, translated_text, translated_audio_base64,
            new_status, new_version, now, session_id
        ))

        # Invalidate older responses if terms changed
        if terms_changed:
            cursor.execute("""
                UPDATE session_responses
                SET is_stale = 1
                WHERE session_id = ? AND agreement_version < ?
            """, (session_id, new_version))

        conn.commit()

    return get_session(session_id, db_path=db_path)


def add_worker_response(session_id: str, data: Dict[str, Any], db_path: Optional[str] = None) -> Dict[str, Any]:
    """
    Appends a worker response to a session and updates the session's overall status.
    """
    session = get_session(session_id, db_path=db_path)
    if not session:
        raise ValueError(f"Session '{session_id}' not found.")

    now = datetime.now(timezone.utc).isoformat()
    agreement_version = data.get("agreement_version") or session["agreement_version"]
    response_type = data["response_type"]  # 'understood', 'question', 'request_changes'
    message = data.get("message")
    translated_message = data.get("translated_message")
    selected_terms = data.get("selected_terms") or []
    audio_base64 = data.get("audio_base64")
    contractor_reply = data.get("contractor_reply")
    contractor_reply_translated = data.get("contractor_reply_translated")
    contractor_reply_audio_base64 = data.get("contractor_reply_audio_base64")
    contractor_reply_at = data.get("contractor_reply_at")

    # Serialize selected_terms to JSON string if list
    terms_str = json.dumps(selected_terms) if isinstance(selected_terms, list) else str(selected_terms or "[]")

    # Map response_type to session status
    status_map = {
        "understood": "understood",
        "question": "question_received",
        "request_changes": "changes_requested",
    }
    new_session_status = status_map.get(response_type, "awaiting_worker_response")

    # If the response is for an older version, mark it as stale
    is_stale = 1 if agreement_version < session["agreement_version"] else 0

    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO session_responses (
                session_id, agreement_version, response_type, message,
                translated_message, selected_terms, audio_base64,
                contractor_reply, contractor_reply_translated,
                contractor_reply_audio_base64, contractor_reply_at,
                is_stale, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            session_id, agreement_version, response_type, message,
            translated_message, terms_str, audio_base64,
            contractor_reply, contractor_reply_translated,
            contractor_reply_audio_base64, contractor_reply_at,
            is_stale, now
        ))
        response_id = cursor.lastrowid

        # Update session status only if the response is for the current version
        if not is_stale:
            cursor.execute("""
                UPDATE sessions
                SET status = ?, updated_at = ?
                WHERE session_id = ?
            """, (new_session_status, now, session_id))

        conn.commit()

    return {
        "id": response_id,
        "session_id": session_id,
        "agreement_version": agreement_version,
        "response_type": response_type,
        "message": message,
        "translated_message": translated_message,
        "selected_terms": selected_terms if isinstance(selected_terms, list) else [],
        "audio_base64": audio_base64,
        "contractor_reply": contractor_reply,
        "contractor_reply_translated": contractor_reply_translated,
        "contractor_reply_audio_base64": contractor_reply_audio_base64,
        "contractor_reply_at": contractor_reply_at,
        "is_stale": bool(is_stale),
        "created_at": now,
    }


def add_contractor_reply(
    session_id: str,
    reply_text: str,
    translated_text: Optional[str] = None,
    audio_base64: Optional[str] = None,
    response_id: Optional[int] = None,
    db_path: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Attaches a contractor's reply to the latest active response or the specific response_id.
    """
    now = datetime.now(timezone.utc).isoformat()
    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        if response_id:
            cursor.execute("""
                UPDATE session_responses
                SET contractor_reply = ?,
                    contractor_reply_translated = ?,
                    contractor_reply_audio_base64 = ?,
                    contractor_reply_at = ?
                WHERE id = ? AND session_id = ?
            """, (reply_text, translated_text, audio_base64, now, response_id, session_id))
            target_id = response_id
        else:
            # Find the latest response for this session
            cursor.execute("""
                SELECT id FROM session_responses
                WHERE session_id = ?
                ORDER BY id DESC LIMIT 1
            """, (session_id,))
            row = cursor.fetchone()
            if not row:
                return None
            target_id = row["id"]
            cursor.execute("""
                UPDATE session_responses
                SET contractor_reply = ?,
                    contractor_reply_translated = ?,
                    contractor_reply_audio_base64 = ?,
                    contractor_reply_at = ?
                WHERE id = ?
            """, (reply_text, translated_text, audio_base64, now, target_id))

        # Update session status and timestamp so polling clients observe the update
        cursor.execute("""
            UPDATE sessions
            SET status = 'contractor_replied', updated_at = ?
            WHERE session_id = ?
        """, (now, session_id))

        conn.commit()

        cursor.execute("SELECT * FROM session_responses WHERE id = ?", (target_id,))
        row = cursor.fetchone()
        if not row:
            return None
        res_dict = dict(row)
        try:
            res_dict["selected_terms"] = json.loads(res_dict.get("selected_terms") or "[]")
        except Exception:
            res_dict["selected_terms"] = []
        res_dict["is_stale"] = bool(res_dict.get("is_stale", 0))
        return res_dict


def get_session_responses(session_id: str, db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Returns all responses for a given session, newest first.
    """
    with get_db_connection(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM session_responses
            WHERE session_id = ?
            ORDER BY id DESC
        """, (session_id,))
        rows = cursor.fetchall()

        responses = []
        for r in rows:
            resp_dict = dict(r)
            try:
                resp_dict["selected_terms"] = json.loads(resp_dict.get("selected_terms") or "[]")
            except Exception:
                resp_dict["selected_terms"] = []
            resp_dict["is_stale"] = bool(resp_dict.get("is_stale", 0))
            responses.append(resp_dict)
        return responses


# Ensure schema is initialized on load
try:
    init_db()
except Exception:
    pass
