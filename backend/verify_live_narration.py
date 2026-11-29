import os
from main import app
from fastapi.testclient import TestClient

client = TestClient(app)

def test_live():
    # 1. Create session with 500 wage, 8 hours, 100/hr overtime, Saturday payment
    create_res = client.post("/api/sessions", json={
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi"
    })
    session = create_res.json()
    sid = session["session_id"]
    print("SESSION ID:", sid)
    print("CREATED TRANSCRIPT:", session["transcript"])

    # 2. Call narrate in Hindi
    res_hi = client.post(f"/api/sessions/{sid}/narrate", json={"target_language": "hi"})
    assert res_hi.status_code == 200, res_hi.text
    data_hi = res_hi.json()
    print("\n--- HINDI NARRATION ---")
    print("Canonical:", data_hi["canonical_text"])
    print("Translated (Hindi):", data_hi["translated_text"])
    print("Audio bytes (approx):", len(data_hi["audio_base64"]))
    assert "500" in data_hi["translated_text"] or "५००" in data_hi["translated_text"]
    assert "700" not in data_hi["translated_text"]
    assert len(data_hi["audio_base64"]) > 1000

    # 3. Call narrate in Telugu
    res_te = client.post(f"/api/sessions/{sid}/narrate", json={"target_language": "te"})
    assert res_te.status_code == 200, res_te.text
    data_te = res_te.json()
    print("\n--- TELUGU NARRATION ---")
    print("Translated (Telugu):", data_te["translated_text"])
    print("Audio bytes (approx):", len(data_te["audio_base64"]))
    assert "500" in data_te["translated_text"]
    assert "700" not in data_te["translated_text"]
    assert len(data_te["audio_base64"]) > 1000

    # 4. Call narrate in English
    res_en = client.post(f"/api/sessions/{sid}/narrate", json={"target_language": "en"})
    assert res_en.status_code == 200, res_en.text
    data_en = res_en.json()
    print("\n--- ENGLISH NARRATION ---")
    print("Translated (English):", data_en["translated_text"])
    print("Audio bytes (approx):", len(data_en["audio_base64"]))
    assert "500" in data_en["translated_text"]
    assert "700" not in data_en["translated_text"]
    assert len(data_en["audio_base64"]) > 1000

    print("\nALL LIVE NARRATION TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_live()
