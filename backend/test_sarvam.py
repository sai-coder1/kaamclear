
import os
from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv()

api_key = os.getenv("SARVAM_API_KEY")

if not api_key:
    raise ValueError("SARVAM_API_KEY not found in .env")

client = SarvamAI(
    api_subscription_key=api_key
)

try:
    with open("telugu_test.wav", "rb") as audio:
        response = client.speech_to_text.transcribe(
            file=audio,
            model="saaras:v4",
            mode="transcribe"
        )

    print("\n--- SARVAM TRANSCRIPTION ---")
    print("Detected language:", response.language_code)
    print("Transcript:", response.transcript)

except Exception as e:
    print("Transcription failed:", str(e))
