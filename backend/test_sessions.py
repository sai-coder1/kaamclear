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
