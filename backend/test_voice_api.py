import base64
import io
import unittest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

# Import FastAPI app from main
from main import app


class TestVoiceTranslateAPI(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    @patch("main.os.getenv")
    @patch("main.SarvamAI")
    def test_successful_telugu_to_hindi_pipeline(self, mock_sarvam_cls, mock_getenv):
        """Test successful end-to-end voice translation from Telugu to Hindi using mocked Sarvam SDK."""
        mock_getenv.return_value = "mocked-secret-key"
        mock_client = MagicMock()
        mock_sarvam_cls.return_value = mock_client

        # Mock STT response
        mock_stt = MagicMock()
        mock_stt.transcript = "రోజువారీ వేతనం 700 రూపాయలు"
        mock_stt.language_code = "te-IN"
        mock_client.speech_to_text.transcribe.return_value = mock_stt

        # Mock Translation response
        mock_trans = MagicMock()
        mock_trans.translated_text = "दैनिक मजदूरी 700 रुपये"
        mock_client.text.translate.return_value = mock_trans

        # Mock TTS response
        mock_tts = MagicMock()
        dummy_wav_bytes = b"RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00data\x00\x00\x00\x00"
        sample_b64 = base64.b64encode(dummy_wav_bytes).decode("utf-8")
        mock_tts.audios = [sample_b64]
        mock_client.text_to_speech.convert.return_value = mock_tts

        dummy_audio = io.BytesIO(b"RIFFfakeaudiobytes")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("telugu_input.wav", dummy_audio, "audio/wav")},
            data={"source_language_code": "te-IN", "target_language_code": "hi-IN"},
        )

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["transcript"], "రోజువారీ వేతనం 700 రూపాయలు")
        self.assertEqual(data["detected_language"], "te-IN")
        self.assertEqual(data["translated_text"], "दैनिक मजदूरी 700 रुपये")
        self.assertEqual(data["audio_base64"], sample_b64)
        self.assertEqual(data["audio_mime_type"], "audio/wav")

        # Verify SDK methods and models called
        mock_client.speech_to_text.transcribe.assert_called_once()
        _, stt_kwargs = mock_client.speech_to_text.transcribe.call_args
        self.assertEqual(stt_kwargs["model"], "saaras:v4")
        self.assertEqual(stt_kwargs["mode"], "transcribe")

        mock_client.text.translate.assert_called_once_with(
            input="రోజువారీ వేతనం 700 రూపాయలు",
            source_language_code="te-IN",
            target_language_code="hi-IN",
            model="sarvam-translate:v1",
        )

        mock_client.text_to_speech.convert.assert_called_once_with(
            text="दैनिक मजदूरी 700 रुपये",
            language_code="hi-IN",
            model="bulbul:v4-flash",
            speaker="aparna_hi_customer",
        )

    @patch("main.os.getenv")
    @patch("main.SarvamAI")
    def test_successful_hindi_to_telugu_pipeline(self, mock_sarvam_cls, mock_getenv):
        """Test reverse pipeline from Hindi to Telugu using verified speaker kavitha_te_conversation."""
        mock_getenv.return_value = "mocked-secret-key"
        mock_client = MagicMock()
        mock_sarvam_cls.return_value = mock_client

        # Mock STT response
        mock_stt = MagicMock()
        mock_stt.transcript = "काम का समय आठ घंटे है"
        mock_stt.language_code = "hi-IN"
        mock_client.speech_to_text.transcribe.return_value = mock_stt

        # Mock Translation response
        mock_trans = MagicMock()
        mock_trans.translated_text = "పని సమయం ఎనిమిది గంటలు"
        mock_client.text.translate.return_value = mock_trans

        # Mock TTS response
        mock_tts = MagicMock()
        sample_b64 = base64.b64encode(b"RIFFfaketeluguaudio").decode("utf-8")
        mock_tts.audios = [sample_b64]
        mock_client.text_to_speech.convert.return_value = mock_tts

        dummy_audio = io.BytesIO(b"RIFFfakeaudiobytes")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("hindi_input.wav", dummy_audio, "audio/wav")},
            data={"source_language_code": "hi-IN", "target_language_code": "te-IN"},
        )

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["transcript"], "काम का समय आठ घंटे है")
        self.assertEqual(data["translated_text"], "పని సమయం ఎనిమిది గంటలు")
        self.assertEqual(data["audio_base64"], sample_b64)

        # Verify Telugu speaker
        mock_client.text_to_speech.convert.assert_called_once_with(
            text="పని సమయం ఎనిమిది గంటలు",
            language_code="te-IN",
            model="bulbul:v4-flash",
            speaker="kavitha_te_conversation",
        )

    def test_unsupported_source_language(self):
        """Test rejection when source language is not in te-IN, hi-IN."""
        dummy_audio = io.BytesIO(b"RIFFfakeaudiobytes")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("audio.wav", dummy_audio, "audio/wav")},
            data={"source_language_code": "en-US", "target_language_code": "hi-IN"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Unsupported source language", response.json()["detail"])

    def test_unsupported_target_language(self):
        """Test rejection when target language is not in te-IN, hi-IN."""
        dummy_audio = io.BytesIO(b"RIFFfakeaudiobytes")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("audio.wav", dummy_audio, "audio/wav")},
            data={"source_language_code": "te-IN", "target_language_code": "fr-FR"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Unsupported target language", response.json()["detail"])

    def test_invalid_file_type(self):
        """Test rejection when uploaded file is not an audio file."""
        dummy_text = io.BytesIO(b"This is a text file")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("notes.txt", dummy_text, "text/plain")},
            data={"source_language_code": "te-IN", "target_language_code": "hi-IN"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("Invalid file type", response.json()["detail"])

    def test_empty_file_upload(self):
        """Test rejection when uploaded file is 0 bytes."""
        empty_audio = io.BytesIO(b"")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("empty.wav", empty_audio, "audio/wav")},
            data={"source_language_code": "te-IN", "target_language_code": "hi-IN"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("empty", response.json()["detail"].lower())

    @patch("main.os.getenv")
    def test_missing_api_key(self, mock_getenv):
        """Test graceful 500 error when SARVAM_API_KEY is not configured."""
        mock_getenv.return_value = None
        dummy_audio = io.BytesIO(b"RIFFfakeaudiobytes")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("audio.wav", dummy_audio, "audio/wav")},
            data={"source_language_code": "te-IN", "target_language_code": "hi-IN"},
        )
        self.assertEqual(response.status_code, 500)
        self.assertIn("Missing API key", response.json()["detail"])

    @patch("main.os.getenv")
    @patch("main.SarvamAI")
    def test_sarvam_failure_handling(self, mock_sarvam_cls, mock_getenv):
        """Test graceful 502 Bad Gateway when Sarvam API fails without exposing secrets."""
        mock_getenv.return_value = "mocked-secret-key"
        mock_client = MagicMock()
        mock_sarvam_cls.return_value = mock_client

        # Simulate Sarvam SDK failure (e.g. network/rate limit error)
        mock_client.speech_to_text.transcribe.side_effect = RuntimeError("Internal Sarvam connection failure")

        dummy_audio = io.BytesIO(b"RIFFfakeaudiobytes")
        response = self.client.post(
            "/api/voice/translate",
            files={"file": ("audio.wav", dummy_audio, "audio/wav")},
            data={"source_language_code": "te-IN", "target_language_code": "hi-IN"},
        )

        self.assertEqual(response.status_code, 502)
        # Verify secret key or sensitive traceback is NOT exposed
        self.assertNotIn("mocked-secret-key", response.text)
        self.assertNotIn("Internal Sarvam connection failure", response.text)
        self.assertIn("failed to transcribe", response.json()["detail"])

    def test_openapi_docs_endpoint_exists(self):
        """Verify /docs is available and /api/voice/translate appears in the OpenAPI specification."""
        docs_response = self.client.get("/docs")
        self.assertEqual(docs_response.status_code, 200)

        openapi_response = self.client.get("/openapi.json")
        self.assertEqual(openapi_response.status_code, 200)
        schema = openapi_response.json()
        paths = schema.get("paths", {})
        self.assertIn("/api/voice/translate", paths)
        self.assertIn("post", paths["/api/voice/translate"])

    def test_preserved_health_and_root_endpoints(self):
        """Verify root and health endpoints remain functional."""
        root_resp = self.client.get("/")
        self.assertEqual(root_resp.status_code, 200)
        self.assertEqual(root_resp.json()["message"], "Welcome to KaamClear API")

        health_resp = self.client.get("/health")
        self.assertEqual(health_resp.status_code, 200)
        self.assertEqual(health_resp.json()["status"], "healthy")


if __name__ == "__main__":
    unittest.main()
