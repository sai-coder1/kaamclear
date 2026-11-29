FROM python:3.12-slim

# Prevent Python from writing bytecode and enable unbuffered standard out
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app
ENV DATABASE_PATH=/app/data/sessions.db

WORKDIR /app

# Install system dependencies:
# - curl: container healthcheck
# - libportaudio2: PortAudio library for audio dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libportaudio2 \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend source code
COPY . .

# Ensure directory for persistent SQLite database exists
RUN mkdir -p /app/data

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
