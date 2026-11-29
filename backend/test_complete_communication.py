import os
import io
import json
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_hindi_worker_question_and_contractor_reply():
    print("\n=======================================================")
    print("TEST: Hindi Worker Question -> Telugu Contractor Reply")
    print("=======================================================")

    # 1. Create a session: Telugu contractor, Hindi worker
    session_res = client.post("/api/sessions", json={
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    })
    assert session_res.status_code == 201
    session_id = session_res.json()["session_id"]
    print(f"Created Session ID: {session_id}")
    assert session_res.json()["status"] == "awaiting_worker_response"

    # 2. Worker submits Hindi text question:
    # "क्या अतिरिक्त काम के पैसे अलग मिलेंगे?"
    hindi_question = "क्या अतिरिक्त काम के पैसे अलग मिलेंगे?"
    q_res = client.post(
        f"/api/sessions/{session_id}/responses",
        json={
            "responseType": "question",
            "message": hindi_question,
            "agreementVersion": 1,
        }
    )
    assert q_res.status_code == 201, q_res.text
    q_data = q_res.json()
    response_id = q_data["id"]

    print(f"\n[Worker Submitted Question]:")
    print(f"  Response ID: {response_id}")
    print(f"  Original Message (Hindi): {q_data['message']}")
    print(f"  Translated Message (Telugu): {q_data['translated_message']}")
    assert q_data["message"] == hindi_question
    assert q_data["translated_message"] is not None
    assert len(q_data["translated_message"].strip()) > 0

    # 3. Verify Contractor Polling / Retrieval:
    # Contractor polls /api/sessions/{session_id}/responses
    contractor_poll = client.get(f"/api/sessions/{session_id}/responses")
    assert contractor_poll.status_code == 200
    poll_data = contractor_poll.json()
    assert poll_data["session_status"] == "question_received"
    assert poll_data["latest_response"] is not None
    assert poll_data["latest_response"]["id"] == response_id
    assert poll_data["latest_response"]["message"] == hindi_question
    assert poll_data["latest_response"]["translated_message"] == q_data["translated_message"]

    # Also check /api/sessions/{session_id} includes latest_response
    sess_poll = client.get(f"/api/sessions/{session_id}")
    assert sess_poll.status_code == 200
    assert sess_poll.json()["status"] == "question_received"
    assert sess_poll.json()["latest_response"]["id"] == response_id
    print("  ✓ Contractor successfully polled and retrieved question with Telugu translation.")

    # 4. Contractor submits response:
    # "हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।"
    contractor_reply_text = "हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।"
    reply_res = client.post(
        f"/api/sessions/{session_id}/replies",
        json={
            "message": contractor_reply_text,
            "responseId": response_id,
        }
    )
    assert reply_res.status_code == 200, reply_res.text
    reply_data = reply_res.json()

    print(f"\n[Contractor Submitted Reply]:")
    print(f"  Contractor Reply: {reply_data['contractor_reply']}")
    print(f"  Translated Reply (Worker Language - Hindi): {reply_data['contractor_reply_translated']}")
    print(f"  Synthesized Audio Base64 length: {len(reply_data['contractor_reply_audio_base64'] or '')}")
    assert reply_data["contractor_reply"] == contractor_reply_text
    assert reply_data["contractor_reply_audio_base64"] is not None
    assert len(reply_data["contractor_reply_audio_base64"]) > 1000

    # 5. Worker Polling: Worker polls /api/sessions/{session_id} and receives reply
    worker_check = client.get(f"/api/sessions/{session_id}")
    assert worker_check.status_code == 200
    worker_session_data = worker_check.json()
    latest_on_worker = worker_session_data["latest_response"]
    assert latest_on_worker["contractor_reply"] == contractor_reply_text
    assert latest_on_worker["contractor_reply_audio_base64"] is not None
    print("  ✓ Worker UI polling successfully retrieves contractor reply with voice audio.")


def test_telugu_worker_question_and_hindi_contractor_reply():
    print("\n=======================================================")
    print("TEST: Telugu Worker Question -> Hindi Contractor Reply")
    print("=======================================================")

    # 1. Create a session: Hindi contractor, Telugu worker
    session_res = client.post("/api/sessions", json={
        "dailyWage": 700,
        "workingHours": 8,
        "overtime": 120,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "hi",
        "workerLanguage": "te",
    })
    assert session_res.status_code == 201
    session_id = session_res.json()["session_id"]

    # 2. Worker submits Telugu question
    telugu_question = "నాకు అదనపు పనికి వేతనం ఇస్తారా?"
    q_res = client.post(
        f"/api/sessions/{session_id}/responses",
        json={
            "responseType": "question",
            "message": telugu_question,
            "agreementVersion": 1,
        }
    )
    assert q_res.status_code == 201
    q_data = q_res.json()
    response_id = q_data["id"]

    print(f"[Worker Submitted Question (Telugu)]:")
    print(f"  Telugu Message: {q_data['message']}")
    print(f"  Hindi Translation for Contractor: {q_data['translated_message']}")
    assert q_data["translated_message"] is not None
    assert q_data["message"] == telugu_question

    # 3. Hindi Contractor replies in Hindi
    hindi_reply = "हाँ, अतिरिक्त काम के लिए प्रति घंटा 120 रुपये मिलेंगे।"
    reply_res = client.post(
        f"/api/sessions/{session_id}/replies",
        json={
            "message": hindi_reply,
            "responseId": response_id,
        }
    )
    assert reply_res.status_code == 200
    reply_data = reply_res.json()

    print(f"\n[Contractor Submitted Reply (Hindi)]:")
    print(f"  Hindi Reply: {reply_data['contractor_reply']}")
    print(f"  Telugu Translation for Worker: {reply_data['contractor_reply_translated']}")
    print(f"  Synthesized Telugu Audio Base64 length: {len(reply_data['contractor_reply_audio_base64'] or '')}")
    assert reply_data["contractor_reply_translated"] is not None
    assert reply_data["contractor_reply_audio_base64"] is not None
    assert len(reply_data["contractor_reply_audio_base64"]) > 1000
    print("  ✓ Full reverse multilingual Telugu->Hindi and Hindi->Telugu pipeline verified.")


def test_data_integrity_and_isolation():
    print("\n=======================================================")
    print("TEST: Data Integrity and Session Isolation")
    print("=======================================================")

    # 1. Create Session A and Session B
    res_a = client.post("/api/sessions", json={"dailyWage": 500, "workingHours": 8})
    res_b = client.post("/api/sessions", json={"dailyWage": 600, "workingHours": 9})
    sid_a = res_a.json()["session_id"]
    sid_b = res_b.json()["session_id"]
    assert sid_a != sid_b

    # 2. Add question to Session A
    client.post(
        f"/api/sessions/{sid_a}/responses",
        json={"responseType": "question", "message": "Question for Session A only"}
    )

    # 3. Verify Session B responses list is completely empty
    resp_b = client.get(f"/api/sessions/{sid_b}/responses").json()
    assert len(resp_b["responses"]) == 0
    assert resp_b["latest_response"] is None
    print("  ✓ Session isolation verified: Session B cannot access Session A messages.")

    # 4. Verify Session A has exactly 1 response
    resp_a = client.get(f"/api/sessions/{sid_a}/responses").json()
    assert len(resp_a["responses"]) == 1
    assert resp_a["responses"][0]["message"] == "Question for Session A only"

    # 5. Non-existent session handling
    res_bad = client.get("/api/sessions/unknown_random_session_xyz/responses")
    assert res_bad.status_code == 404
    print("  ✓ Non-existent sessions correctly return 404.")


if __name__ == "__main__":
    test_hindi_worker_question_and_contractor_reply()
    test_telugu_worker_question_and_hindi_contractor_reply()
    test_data_integrity_and_isolation()
    print("\n=======================================================")
    print("ALL BIDIRECTIONAL COMMUNICATION TESTS PASSED!")
    print("=======================================================")
