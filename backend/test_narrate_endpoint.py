import os
import pytest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from main import app
from database import init_db

client = TestClient(app)

@pytest.fixture(autouse=True)
def setup_test_db(tmp_path):
    test_db = str(tmp_path / "test_narrate.db")
    with patch("database.DEFAULT_DB_PATH", test_db):
        init_db(test_db)
        yield test_db


def test_narrate_endpoint_with_mock():
    # 1. Create a session with ₹500 wage, 8 hrs, ₹100/hr overtime, Saturday payment
    create_payload = {
        "dailyWage": 500,
        "workingHours": 8,
        "overtime": 100,
        "overtimeUnit": "hourly",
        "paymentSchedule": "Every Saturday",
        "contractorLanguage": "te",
        "workerLanguage": "hi",
    }
    create_res = client.post("/api/sessions", json=create_payload)
    assert create_res.status_code == 201
    session_data = create_res.json()
    session_id = session_data["session_id"]
    assert "500" in session_data["transcript"]
    assert "700" not in session_data["transcript"]

    # 2. Mock Sarvam SDK to test narrate endpoint
    mock_translate_result = MagicMock()
    mock_translate_result.translated_text = "दैनिक मजदूरी 500 रुपये, प्रतिदिन 8 काम के घंटे, ओवरटाइम 100 रुपये प्रति घंटा, भुगतान का समय हर शनिवार है।"

    mock_speech_result = MagicMock()
    mock_speech_result.audios = ["UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA="] # base64 dummy wav

    with patch("main.SarvamAI") as mock_sarvam_cls:
        mock_instance = MagicMock()
        mock_instance.text.translate.return_value = mock_translate_result
        mock_instance.text_to_speech.convert.return_value = mock_speech_result
        mock_sarvam_cls.return_value = mock_instance

        # Call narrate in Hindi
        res = client.post(
            f"/api/sessions/{session_id}/narrate",
            json={"target_language": "hi"}
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["session_id"] == session_id
        assert data["target_language"] == "hi-IN"
        assert "500" in data["canonical_text"]
        assert "500" in data["translated_text"]
        assert "700" not in data["translated_text"]
        assert data["audio_base64"] is not None
        assert data["audio_mime_type"] == "audio/wav"

        # Verify caching: second call should not call Sarvam again
        res2 = client.post(
            f"/api/sessions/{session_id}/narrate",
            json={"target_language": "hi"}
        )
        assert res2.status_code == 200
        assert mock_instance.text.translate.call_count == 1
