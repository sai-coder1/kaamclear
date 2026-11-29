import os
import io
import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_worker_voice_question_hindi_to_telugu():
    # 1. Create a session with contractor=Telugu, worker=Hindi
    session_res = client.post("/api/sessions", json={
        "dailyWage": 600,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    })
    assert session_res.status_code == 201
    session_id = session_res.json()["session_id"]

    # 2. Upload real hindi_test.wav fixture to /api/sessions/{session_id}/questions/voice
    wav_path = os.path.join(os.path.dirname(__file__), "hindi_test.wav")
    assert os.path.exists(wav_path), "hindi_test.wav fixture missing"

    with open(wav_path, "rb") as f:
        response = client.post(
            f"/api/sessions/{session_id}/questions/voice",
            files={"file": ("hindi_question.wav", f, "audio/wav")},
            data={"source_language_code": "hi", "target_language_code": "te"}
        )

    assert response.status_code == 201, response.text
    data = response.json()
    assert data["session_id"] == session_id
    assert data["response_type"] == "question"
    assert data["message"] is not None and len(data["message"].strip()) > 0
    assert data["translated_message"] is not None and len(data["translated_message"].strip()) > 0
    assert data["audio_base64"] is not None

    print("\n[SIMULATED AUDIO TEST 1: Hindi Worker -> Telugu Contractor]")
    print("Worker STT Transcript (Hindi):", data["message"])
    print("Contractor Translated Text (Telugu):", data["translated_message"])
    print("Stored Audio Base64 length:", len(data["audio_base64"]))


def test_worker_voice_question_telugu_to_hindi():
    # 1. Create a session with contractor=Hindi, worker=Telugu
    session_res = client.post("/api/sessions", json={
        "dailyWage": 600,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "hi",
        "workerLanguage": "te",
    })
    assert session_res.status_code == 201
    session_id = session_res.json()["session_id"]

    # 2. Upload real telugu_test.wav fixture
    wav_path = os.path.join(os.path.dirname(__file__), "telugu_test.wav")
    assert os.path.exists(wav_path), "telugu_test.wav fixture missing"

    with open(wav_path, "rb") as f:
        response = client.post(
            f"/api/sessions/{session_id}/questions/voice",
            files={"file": ("telugu_question.wav", f, "audio/wav")},
            data={"source_language_code": "te", "target_language_code": "hi"}
        )

    assert response.status_code == 201, response.text
    data = response.json()
    assert data["session_id"] == session_id
    assert data["response_type"] == "question"
    assert data["message"] is not None and len(data["message"].strip()) > 0
    assert data["translated_message"] is not None and len(data["translated_message"].strip()) > 0
    assert data["audio_base64"] is not None

    print("\n[SIMULATED AUDIO TEST 2: Telugu Worker -> Hindi Contractor]")
    print("Worker STT Transcript (Telugu):", data["message"])
    print("Contractor Translated Text (Hindi):", data["translated_message"])
    print("Stored Audio Base64 length:", len(data["audio_base64"]))


def test_voice_question_error_handling():
    session_res = client.post("/api/sessions", json={
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
    })
    session_id = session_res.json()["session_id"]

    # 1. Test empty audio (0 bytes)
    res_empty = client.post(
        f"/api/sessions/{session_id}/questions/voice",
        files={"file": ("empty.wav", io.BytesIO(b""), "audio/wav")}
    )
    assert res_empty.status_code == 400
    assert "empty" in res_empty.json()["detail"].lower()

    # 2. Test invalid extension
    res_invalid_ext = client.post(
        f"/api/sessions/{session_id}/questions/voice",
        files={"file": ("notes.txt", io.BytesIO(b"some text"), "text/plain")}
    )
    assert res_invalid_ext.status_code == 400
    assert "invalid file type" in res_invalid_ext.json()["detail"].lower()

    # 3. Test non-existent session
    res_404 = client.post(
        "/api/sessions/non_existent_session_123/questions/voice",
        files={"file": ("valid.wav", io.BytesIO(b"RIFF....WAVE"), "audio/wav")}
    )
    assert res_404.status_code == 404

    print("\n[ERROR HANDLING TEST]: Empty audio, invalid extension, and 404 session properly rejected.")


if __name__ == "__main__":
    test_worker_voice_question_hindi_to_telugu()
    test_worker_voice_question_telugu_to_hindi()
    test_voice_question_error_handling()
    print("\nALL VOICE QUESTION TESTS COMPLETED SUCCESSFULLY!")
