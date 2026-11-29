import sounddevice as sd
from scipy.io.wavfile import write

duration = 20
sample_rate = 16000

print("Recording starts in 3 seconds...")
sd.sleep(3000)

print("Speak now!")
audio = sd.rec(
    int(duration * sample_rate),
    samplerate=sample_rate,
    channels=1,
    dtype="int16"
)

sd.wait()

write("telugu_test.wav", sample_rate, audio)

print("Recording saved as telugu_test.wav")
