# KaamClear (कामक्लियर / కామ్‌క్లియర్)

> **Voice-First Multilingual Work Agreement Application**<br>
> *"Tell us the work conditions once. We'll turn them into an agreement that both you and your worker can understand."*

KaamClear bridges the language and literacy divide between informal contractors and daily-wage workers in India. By combining speech-to-text, machine translation, and text-to-speech, KaamClear turns verbal labor terms into clear, mutually confirmed agreements with synchronized voice playback and turn-based Q&A.

---

## The Problem

In India's construction and informal labor sectors, contractors and workers frequently speak different native languages (e.g., a Telugu-speaking contractor and a Hindi-speaking migrant worker).

* Agreements are arranged verbally on busy job sites without written records.
* Ambiguous terms—such as whether overtime is hourly or a fixed lump sum—cause payday disputes.
* Literacy barriers prevent workers from reading complex written documents.
* Misunderstandings lead to wage withholding, site walkouts, and loss of trust.

---

## Key Features

1. **Voice-First Term Dictation:**
   Contractors speak wage, hours, overtime, and payment terms using a microphone interaction.
2. **Speech Recognition & Extraction:**
   Powered by Sarvam AI (`saaras:v4`), spoken input is automatically transcribed and parsed into structured terms (`wage`, `hours`, `overtime`, `schedule`).
3. **Overtime Ambiguity Protection:**
   Unspecified overtime amounts (e.g., "₹100 overtime" without a unit) are flagged with a **Clarification Needed** badge. Contractors must explicitly choose *Per hour*, *Fixed amount*, or *Not yet decided* before sharing.
4. **Instant Translation & Voice Synthesis:**
   Sarvam AI (`sarvam-translate:v1` and `bulbul:v4-flash`) translates work terms and synthesizes natural audio narration in the worker's native tongue.
5. **Mobile-First Worker Interface:**
   Workers open a shared session link on their phones, choose their language, review clear term cards, listen to audio narration, and respond.
6. **Turn-Based Bidirectional Clarification:**
   Workers can type or voice-record questions in their own language. The contractor's screen dynamically displays the translated question via 3.5-second HTTP polling synchronization. The contractor replies in their language, and KaamClear translates and synthesizes speech back to the worker.
7. **3.5-Second HTTP Polling Synchronization:**
   Both contractor and worker UIs poll the SQLite backend every 3.5 seconds, ensuring 3.5-second HTTP polling synchronization with zero manual page refreshes.

---

## Supported Languages

| Language | Code | Script | Support Scope & Status |
| :--- | :---: | :--- | :--- |
| **Telugu** | `te-IN` | తెలుగు | Full UI, STT, Translation, TTS (Primary end-to-end verified multilingual workflow) |
| **Hindi** | `hi-IN` | हिन्दी | Full UI, STT, Translation, TTS (Primary end-to-end verified multilingual workflow) |
| **English** | `en-IN` | English | Full UI, STT, Translation, TTS (Implemented support; not all language combinations have undergone equal end-to-end testing) |

> [!NOTE]
> Telugu and Hindi represent the primary end-to-end verified multilingual workflow tested in KaamClear. While English UI localization, speech-to-text, translation, and text-to-speech are fully implemented in the codebase, not all language pairings have undergone identical live end-to-end testing.

---

## Tech Stack

* **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide React icons
* **Backend:** FastAPI, Uvicorn, Python (Tested environment: Python 3.14.2; requires Python 3.12+), SQLite (persistent session storage & migrations)
* **Voice & AI Engine:** Sarvam AI SDK
  * Speech-to-Text: `saaras:v4`
  * Text Translation: `sarvam-translate:v1`
  * Speech Synthesis: `bulbul:v4-flash`
* **Automated Testing:**
  * Playwright (dual-viewport browser automation for contractor desktop & worker mobile)
  * Pytest (35 collected unit, session isolation, and voice translation tests; distinguishes test collection from runtime execution)
  * ESLint

---

## High-Level Architecture

```
┌─────────────────────────────────┐           ┌─────────────────────────────────┐
│     Contractor Interface        │           │        Worker Interface         │
│     (Desktop Viewport)          │           │       (Mobile Viewport)         │
│  - Mic audio dictation          │           │  - Language selector (HI/TE/EN) │
│  - Structured review table      │           │  - Proposed term cards          │
│  - Live worker status monitor   │           │  - Spoken audio playback player │
│  - Contractor reply box         │           │  - "I Have a Question" flow    │
└────────────────┬────────────────┘           └────────────────┬────────────────┘
                 │                                             │
                 │ 3.5s HTTP Polling                           │ 3.5s HTTP Polling
                 ▼                                             ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                           KaamClear FastAPI Backend                           │
│  GET  /health                                 PUT  /api/sessions/{id}          │
│  POST /api/voice/translate                    GET  /api/sessions/{id}/responses│
│  POST /api/sessions                           POST /api/sessions/{id}/responses│
│  GET  /api/sessions/{id}                      POST /api/sessions/{id}/replies  │
│  POST /api/sessions/{id}/questions/voice      POST /api/sessions/{id}/narrate  │
│                                                                               │
│                      SQLite Persistent Storage (sessions.db)                  │
└──────────────────────────────────────┬────────────────────────────────────────┘
                                       │
                                       ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                              Sarvam AI Cloud APIs                             │
│       saaras:v4 (STT)  •  sarvam-translate:v1  •  bulbul:v4-flash (TTS)       │
└───────────────────────────────────────────────────────────────────────────────┘
```

---

## Current Limitations

> [!NOTE]
> * **Not a Legal Contract:** KaamClear is a mutual understanding and alignment tool designed to prevent on-site verbal disputes. It is not a legally certified employment contract or legal advice.
> * **Turn-Based Audio:** Communication is turn-based (record ➔ translate ➔ review ➔ reply), not simultaneous conference interpretation.

---

## Screenshots & Verification Checkpoints

The end-to-end workflow was verified across two live browser instances in Playwright. Visual evidence is recorded under [`screenshots/`](./screenshots/):

| Checkpoint | File | Description |
| :---: | :--- | :--- |
| **01** | `screenshots/01_contractor_session_created.png` | Contractor creates terms (₹500 wage, 8 hrs, ₹100/hr OT, Every Saturday) and generates link |
| **02** | `screenshots/02_worker_welcome_screen.png` | Worker opens link on mobile viewport (390×844) Screen 1 (Welcome & Language) |
| **03** | `screenshots/03_worker_terms_verified.png` | Worker selects Hindi; verified terms displayed on Screen 2 |
| **04** | `screenshots/04_worker_question_submitted.png` | Worker submits question in Hindi (*"क्या अतिरिक्त काम के पैसे अलग मिलेंगे?"*) |
| **05** | `screenshots/05_contractor_received_question.png` | Contractor UI 3.5-second HTTP polling detects question and displays Telugu translation without refresh |
| **06** | `screenshots/06_contractor_reply_submitted.png` | Contractor submits Telugu reply (*"అవును, ప్రతి అదనపు గంటకు 100 రూపాయలు చెల్లిస్తాను."*) |
| **07** | `screenshots/07_worker_received_reply.png` | Worker UI 3.5-second HTTP polling detects reply and displays translated Hindi card without refresh |

> [!NOTE]
> In the automated headless Playwright test, browser audio playback invocation was verified programmatically (via JavaScript `Audio.prototype.play()` surveillance and audio element base64 source inspection on the worker page); physical acoustic output was not verified in headless execution.

---

## Environment Setup

KaamClear requires an API subscription key from [Sarvam AI](https://www.sarvam.ai/) for speech-to-text, translation, and audio narration.

1. Copy the sample environment template to create `.env`:
   ```bash
   cp .env.example .env
   # On Windows PowerShell:
   # Copy-Item .env.example .env
   ```
2. Open `.env` and set your key:
   ```bash
   SARVAM_API_KEY=your_sarvam_api_key_here
   ```
3. Verify that `.env` is ignored by Git (`.env` is excluded in `.gitignore` and must never be committed).

---

## Docker Compose Quick Start (Recommended)

KaamClear includes complete Docker Compose orchestration for running both the React frontend and FastAPI backend with SQLite volume persistence.

### 1. Prerequisites
* **Docker Engine:** v24.0+
* **Docker Compose:** v2.20+
* **Sarvam AI API Key** (in `.env`)

### 2. Fresh-Clone Instructions
```bash
# 1. Clone the repository
git clone https://github.com/sai-coder1/kaamclear.git
cd kaamclear

# 2. Configure environment variables
cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env

# Edit .env and supply your SARVAM_API_KEY
# SARVAM_API_KEY=your_actual_key_here

# 3. Build images and start all services
docker compose up --build
```

### 3. Service Ports & Access URLs
Once the containers are running:
* **Frontend Web App:** [`http://localhost:5173`](http://localhost:5173) (Served via Nginx container with SPA routing)
* **Backend API Base:** [`http://localhost:8000`](http://localhost:8000) (FastAPI container)
* **Interactive API Docs:** [`http://localhost:8000/docs`](http://localhost:8000/docs)
* **Backend Healthcheck:** [`http://localhost:8000/health`](http://localhost:8000/health)

### 4. Architecture & Networking in Docker
* **Browser-to-Service Communication:** The React application executes in the host web browser. API calls resolve to `http://127.0.0.1:8000` on the host, communicating directly with the backend container exposed on port 8000. Additionally, the Nginx container provides a reverse-proxy route (`/api/`) forwarding to `http://backend:8000`.
* **Data Persistence:** SQLite data is stored in the named Docker volume `kaamclear-backend-data` mounted at `/app/data/sessions.db`. Agreement sessions and responses remain intact across container restarts and image rebuilds.
* **Healthchecks & Startup Ordering:** The backend container performs automated `curl` healthchecks against `/health`. The frontend container waits for the backend to become healthy before accepting traffic (`condition: service_healthy`).

### 5. Troubleshooting & Commands
```bash
# Follow logs from both containers
docker compose logs -f

# Follow logs from a specific container
docker compose logs -f backend
docker compose logs -f frontend

# Check container health status
docker compose ps

# Stop containers without losing SQLite database records
docker compose down

# Stop containers and reset the persistent SQLite database volume
docker compose down -v

# Rebuild containers from scratch
docker compose build --no-cache
docker compose up
```

---

## Local Run Instructions (Without Docker)

### 1. Prerequisites
* **Node.js:** v18+ (v20+ recommended)
* **Python:** Tested environment: Python 3.14.2 (requires Python 3.12+ based on dependency constraints)
* **Sarvam AI API Key**

### 2. Backend Setup
```powershell
cd backend

# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\Activate.ps1    # Windows PowerShell
# source venv/bin/activate     # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Start backend API server
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
The FastAPI backend will start at `http://127.0.0.1:8000`. You can verify it by opening `http://127.0.0.1:8000/health`.

### 3. Frontend Setup
In a separate terminal:
```powershell
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```
The frontend will start at `http://localhost:5173/`.

### 4. Running the Tests

The test suite is structured into clear tiers based on environment requirements:

| Test Tier | Files | Dependencies & Execution Model |
| :--- | :--- | :--- |
| **Local & Mocked Tests**<br>*(Offline, Zero Credentials)* | `backend/test_sessions.py`<br>`backend/test_voice_api.py`<br>`backend/test_narrate_endpoint.py`<br>`frontend/src/utils/speechParser.test.js` | Fast local tests. Validates SQLite persistence, session isolation, business rules, and API endpoints using mocked Sarvam SDK (`unittest.mock.patch`). Requires no network or API keys. |
| **Live Communication Integration Tests**<br>*(Requires Backend & Network)* | `backend/test_complete_communication.py`<br>`backend/test_full_communication_flow.py`<br>`backend/test_voice_question_flow.py` | Integration tests for bidirectional contractor/worker Q&A workflows and audio endpoints. Exercises live STT and translation via `SARVAM_API_KEY` when audio fixtures are available. |
| **Browser UI & End-to-End Tests**<br>*(Requires Running Servers & Playwright)* | `backend/test_browser_ui.py`<br>`backend/test_two_browser_e2e.py` | Dual-viewport browser automation tests via Playwright. Requires backend running on port 8000, frontend running on port 5173, and browser binaries installed. |
| **Standalone Manual Scripts**<br>*(Excluded from Standard Test Runs)* | `backend/test_voice_pipeline.py`<br>`backend/test_sarvam.py`<br>`backend/verify_live_narration.py`<br>`backend/record_audio.py` | Standalone CLI scripts for direct manual hardware or vendor API testing. `test_voice_pipeline.py` and `test_sarvam.py` require local audio fixtures (`telugu_test.wav`) and live `SARVAM_API_KEY`; `record_audio.py` records from physical microphone. Excluded from standard automated test runs. |

#### Backend Pytest Suite:
```powershell
# Run backend pytest suite (35 collected tests)
pytest backend/ --ignore=backend/test_voice_pipeline.py -v
```
> [!NOTE]
> `backend/test_voice_pipeline.py` is excluded during standard test execution because it requires external audio fixture files not included in the repository. A total of 35 test cases are collected across the backend test suite; test collection is distinguished from runtime test execution.

#### Dual-Browser End-to-End Playwright Test:
**Prerequisites:**
* Backend server running on `http://127.0.0.1:8000`.
* Frontend server running on `http://localhost:5173`.
* Playwright browser binaries installed:
  ```powershell
  playwright install chromium
  # or msedge if using edge channel
  ```

Execute the test:
```powershell
python -u backend/test_two_browser_e2e.py
```

#### Frontend Code Quality:
```powershell
# Run frontend lint and build checks
npm --prefix frontend run lint
npm --prefix frontend run build
```
