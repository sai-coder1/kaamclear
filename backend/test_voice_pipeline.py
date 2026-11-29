
import os
from dotenv import load_dotenv
from sarvamai import SarvamAI
from sarvamai.play import save

load_dotenv()

api_key = os.getenv("SARVAM_API_KEY")

if not api_key:
    raise ValueError("SARVAM_API_KEY not found")

client = SarvamAI(api_subscription_key=api_key)

# STEP 1: Convert Telugu audio into Telugu text
with open("telugu_test.wav", "rb") as audio:
    transcription = client.speech_to_text.transcribe(
        file=audio,
        model="saaras:v4",
        mode="transcribe"
    )

telugu_text = transcription.transcript

print("\n1. TELUGU TRANSCRIPTION")
print(telugu_text)

# STEP 2: Translate Telugu text into Hindi
translation = client.text.translate(
    input=telugu_text,
    source_language_code="te-IN",
    target_language_code="hi-IN",
    model="sarvam-translate:v1"
)

hindi_text = translation.translated_text

print("\n2. HINDI TRANSLATION")
print(hindi_text)

# STEP 3: Convert Hindi text into Hindi speech
speech = client.text_to_speech.convert(
    text=hindi_text,
    language_code="hi-IN",
    model="bulbul:v4-flash",
    speaker="aparna_hi_customer"
)

save(speech, "translated_hindi.wav")

print("\n3. HINDI AUDIO")
print("Saved as translated_hindi.wav")
