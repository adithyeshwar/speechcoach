# StoryPulse (SpeechCoach) — Architecture & Operations Runbook

**Repository Path:** `/Users/adithyeshwargoud/Downloads/founderlab/speechcoach`  
**Production Static URL:** `https://storypulse-adithya.netlify.app`  
**Local Server Default:** `http://127.0.0.1:8765`

---

## 1. Overview & Business Goal

### What the Project Does
**StoryPulse** is a single-user, evidence-based AI communication and storytelling coach built for **technical professionals, support engineers, and public speakers**. It combines real-time browser speech, audio, and webcam telemetry with an offline NLP/linguistic analysis engine to coach users across five deliberate-practice modules:

1. **Presentation Rehearsal (ORATOR Live Stage HUD):** Captures live speech, microphone RMS pauses, and webcam posture/eye-line metrics; displays non-intrusive visual coaching cues and generates a 14-dimension post-session diagnostic scorecard.
2. **Story Lab:** Evaluates technical narratives against a 6-part structure (`Hook`, `Context`, `Tension`, `Turn`, `Meaning`, `Callback`), identifies attention drop-offs, and assigns a 30–45 second rewrite drill.
3. **Conversation Role-Play:** Simulates 9 enterprise Dremio support and executive scenarios (`impatient_vp`, `frustrated_dba`, `unsupported_promise`, `skeptical_colleague`, `nontechnical_director`, `challenging_lead`, `support_escalation`, `conference_qa`, `unexpected_followup`) and evaluates BLUF compliance, clarifying questions, and calm de-escalation.
4. **Wit Lab:** Generates 3 calibrated response tiers (`safe_professional`, `lightly_witty`, `bolder`) across 9 wit archetypes with safety guardrails against blaming or mocking stakeholders.
5. **Deliberate Practice & Baseline Tracking:** Runs Attempt 1 vs. Attempt 2 delta comparisons and tracks longitudinal user baselines in SQLite (`storypulse.db`).

### Problem It Solves
Generic transcription or grammar tools optimize for surface spelling or accent neutralization rather than behavioral execution under enterprise support pressure. StoryPulse preserves natural speech patterns (accepting Indian English cadence without accent-correction bias) and links every critique to observable signals—WPM, filler frequency, sentence length, technical grounding, and pause timing.

### Target Users & Measurable Outcomes
- **Primary Users:** Technical professionals, support engineers, and speakers handling P1 escalations, executive readouts, architecture reviews, and technical talks.
- **Measurable Outcomes Tracked:**
  - **Cadence Stabilization:** Target `125–145 WPM` optimal technical delivery window (vs. initial seeded baseline of `142.0 WPM`).
  - **Filler Reduction:** Percentage drop in fillers/minute across Attempt 1 → Attempt 2 (`COMMON_FILLERS`, initial baseline `3.8 / min`).
  - **Structural Conciseness:** Elimination of run-on sentences (`> 32` words), tracked `avg_sentence_len` (initial baseline `19.4` words), and Flesch-Kincaid `readability_score` (initial baseline `68.5`).
  - **Visual Presence & Pacing:** `facing_camera_pct`, `posture_stability_pct`, and pause categorization (`hesitation_pauses` `> 3.0s`).

---

## 2. Architecture & Data Flow

### Tech Stack
| Layer | Technology | Implementation File(s) |
| :--- | :--- | :--- |
| **Frontend UI** | Vanilla HTML5, CSS3, ES6+ JavaScript SPA (zero build step) | `public/index.html`, `public/css/app.css` |
| **Client Media Telemetry** | Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), Web Audio API (`AudioContext`, `AnalyserNode`), HTML5 Canvas (`160x120` pixel-diff vision proxy) | `public/js/speech.js`, `public/js/audio.js`, `public/js/vision.js` |
| **Client Modules** | Modular class controllers with offline client-side fallbacks | `public/js/app.js`, `presentation.js`, `story_lab.js`, `roleplay.js`, `wit_lab.js`, `drills.js`, `history.js` |
| **Backend API & Static Server** | Python 3 Standard Library (`http.server.HTTPServer`, `SimpleHTTPRequestHandler`, `json`, `re`, `urllib`) | `server.py` (`StoryPulseHandler`, `run_server`) |
| **Persistence** | SQLite 3 (local file database) + Browser `localStorage` | `storypulse.db` (`sessions`, `drills`, `baselines`, `config`) |
| **Optional AI / Hosting** | Google Gemini REST API (`gemini-2.5-flash` / `gemini-1.5-flash`), Netlify Edge Hosting, GitHub Pages & Actions | `server.py` (`call_gemini_api`), `netlify.toml`, `deploy_netlify.py`, `.github/workflows/*.yml` |

### Core Components & External Dependencies
- **Zero-Dependency Local Runtime:** `server.py`, `deploy_netlify.py`, and `tests/*.py` use only the Python 3 standard library (`pip` packages are not required).
- **External Browser APIs:**
  - `navigator.mediaDevices.getUserMedia` (mic + webcam stream; requires `https://` or `http://127.0.0.1` / `localhost`).
  - `webkitSpeechRecognition` / `SpeechRecognition` (`en-US`, continuous interim + deduplicated `onNewFinalChunk` stream).
- **External Cloud Services (Optional / Deployment):**
  - **Netlify REST API:** `https://api.netlify.com/api/v1/sites/{site_id}/deploys` for static CDN hosting (`storypulse-adithya.netlify.app`).
  - **Gemini REST API:** `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` (helper `call_gemini_api` in `server.py`, `5s` timeout, falls back silently if offline).

### Architecture & Data Flow Diagram

```mermaid
flowchart LR
    User["Speaker (Mic + Webcam)"] --> Browser["SPA Frontend (public/index.html + public/js/*)"]

    subgraph ClientTelemetry["Browser Telemetry Engines (Local Memory)"]
        Speech["SpeechTelemetryEngine (Web Speech API)"]
        Audio["AudioTelemetryEngine (Web Audio RMS)"]
        Vision["VisionTelemetryEngine (160x120 Canvas Diff)"]
    end

    User --> Speech
    User --> Audio
    User --> Vision

    Speech -- "onNewFinalChunk / WPM" --> Mod["Feature Modules (presentation, story_lab, roleplay, wit_lab, drills)"]
    Audio -- "pauseEvents & RMS volume" --> Mod
    Vision -- "facing_camera_pct & posture_stability_pct" --> Mod

    Mod -- "POST /api/analyze/*, /api/roleplay/turn, /api/wit/generate, /api/drills/compare" --> Handler["StoryPulseHandler (server.py :8765)"]
    Mod -. "Client-side fallback when offline/static" .-> Mod

    subgraph Backend["Python Stdlib Server (server.py)"]
        Handler --> NLP["Offline NLP & Heuristic Rules Engine"]
        Handler --> DB[("SQLite: storypulse.db\n(sessions, drills, baselines, config)")]
        NLP -. "Optional helper: call_gemini_api" .-> Gemini["Google Gemini API"]
    end

    Netlify["Netlify Edge / GitHub Pages"] -- "Serves ./public over HTTPS" --> Browser
```

---

## 3. Setup & Deployment

### Prerequisites
- **OS:** macOS / Linux / Windows
- **Python:** Python `3.9+` (`python3 --version`)
- **Browser:** Google Chrome or Microsoft Edge recommended (required for full `webkitSpeechRecognition` continuous dictation support)
- **Git:** `git` CLI (`2.x+`) for version control
- **Netlify Account (Deployment only):** Personal Access Token for `deploy_netlify.py`

### Configuration & Environment Variables

| Key / File | Location | Purpose | Required | Example Value |
| :--- | :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Process env | Primary lookup for Gemini REST calls in `get_gemini_api_key()` | No | `AIzaSyD...` |
| `gemini_api_key` | `config.json` (gitignored) & `storypulse.db` (`config` table) | Persisted API key saved via `POST /api/config` (`config.example.json` provides template) | No | `{"gemini_api_key": "YOUR_GEMINI_API_KEY_HERE"}` |
| `storypulse_gemini_key` | Browser `localStorage` | Client-side API key saved from the Settings modal (`#geminiApiKeyInput`) | No | `AIzaSyD...` |
| `storypulse_theme` | Browser `localStorage` | Persists UI theme (`dark` or `light`) | No | `dark` |
| `NETLIFY_AUTH_TOKEN` | Process env | Bearer token used by `deploy_netlify.py` to publish `./public` to Netlify | Deploy only | `nfp_AKJQhEwt...` |
| `NETLIFY_SITE_ID` | Process env or CLI arg 1 | Target Netlify site UUID; defaults to `eb0d061f-d6f8-4508-9a7b-24a61b949468` (`storypulse-adithya`) | Deploy only | `eb0d061f-d6f8-4508-9a7b-24a61b949468` |
| `port` (`sys.argv[1]`) | CLI arg to `server.py` | Overrides default HTTP bind port `8765` | No | `8765` |

### Step-by-Step Installation & Local Run

1. **Navigate to the project directory:**
   ```bash
   cd /Users/adithyeshwargoud/Downloads/founderlab/speechcoach
   ```

2. **(Optional) Configure local Gemini key from template:**
   ```bash
   cp config.example.json config.json
   # Edit config.json and replace YOUR_GEMINI_API_KEY_HERE with your key
   ```

3. **Run the automated verification suite (15 tests total):**
   ```bash
   python3 -m unittest discover -s tests -v
   ```

4. **Start the local full-stack server (API + SQLite + Static UI):**
   ```bash
   python3 server.py 8765
   ```
   Open `http://127.0.0.1:8765/` in Chrome.

### Step-by-Step Deployment

#### Option A: Direct Local Push to Netlify (Active Production Setup)
Uses `deploy_netlify.py` to archive `./public` into a temporary `.zip` and `POST` it to the Netlify API (`eb0d061f-d6f8-4508-9a7b-24a61b949468`):
```bash
cd /Users/adithyeshwargoud/Downloads/founderlab/speechcoach
NETLIFY_AUTH_TOKEN="<YOUR_NETLIFY_PAT>" python3 deploy_netlify.py
```
To target a different Netlify site ID:
```bash
NETLIFY_AUTH_TOKEN="<YOUR_NETLIFY_PAT>" python3 deploy_netlify.py "<TARGET_SITE_ID>"
```
Netlify enforces the headers and SPA redirects defined in `netlify.toml` (`publish = "public"`, `Permissions-Policy = "camera=(self), microphone=(self)"`).

#### Option B: GitHub Repository & GitHub Pages (CI/CD)
`.github/workflows/ci.yml` runs the test suite on every push/PR, and `.github/workflows/deploy-pages.yml` deploys `./public` on every push to `main`:
```bash
cd /Users/adithyeshwargoud/Downloads/founderlab/speechcoach
git remote add origin https://github.com/<YOUR_USERNAME>/speechcoach.git
git push -u origin main
```
Then enable **Settings → Pages → Source: GitHub Actions** in your GitHub repository.

---

## 4. Operations & Troubleshooting (Runbook)

### Health Check & Diagnostic Endpoints

| Method & Path | Purpose | Expected Response (`200 OK`) |
| :--- | :--- | :--- |
| `GET /api/status` | Server liveness and active engine verification | `{"status": "online", "app": "StoryPulse", "user": "Adithya", ...}` |
| `GET /api/config` | Checks whether a Gemini key is configured (returns masked suffix only) | `{"has_key": true, "masked_key": "*********2345"}` |
| `GET /api/baselines` | Verifies SQLite connectivity and baseline metrics | `{"baselines": {"wpm": {"average": 142.0, ...}, ...}}` |
| `GET /api/personas` | Verifies all 9 role-play persona definitions load cleanly | `{"personas": {"impatient_vp": {...}, ...}}` |
| `GET /api/sessions` | Returns up to 25 most recent sessions ordered by `created_at DESC` | `{"sessions": [...]}` |
| `GET /` & `GET /css/app.css` | Verifies static asset routing from `PUBLIC_DIR` | HTTP `200`, `text/html` / `text/css` |

Quick local smoke check:
```bash
curl -s http://127.0.0.1:8765/api/status | python3 -m json.tool
```

Quick production Netlify smoke check:
```bash
curl -sI https://storypulse-adithya.netlify.app | head -n 10
```

### Log Locations
- **Local Python Server Logs:** Written directly to `stdout` / `stderr` in the terminal running `python3 server.py` (standard `BaseHTTPRequestHandler` access logs + startup banner).
- **Browser Telemetry & Fallback Warnings:** Chrome DevTools → **Console** (logs `StoryPulse initialized successfully`, speech recognition warnings, and `"Backend unavailable, using client-side..."` notices).
- **Netlify Deploy & Edge Logs:** `https://app.netlify.com/projects/storypulse-adithya` → **Deploys** tab.
- **Database State Inspection:**
  ```bash
  sqlite3 /Users/adithyeshwargoud/Downloads/founderlab/speechcoach/storypulse.db "SELECT id, mode, duration_seconds, created_at FROM sessions ORDER BY created_at DESC LIMIT 10;"
  ```

### Common Failure Modes

| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| **Netlify URL redirects to `app.netlify.com/edge-access` (`HTTP 401`)** | Site/team SSO protection (`sso_login: true`) enabled on Netlify site creation | Disable SSO via Netlify Dashboard (**Access control**) or PATCH API: `{"sso_login": false}` |
| **Live WPM reads impossibly high (`> 500 WPM`)** | Feeding cumulative speech recognition transcript into chunk counter instead of incremental final chunks | Verify `public/js/presentation.js` uses `this.speechEngine.onNewFinalChunk` (fixed; never subscribe word accumulation to `onTranscriptUpdate`) |
| **Camera/Mic button blocked or `not-allowed` in browser** | Page served over insecure non-localhost `http://` origin or OS/browser media permissions denied | Always access via `https://storypulse-adithya.netlify.app` or `http://127.0.0.1:8765`, and allow Mic/Cam in macOS Privacy & Browser Site Settings |
| **`SyntaxError` halts all UI tabs/buttons on load** | Unterminated string literal or JS syntax error in `public/js/*.js` | Inspect DevTools Console for line number, fix syntax, and verify `StoryPulse initialized successfully` appears on reload |
| **`/api/sessions` or `/api/baselines` fails on Netlify static deploy** | `netlify.toml` rewrites `/api/*` to `/index.html` (`200`); there is no Python/SQLite backend running on Netlify | Run `python3 server.py` locally whenever SQLite session persistence or server-only API scoring (`POST /api/analyze/telemetry` in `drills.js`) is required |
| **`deploy_netlify.py` fails with `Errno 8` / DNS error** | Executed inside an offline or network-restricted shell | Run `python3 deploy_netlify.py` from an internet-enabled terminal shell |

### Step-by-Step Rollback Procedures

#### A. Roll Back Local Code Changes
```bash
cd /Users/adithyeshwargoud/Downloads/founderlab/speechcoach
git log --oneline -n 10
# Revert a specific bad commit safely without rewriting history:
git revert <BAD_COMMIT_SHA>
# Re-verify tests before running or redeploying:
python3 -m unittest discover -s tests -v
```

#### B. Roll Back Netlify Production Deployment
1. **Via Netlify Admin UI (Instant, 1-click):**
   - Open `https://app.netlify.com/projects/storypulse-adithya/deploys`.
   - Select the last known-good deploy and click **Publish deploy**.
2. **Via Local Git + `deploy_netlify.py`:**
   ```bash
   cd /Users/adithyeshwargoud/Downloads/founderlab/speechcoach
   git checkout <GOOD_COMMIT_SHA> -- public/
   NETLIFY_AUTH_TOKEN="<YOUR_NETLIFY_PAT>" python3 deploy_netlify.py
   ```

#### C. Reset Corrupted Local SQLite Database
```bash
cd /Users/adithyeshwargoud/Downloads/founderlab/speechcoach
cp storypulse.db storypulse.db.bak
rm storypulse.db
python3 -c "from server import init_db; init_db()"
```

---

## 5. Key Decisions & Trade-offs

1. **Python Standard Library Backend (`http.server` + `sqlite3`) vs. Flask/FastAPI + Node Bundler**
   - *Decision:* Zero external dependencies (`server.py` uses Python stdlib only; `public/` uses vanilla ES6 classes without Webpack/Vite/npm).
   - *Why:* Eliminates virtualenv drift, `node_modules` bloat, and build failures; any engineer can clone and run `python3 server.py` in under 5 seconds.
   - *Trade-off:* `HTTPServer` is single-threaded (sufficient for a single-user local coaching tool, not suitable for concurrent multi-tenant SaaS traffic without switching to `ThreadingHTTPServer` or an ASGI server).

2. **Offline Heuristic NLP Engine vs. LLM-Only Backend**
   - *Decision:* Deterministic regex/heuristic scoring (`analyze_transcript_telemetry`, `evaluate_story_lab`, `generate_wit_options`, `simulate_roleplay_turn`) runs locally with sub-10ms latency; `call_gemini_api` is decoupled as an optional helper.
   - *Why:* Guarantees uninterrupted practice offline or behind restrictive corporate proxies, and keeps scoring strictly deterministic and reproducible in `tests/test_engine.py`.
   - *Trade-off:* Feedback phrasing and role-play responses follow structured templates rather than open-ended LLM improvisation unless `call_gemini_api` is explicitly wired into the endpoint handlers.

3. **In-Browser Canvas Vision Proxy (`160x120`) vs. Server-Side Video Streaming**
   - *Decision:* `VisionTelemetryEngine` downsamples webcam frames to `160x120` in browser memory and computes pixel diffs and center-box luminance locally.
   - *Why:* Zero video frames leave the user's machine (strict privacy), zero GPU/WASM model download lag, and minimal CPU overhead.
   - *Trade-off:* Measures coarse stability and presence rather than true skeletal pose estimation or iris-level gaze tracking; lighting changes can influence `avgCenterLum`.

4. **Static Netlify Deployment (`./public`) vs. Full-Stack Cloud Hosting**
   - *Decision:* `netlify.toml` publishes only `./public` and rewrites `/api/*` → `/index.html` (`200`).
   - *Why:* Instant, free HTTPS hosting (required for `getUserMedia` and Web Speech API) with zero server maintenance.
   - *Current Limitation:* Because Netlify only hosts static assets and returns HTML (`200`) for `/api/*`, SQLite persistence (`/api/sessions`, `/api/baselines`) and endpoints without JSON-parse fallbacks (such as `DrillsModule` calling `/api/analyze/telemetry` without a `try/catch`, or `HistoryModule` expecting JSON from `/api/sessions`) only function fully when backed by `python3 server.py` locally. Additionally, `storypulse-netlify-deploy.zip` and `storypulse.db` are excluded from Git via `.gitignore` (alongside `config.json` and `.env`).
