import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Ensure test DB is isolated
test_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
test_db_path = test_db_file.name
test_db_file.close()

os.environ["DATABASE_PATH"] = test_db_path

from backend.main import app
from backend.database import init_db

# Initialize database schema in test db
init_db(test_db_path)
client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_db():
    """Ensure test db is cleanly initialized for tests."""
    init_db(test_db_path)
    yield


def test_session_creation():
    """Test creating a valid agreement session with contractor terms."""
    payload = {
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "scopeOfWork": "Plastering",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    }
    response = client.post("/api/sessions", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert "session_id" in data
    assert len(data["session_id"]) >= 8
    assert data["daily_wage"] == 700
    assert data["working_hours"] == 8
    assert data["overtime"] == 100
    assert data["overtime_unit"] == "hourly"
    assert data["status"] == "awaiting_worker_response"
    assert data["agreement_version"] == 1
    assert data["is_overtime_unresolved"] is False
    assert "shareable_url" in data
    assert data["session_id"] in data["shareable_url"]


def test_unique_session_ids():
    """Test that multiple sessions receive distinct, cryptographically random IDs."""
    payload = {"dailyWage": 600, "workingHours": 9, "overtimeUnit": "hourly"}
    res1 = client.post("/api/sessions", json=payload)
    res2 = client.post("/api/sessions", json=payload)
    assert res1.status_code == 201
    assert res2.status_code == 201
    id1 = res1.json()["session_id"]
    id2 = res2.json()["session_id"]
    assert id1 != id2


def test_fetching_existing_session():
    """Test retrieving an existing session by its session_id."""
    create_res = client.post("/api/sessions", json={
        "dailyWage": 800,
        "workingHours": 8,
        "overtime": 150,
        "overtimeUnit": "fixed",
        "paymentSchedule": "Weekly on Friday",
    })
    session_id = create_res.json()["session_id"]

    get_res = client.get(f"/api/sessions/{session_id}")
    assert get_res.status_code == 200
    data = get_res.json()
    assert data["session_id"] == session_id
    assert data["daily_wage"] == 800
    assert data["overtime"] == 150
    assert data["overtime_unit"] == "fixed"
    assert data["is_overtime_unresolved"] is False


def test_list_sessions():
    """Test retrieving list of all saved agreement sessions (newest first)."""
    # Create two test sessions
    res1 = client.post("/api/sessions", json={
        "dailyWage": 950,
        "workingHours": 9,
        "overtime": 120,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
    })
    assert res1.status_code == 201
    id1 = res1.json()["session_id"]

    res2 = client.post("/api/sessions", json={
        "dailyWage": 1100,
        "workingHours": 8,
        "overtime": 0,
        "overtimeUnit": "undecided",
        "paymentSchedule": "Daily",
    })
    assert res2.status_code == 201
    id2 = res2.json()["session_id"]

    list_res = client.get("/api/sessions")
    assert list_res.status_code == 200
    sessions = list_res.json()
    assert isinstance(sessions, list)
    assert len(sessions) >= 2

    # Verify both IDs are present in list
    session_ids = [s["session_id"] for s in sessions]
    assert id1 in session_ids
    assert id2 in session_ids

    # Verify fields in list item
    item = next(s for s in sessions if s["session_id"] == id2)
    assert item["daily_wage"] == 1100
    assert item["working_hours"] == 8
    assert item["overtime_unit"] == "undecided"
    assert item["is_overtime_unresolved"] is True
    assert "shareable_url" in item
    assert "status" in item
    assert "created_at" in item

    # Verify id2 (created later) appears before id1
    assert session_ids.index(id2) < session_ids.index(id1)


def test_agreement_history_lifecycle():
    """
    Comprehensive verification of Agreement History feature:
    1. Contractor creates agreement.
    2. Agreement is listed in dashboard via GET /api/sessions with correct fields.
    3. Reopening agreement loads actual saved data (not defaults).
    4. Contractor updates terms (version increments, NO duplicate session created).
    5. Worker accesses same session link and sees updated terms.
    6. Worker responds, and dashboard reflects updated mutual confirmation status.
    """
    # 1. Create initial agreement
    create_payload = {
        "dailyWage": 850,
        "workingHours": 8,
        "overtime": 120,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Weekly on Saturdays",
        "scopeOfWork": "Tiling and Flooring",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    }
    create_res = client.post("/api/sessions", json=create_payload)
    assert create_res.status_code == 201
    created_data = create_res.json()
    session_id = created_data["session_id"]
    assert created_data["daily_wage"] == 850
    assert created_data["agreement_version"] == 1

    # 2. Check dashboard list
    list_res = client.get("/api/sessions")
    assert list_res.status_code == 200
    all_sessions = list_res.json()
    matched = [s for s in all_sessions if s["session_id"] == session_id]
    assert len(matched) == 1, "There must be exactly one entry for this session_id"
    dashboard_item = matched[0]
    assert dashboard_item["daily_wage"] == 850
    assert dashboard_item["working_hours"] == 8
    assert dashboard_item["overtime"] == 120
    assert dashboard_item["overtime_unit"] == "hourly"
    assert dashboard_item["payment_schedule"] == "Weekly on Saturdays"
    assert dashboard_item["scope_of_work"] == "Tiling and Flooring"
    assert dashboard_item["status"] == "awaiting_worker_response"

    # 3. Reopen & Update terms (Wage: 950, Hours: 9)
    update_payload = {
        "dailyWage": 950,
        "workingHours": 9,
        "overtime": 150,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Weekly on Saturdays",
        "scopeOfWork": "Tiling and Flooring",
    }
    update_res = client.put(f"/api/sessions/{session_id}", json=update_payload)
    assert update_res.status_code == 200
    updated_data = update_res.json()
    assert updated_data["session_id"] == session_id
    assert updated_data["agreement_version"] == 2
    assert updated_data["daily_wage"] == 950
    assert updated_data["working_hours"] == 9

    # 4. Verify no duplicate sessions were created
    list_res2 = client.get("/api/sessions")
    all_sessions2 = list_res2.json()
    matched2 = [s for s in all_sessions2 if s["session_id"] == session_id]
    assert len(matched2) == 1, "Update must not create duplicate sessions"
    assert matched2[0]["daily_wage"] == 950
    assert matched2[0]["agreement_version"] == 2

    # 5. Worker accesses same agreement via session_id
    worker_res = client.get(f"/api/sessions/{session_id}")
    assert worker_res.status_code == 200
    worker_data = worker_res.json()
    assert worker_data["daily_wage"] == 950
    assert worker_data["working_hours"] == 9
    assert worker_data["agreement_version"] == 2

    # 6. Worker confirms agreement ('understood')
    resp_res = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "understood",
        "message": "Terms accepted",
    })
    assert resp_res.status_code == 201

    # 7. Check dashboard shows updated status and mutual confirmation
    final_list_res = client.get("/api/sessions")
    final_matched = [s for s in final_list_res.json() if s["session_id"] == session_id]
    assert len(final_matched) == 1
    assert final_matched[0]["status"] == "understood"
    assert final_matched[0]["is_mutually_confirmed"] is True


def test_unknown_session_id_returns_404():
    """Test that querying a non-existent session returns an HTTP 404."""
    response = client.get("/api/sessions/non_existent_session_99999")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_unresolved_overtime_preservation():
    """Test that unconfirmed and undecided overtime units are explicitly flagged as unresolved."""
    # Case 1: unconfirmed
    res1 = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "unconfirmed",
    })
    assert res1.status_code == 201
    data1 = res1.json()
    assert data1["overtime_unit"] == "unconfirmed"
    assert data1["is_overtime_unresolved"] is True
    assert data1["is_mutually_confirmed"] is False

    # Case 2: undecided
    res2 = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 0,
        "overtimeUnit": "undecided",
    })
    assert res2.status_code == 201
    data2 = res2.json()
    assert data2["overtime_unit"] == "undecided"
    assert data2["is_overtime_unresolved"] is True
    assert data2["is_mutually_confirmed"] is False


def test_worker_understood_response():
    """Test worker submitting an 'understood' response."""
    create_res = client.post("/api/sessions", json={
        "dailyWage": 750,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
    })
    session_id = create_res.json()["session_id"]

    resp = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "understood",
        "message": "I understand the daily wage and hours",
    })
    assert resp.status_code == 201
    resp_data = resp.json()
    assert resp_data["response_type"] == "understood"
    assert resp_data["is_stale"] is False

    # Verify session status updated
    session_res = client.get(f"/api/sessions/{session_id}")
    assert session_res.json()["status"] == "understood"
    assert session_res.json()["is_mutually_confirmed"] is True


def test_worker_understood_with_unresolved_overtime_not_mutually_confirmed():
    """Even if worker says understood, an unresolved overtime term must not be marked mutually confirmed."""
    create_res = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "unconfirmed",  # Unresolved unit
    })
    session_id = create_res.json()["session_id"]

    client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "understood",
    })

    session_res = client.get(f"/api/sessions/{session_id}")
    assert session_res.json()["status"] == "understood"
    assert session_res.json()["is_overtime_unresolved"] is True
    assert session_res.json()["is_mutually_confirmed"] is False


def test_worker_question():
    """Test worker submitting a question."""
    create_res = client.post("/api/sessions", json={"dailyWage": 700, "workingHours": 8})
    session_id = create_res.json()["session_id"]

    resp = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "question",
        "message": "Is lunch provided on site?",
    })
    assert resp.status_code == 201
    assert resp.json()["response_type"] == "question"
    assert resp.json()["message"] == "Is lunch provided on site?"

    # Check session status
    session_res = client.get(f"/api/sessions/{session_id}")
    assert session_res.json()["status"] == "question_received"

    # Check contractor retrieval
    responses_res = client.get(f"/api/sessions/{session_id}/responses")
    assert responses_res.status_code == 200
    assert responses_res.json()["latest_response"]["response_type"] == "question"
    assert responses_res.json()["latest_response"]["message"] == "Is lunch provided on site?"


def test_worker_change_request():
    """Test worker requesting changes to specific terms."""
    create_res = client.post("/api/sessions", json={"dailyWage": 700, "workingHours": 8})
    session_id = create_res.json()["session_id"]

    resp = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "request_changes",
        "selectedTerms": ["wage", "overtime"],
        "message": "Expecting ₹800/day for skilled masonry.",
    })
    assert resp.status_code == 201
    data = resp.json()
    assert data["response_type"] == "request_changes"
    assert "wage" in data["selected_terms"]
    assert "overtime" in data["selected_terms"]

    session_res = client.get(f"/api/sessions/{session_id}")
    assert session_res.json()["status"] == "changes_requested"


def test_contractor_update_invalidates_previous_worker_responses():
    """If contractor updates agreement terms after worker responds, invalidate previous responses."""
    create_res = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
    })
    session_id = create_res.json()["session_id"]
    assert create_res.json()["agreement_version"] == 1

    # Worker responds understood to version 1
    client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "understood",
        "agreementVersion": 1,
    })

    # Contractor updates wage to ₹750 (changing terms)
    update_res = client.put(f"/api/sessions/{session_id}", json={
        "dailyWage": 750,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
    })
    assert update_res.status_code == 200
    updated_data = update_res.json()
    assert updated_data["daily_wage"] == 750
    assert updated_data["agreement_version"] == 2
    assert updated_data["status"] == "awaiting_worker_response"

    # Previous responses should now be marked stale
    responses_res = client.get(f"/api/sessions/{session_id}/responses")
    assert responses_res.status_code == 200
    res_list = responses_res.json()["responses"]
    assert len(res_list) == 1
    assert res_list[0]["agreement_version"] == 1
    assert res_list[0]["is_stale"] is True


def test_invalid_request_data():
    """Test validation errors for invalid payload data."""
    # Negative wage
    res1 = client.post("/api/sessions", json={"dailyWage": -500})
    assert res1.status_code == 422

    # Invalid overtime unit
    res2 = client.post("/api/sessions", json={"overtimeUnit": "invalid_unit"})
    assert res2.status_code == 422

    # Invalid worker response type
    create_res = client.post("/api/sessions", json={"dailyWage": 700})
    session_id = create_res.json()["session_id"]
    res3 = client.post(f"/api/sessions/{session_id}/responses", json={"responseType": "not_a_valid_type"})
    assert res3.status_code == 422
    err_body = res3.json()
    assert "detail" in err_body
    assert isinstance(err_body["detail"], list)


def test_worker_response_alias_normalization():
    """Test that frontend alias values ('understand', 'disagree', 'changes') normalize cleanly to canonical contracts."""
    create_res = client.post("/api/sessions", json={
        "dailyWage": 800,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
    })
    session_id = create_res.json()["session_id"]

    # 1. Alias 'understand' should normalize to canonical 'understood' and confirm agreement
    resp1 = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "understand",
        "message": "Understood terms",
    })
    assert resp1.status_code == 201
    data1 = resp1.json()
    assert data1["response_type"] == "understood"

    session_res = client.get(f"/api/sessions/{session_id}")
    assert session_res.json()["status"] == "understood"
    assert session_res.json()["is_mutually_confirmed"] is True

    # 2. Alias 'disagree' should normalize to canonical 'request_changes'
    resp2 = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "disagree",
        "selectedTerms": ["wage"],
        "message": "Needs higher wage",
    })
    assert resp2.status_code == 201
    assert resp2.json()["response_type"] == "request_changes"

    session_res2 = client.get(f"/api/sessions/{session_id}")
    assert session_res2.json()["status"] == "changes_requested"


def test_question_clarification_workflow():
    """Test full clarification workflow: question submission -> contractor reply -> term update -> mutual confirmation."""
    # 1. Contractor creates agreement
    create_res = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "scopeOfWork": "Masonry",
    })
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]
    assert create_res.json()["status"] == "awaiting_worker_response"
    assert create_res.json()["agreement_version"] == 1

    # 2. Worker asks a question
    q_res = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "question",
        "message": "Is water and lunch provided on site?",
    })
    assert q_res.status_code == 201
    q_data = q_res.json()
    assert q_data["response_type"] == "question"
    assert q_data["message"] == "Is water and lunch provided on site?"
    question_id = q_data["id"]

    # Session status must be question_received
    s1 = client.get(f"/api/sessions/{session_id}").json()
    assert s1["status"] == "question_received"
    assert len(s1["responses"]) == 1
    assert s1["latest_response"]["id"] == question_id

    # 3. Contractor responds to the question
    reply_res = client.post(f"/api/sessions/{session_id}/replies", json={
        "message": "Yes, clean drinking water and afternoon lunch are provided free.",
        "responseId": question_id,
    })
    assert reply_res.status_code == 200
    reply_data = reply_res.json()
    assert reply_data["id"] == question_id
    assert "clean drinking water" in reply_data["contractor_reply"]
    assert reply_data["contractor_reply_at"] is not None

    # Check updated session status and responses list
    s2 = client.get(f"/api/sessions/{session_id}").json()
    assert s2["status"] == "contractor_replied"
    assert s2["latest_response"]["contractor_reply"] is not None
    assert "clean drinking water" in s2["latest_response"]["contractor_reply"]
    assert s2["agreement_version"] == 1

    # 4. Contractor proposes a term change (e.g. daily wage updated from 700 to 750)
    update_res = client.put(f"/api/sessions/{session_id}", json={
        "dailyWage": 750,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "scopeOfWork": "Masonry",
    })
    assert update_res.status_code == 200
    s3 = update_res.json()
    assert s3["agreement_version"] == 2
    assert s3["daily_wage"] == 750
    assert s3["status"] == "awaiting_worker_response"
    assert s3["is_mutually_confirmed"] is False

    # Responses from version 1 are preserved as conversation history but marked stale
    assert len(s3["responses"]) == 1
    assert s3["responses"][0]["is_stale"] is True

    # 5. Worker confirms revised terms (version 2)
    confirm_res = client.post(f"/api/sessions/{session_id}/responses", json={
        "responseType": "understood",
        "agreementVersion": 2,
        "message": "Agreed to revised wage of ₹750/day.",
    })
    assert confirm_res.status_code == 201

    # 6. Final session state shows mutual confirmation
    s4 = client.get(f"/api/sessions/{session_id}").json()
    assert s4["status"] == "understood"
    assert s4["is_mutually_confirmed"] is True
    assert s4["agreement_version"] == 2
    assert len(s4["responses"]) == 2


def test_contractor_reply_translated_to_hindi_when_worker_selects_hindi():
    """Verify contractor's Telugu reply translates to Hindi when worker language is Hindi."""
    session_res = client.post("/api/sessions", json={
        "dailyWage": 800,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    })
    assert session_res.status_code == 201
    sid = session_res.json()["session_id"]

    # Worker submits question in Hindi
    q_res = client.post(f"/api/sessions/{sid}/responses", json={
        "responseType": "question",
        "message": "क्या 8 घंटे के बाद ओवरटाइम मिलेगा?",
        "workerLanguage": "hi",
    })
    assert q_res.status_code == 201
    qid = q_res.json()["id"]

    # Contractor replies in Telugu
    reply_res = client.post(f"/api/sessions/{sid}/replies", json={
        "message": "అవును, 8 గంటల తర్వాత ప్రతి గంటకు 100 రూపాయలు ఇస్తాను",
        "responseId": qid,
        "targetLanguage": "hi",
        "contractorLanguage": "te",
    })
    assert reply_res.status_code == 200
    r_data = reply_res.json()

    # Original text is preserved in contractor_reply
    assert "అవును" in r_data["contractor_reply"]
    # Translated text is in Hindi (contains Devanagari characters \u0900-\u097F)
    assert r_data["contractor_reply_translated"] is not None
    has_devanagari = any("\u0900" <= ch <= "\u097f" for ch in r_data["contractor_reply_translated"])
    assert has_devanagari, f"Expected Hindi translation, got: {r_data['contractor_reply_translated']}"
    # Audio is synthesized
    assert r_data["contractor_reply_audio_base64"] is not None


def test_contractor_reply_in_telugu_when_worker_selects_telugu():
    """Verify contractor's Telugu reply stays in Telugu when worker language is Telugu."""
    session_res = client.post("/api/sessions", json={
        "dailyWage": 800,
        "workingHours": 8,
        "contractorLanguage": "te",
        "workerLanguage": "te",
    })
    assert session_res.status_code == 201
    sid = session_res.json()["session_id"]

    q_res = client.post(f"/api/sessions/{sid}/responses", json={
        "responseType": "question",
        "message": "ఓవర్‌టైమ్ గురించి వివరాలు ఏమిటి?",
        "workerLanguage": "te",
    })
    assert q_res.status_code == 201
    qid = q_res.json()["id"]

    reply_res = client.post(f"/api/sessions/{sid}/replies", json={
        "message": "గంటకు 100 రూపాయలు అదనంగా చెల్లిస్తాము",
        "responseId": qid,
        "targetLanguage": "te",
        "contractorLanguage": "te",
    })
    assert reply_res.status_code == 200
    r_data = reply_res.json()
    assert "చెల్లిస్తాము" in r_data["contractor_reply"]
    assert "చెల్లిస్తాము" in r_data["contractor_reply_translated"]


def test_contractor_reply_translated_to_english_when_worker_selects_english():
    """Verify contractor's Telugu reply translates to English when worker language is English."""
    session_res = client.post("/api/sessions", json={
        "dailyWage": 800,
        "workingHours": 8,
        "contractorLanguage": "te",
        "workerLanguage": "en",
    })
    assert session_res.status_code == 201
    sid = session_res.json()["session_id"]

    q_res = client.post(f"/api/sessions/{sid}/responses", json={
        "responseType": "question",
        "message": "Is afternoon lunch provided?",
        "workerLanguage": "en",
    })
    assert q_res.status_code == 201
    qid = q_res.json()["id"]

    reply_res = client.post(f"/api/sessions/{sid}/replies", json={
        "message": "అవును, మధ్యాహ్నం భోజనం ఉచితంగా ఇస్తాము",
        "responseId": qid,
        "targetLanguage": "en",
        "contractorLanguage": "te",
    })
    assert reply_res.status_code == 200
    r_data = reply_res.json()
    assert "అవును" in r_data["contractor_reply"]
    # Translated text is in English (contains latin letters)
    assert any("a" <= ch.lower() <= "z" for ch in r_data["contractor_reply_translated"])

