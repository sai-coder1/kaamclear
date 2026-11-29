import os
import json
import pytest
from fastapi.testclient import TestClient

from main import app
from database import init_db

client = TestClient(app)

HINDI_AUDIO_PATH = os.path.join(os.path.dirname(__file__), "hindi_test.wav")
TELUGU_AUDIO_PATH = os.path.join(os.path.dirname(__file__), "telugu_test.wav")


def test_worker_voice_question_fixture_live():
    """
    Test 2: Worker voice input simulation without a physical microphone using real WAV fixtures.
    Uploads backend/hindi_test.wav to POST /api/sessions/{session_id}/questions/voice.
    Tests STT transcription, translation to Telugu contractor, and response creation.
    """
    # 1. Create session (Telugu Contractor, Hindi Worker)
    create_res = client.post("/api/sessions", json={
        "dailyWage": 600,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    })
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    # 2. Upload real Hindi audio fixture
    with open(HINDI_AUDIO_PATH, "rb") as f:
        upload_res = client.post(
            f"/api/sessions/{session_id}/questions/voice",
            files={"file": ("hindi_test.wav", f, "audio/wav")},
            data={"source_language_code": "hi", "target_language_code": "te"},
        )

    assert upload_res.status_code == 201, upload_res.text
    voice_resp = upload_res.json()
    assert voice_resp["session_id"] == session_id
    assert voice_resp["response_type"] == "question"
    assert len(voice_resp["message"]) > 0
    assert voice_resp["translated_message"] is not None
    assert len(voice_resp["translated_message"]) > 0
    assert voice_resp["audio_base64"] is not None
    print("\n[VOICE FIXTURE TEST: Hindi -> Telugu]")
    print("STT Transcript:", voice_resp["message"])
    print("Translated (Telugu):", voice_resp["translated_message"])


def test_worker_voice_error_handling():
    """
    Test 2 (Errors): Invalid audio format and empty 0-byte audio upload.
    """
    create_res = client.post("/api/sessions", json={
        "dailyWage": 600,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    })
    session_id = create_res.json()["session_id"]

    # Empty 0-byte audio
    empty_res = client.post(
        f"/api/sessions/{session_id}/questions/voice",
        files={"file": ("empty.wav", b"", "audio/wav")},
    )
    assert empty_res.status_code == 400
    assert "empty" in empty_res.json()["detail"].lower()

    # Invalid extension
    invalid_res = client.post(
        f"/api/sessions/{session_id}/questions/voice",
        files={"file": ("malicious.exe", b"MZDummyExecutableData", "application/octet-stream")},
    )
    assert invalid_res.status_code == 400
    assert "invalid file type" in invalid_res.json()["detail"].lower()


def test_worker_text_question_and_contractor_polling():
    """
    Test 3: Worker text question submission and contractor polling retrieval.
    Worker submits Hindi question: 'क्या अतिरिक्त काम के पैसे अलग मिलेंगे?'
    Contractor retrieves via polling and sees translated message in Telugu.
    """
    create_res = client.post("/api/sessions", json={
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    })
    session_id = create_res.json()["session_id"]

    hindi_question = "क्या अतिरिक्त काम के पैसे अलग मिलेंगे?"
    post_res = client.post(
        f"/api/sessions/{session_id}/responses",
        json={
            "responseType": "question",
            "message": hindi_question,
            "agreementVersion": 1,
        }
    )
    assert post_res.status_code == 201, post_res.text
    created = post_res.json()
    assert created["message"] == hindi_question
    assert created["translated_message"] is not None
    print("\n[TEXT QUESTION TEST: Hindi Worker -> Telugu Contractor]")
    print("Worker Question (Hindi):", created["message"])
    print("Contractor Saw (Telugu):", created["translated_message"])

    # Contractor polling verification:
    poll_res = client.get(f"/api/sessions/{session_id}/responses")
    assert poll_res.status_code == 200
    poll_data = poll_res.json()
    assert poll_data["latest_response"] is not None
    assert poll_data["latest_response"]["message"] == hindi_question
    assert poll_data["session_status"] == "question_received"


def test_contractor_response_and_worker_voice_synthesis():
    """
    Test 4: Contractor submits response: 'हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।'
    Verify response saved, worker can retrieve it, translation performed, and Sarvam TTS audio generated.
    """
    # Create session (Hindi contractor, Telugu worker)
    create_res = client.post("/api/sessions", json={
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "hi",
        "workerLanguage": "te",
    })
    session_id = create_res.json()["session_id"]

    # 1. Worker asks a question in Telugu
    q_res = client.post(
        f"/api/sessions/{session_id}/responses",
        json={
            "responseType": "question",
            "message": "అదనపు పనికి వేరే డబ్బులు ఇస్తారా?",
            "agreementVersion": 1,
        }
    )
    assert q_res.status_code == 201

    # 2. Contractor replies in Hindi:
    contractor_reply_text = "हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।"
    reply_res = client.post(
        f"/api/sessions/{session_id}/replies",
        json={"message": contractor_reply_text}
    )
    assert reply_res.status_code == 200, reply_res.text
    reply_data = reply_res.json()

    print("\n[CONTRACTOR REPLY TEST: Hindi Contractor -> Telugu Worker]")
    print("Contractor Reply (Hindi):", reply_data["contractor_reply"])
    print("Worker Received (Telugu):", reply_data["contractor_reply_translated"])
    print("TTS Audio Base64 len:", len(reply_data.get("contractor_reply_audio_base64") or ""))

    assert reply_data["contractor_reply"] == contractor_reply_text
    assert reply_data["contractor_reply_translated"] is not None
    assert reply_data["contractor_reply_audio_base64"] is not None
    assert len(reply_data["contractor_reply_audio_base64"]) > 1000

    # 3. Verify worker can retrieve this when polling GET /api/sessions/{session_id}
    worker_poll = client.get(f"/api/sessions/{session_id}")
    assert worker_poll.status_code == 200
    wp_data = worker_poll.json()
    assert wp_data["latest_response"] is not None
    assert wp_data["latest_response"]["contractor_reply"] == contractor_reply_text
    assert wp_data["latest_response"]["contractor_reply_translated"] is not None
    assert wp_data["latest_response"]["contractor_reply_audio_base64"] is not None


def test_complete_bidirectional_multilingual():
    """
    Test 5: Telugu Worker -> Hindi Contractor AND Hindi Worker -> Telugu Contractor.
    """
    # Pair A: Telugu Worker -> Hindi Contractor
    create_a = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "hi",
        "workerLanguage": "te",
    }).json()
    sid_a = create_a["session_id"]

    resp_a = client.post(f"/api/sessions/{sid_a}/responses", json={
        "responseType": "question",
        "message": "శనివారం ఎన్ని గంటలకు జీతం ఇస్తారు?",
    }).json()
    assert resp_a["translated_message"] is not None
    print("\n[Pair A: Telugu Worker -> Hindi Contractor]")
    print("Worker (TE):", resp_a["message"])
    print("Contractor (HI):", resp_a["translated_message"])

    # Contractor replies in Hindi
    reply_a = client.post(f"/api/sessions/{sid_a}/replies", json={
        "message": "शनिवार शाम 5 बजे भुगतान किया जाएगा।",
    }).json()
    assert reply_a["contractor_reply_translated"] is not None
    assert reply_a["contractor_reply_audio_base64"] is not None
    print("Contractor Reply (HI):", reply_a["contractor_reply"])
    print("Worker Heard (TE):", reply_a["contractor_reply_translated"])

    # Pair B: Hindi Worker -> Telugu Contractor
    create_b = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    }).json()
    sid_b = create_b["session_id"]

    resp_b = client.post(f"/api/sessions/{sid_b}/responses", json={
        "responseType": "question",
        "message": "शनिवार को किस समय मजदूरी मिलेगी?",
    }).json()
    assert resp_b["translated_message"] is not None
    print("\n[Pair B: Hindi Worker -> Telugu Contractor]")
    print("Worker (HI):", resp_b["message"])
    print("Contractor (TE):", resp_b["translated_message"])

    # Contractor replies in Telugu
    reply_b = client.post(f"/api/sessions/{sid_b}/replies", json={
        "message": "శనివారం సాయంత్రం 5 గంటలకు చెల్లిస్తాము.",
    }).json()
    assert reply_b["contractor_reply_translated"] is not None
    assert reply_b["contractor_reply_audio_base64"] is not None
    print("Contractor Reply (TE):", reply_b["contractor_reply"])
    print("Worker Heard (HI):", reply_b["contractor_reply_translated"])


def test_data_integrity_and_isolation():
    """
    Test 6: Messages belong only to correct session; cross-session isolation verified.
    """
    # Create Session 1
    s1 = client.post("/api/sessions", json={
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    }).json()["session_id"]

    # Create Session 2
    s2 = client.post("/api/sessions", json={
        "dailyWage": 800,
        "workingHours": 9,
        "overtime": 150,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Monthly",
        "contractorLanguage": "hi",
        "workerLanguage": "te",
    }).json()["session_id"]

    # Post response to Session 1
    client.post(f"/api/sessions/{s1}/responses", json={
        "responseType": "question",
        "message": "Session 1 Private Question",
    })

    # Post response to Session 2
    client.post(f"/api/sessions/{s2}/responses", json={
        "responseType": "question",
        "message": "Session 2 Private Question",
    })

    # Verify Session 1 responses only contain Session 1 data
    s1_resps = client.get(f"/api/sessions/{s1}/responses").json()["responses"]
    assert len(s1_resps) == 1
    assert s1_resps[0]["message"] == "Session 1 Private Question"
    assert s1_resps[0]["session_id"] == s1

    # Verify Session 2 responses only contain Session 2 data
    s2_resps = client.get(f"/api/sessions/{s2}/responses").json()["responses"]
    assert len(s2_resps) == 1
    assert s2_resps[0]["message"] == "Session 2 Private Question"
    assert s2_resps[0]["session_id"] == s2

    # Verify 404 on nonexistent session
    non_existent = client.get("/api/sessions/non_existent_session_id_9999/responses")
    assert non_existent.status_code == 404

    non_existent_reply = client.post("/api/sessions/non_existent_session_id_9999/replies", json={"message": "hello"})
    assert non_existent_reply.status_code == 404


if __name__ == "__main__":
    test_worker_voice_question_fixture_live()
    test_worker_voice_error_handling()
    test_worker_text_question_and_contractor_polling()
    test_contractor_response_and_worker_voice_synthesis()
    test_complete_bidirectional_multilingual()
    test_data_integrity_and_isolation()
    print("\nALL COMMUNICATION FLOW TESTS COMPLETED SUCCESSFULLY!")
