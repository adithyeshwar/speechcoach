# StoryPulse — Personal AI Communication Coach

**Engineered specifically for Adithya (Product Support Engineer @ Dremio)**

StoryPulse is an evidence-based personal AI communication coach designed to help you become a clearer, more confident professional communicator, memorable technical storyteller, and engaging public speaker—without fake theatricality, without accent suppression, and without distracting live interruptions.

> 📖 **New here?** Read **[What StoryPulse Is & Why We Built It](docs/ABOUT.md)** for the full backstory and design philosophy, or jump to the **[Architecture & Operations Runbook](docs/ARCHITECTURE_RUNBOOK.md)** for system diagrams and ops details.

---

## Quick Start

### 1. Launch the Server
In your terminal, navigate to this directory and run:
```bash
python3 server.py
```
*(Or specify a custom port: `python3 server.py 8765`)*

### 2. Open in Your Browser
Open:
```
http://localhost:8765
```
*(Runs completely offline out-of-the-box using the built-in telemetry and NLP rules engine. Zero external API keys or pip dependencies required!)*

---

## Core Capabilities & Modules

### 1. 🎙️ Presentation Rehearsal
- **Pre-Flight Hardware Check**: Calibrates camera sensor and microphone acoustic levels before you speak.
- **Silent Coaching Cues**: During complete rehearsals, displays only subtle, distraction-free visual cues (*"Slow down"*, *"Pause"*, *"Finish the thought"*, *"Simplify"*, *"Give an example"*, *"Look toward the camera"*).
  - *Strict 18-second cooldown* prevents cue fatigue.
  - *Auto-suppressed* when you are performing in the optimal zone (125–145 WPM, stable posture, concise phrasing).
  - *Zero audible interruptions* during complete rehearsals.
- **Structured 14-Dimension Scorecard**: Pacing, filler words, vocal variation, technical explanation quality, message structure, transitions, camera engagement, visible posture stability, and actionable ending.
- **Top 3 Highest-Impact Improvements**: Delivered in strict evidence format (Observation, Exact Excerpt / Timestamp, Audience Impact, Concrete Correction, Immediate Drill, and Authentic Voice Rewrite).

### 2. 📖 Story Lab
- Evaluates the **6-Part Story Framework**: Hook, Context, Tension, Turn, Meaning, Callback.
- Evaluates concrete technical details (e.g. Apache Arrow, Iceberg, memory spills, jstacks, query profiles), stakes, contrast, and emotional movement.
- Identifies the *Strongest Moment* and *Where Attention May Drop*.
- Rewrites the story into an improved version preserving your authentic, direct voice.
- Assigns a focused 30-to-45-second practice drill.

### 3. 💬 Conversation Role-Play
- **9 Realistic Enterprise Support Scenarios**:
  1. *David Sterling (VP of Data Eng)*: Impatient 90-second executive briefing.
  2. *Sarah Chen (Senior Lakehouse DBA)*: OutOfMemory reflection refresh failure.
  3. *Mark Miller (Lead DevOps)*: Urgent push for an untested experimental configuration directly on production.
  4. *Karthik Raman (Staff Engineer)*: Challenging GC pause hypothesis vs Linux dmesg network socket reset logs.
  5. *Elena Rostova (BI Director)*: Non-technical ROI explanation of Apache Arrow in plain English.
  6. *Robert Vance (Chief Data Architect)*: Demanding 100% 5-second query latency SLA for 200 concurrent users.
  7. *Alex Morales (Customer Escalations)*: CTO escalation bridge strategy.
  8. *Tech Summit Attendee*: Iceberg reflection overhead trade-offs.
  9. *Priya Sen (VP Infra)*: Disk I/O spill follow-up question.
- Evaluates whether you led with the conclusion (BLUF), answered the actual question, asked clarifying questions, separated facts from assumptions, and managed disagreement calmly.
- **Interruption Mode**: Keeps silent by default; can be toggled ON for high-pressure drill practice.
- **Speech Synthesis (TTS)**: Realistic audio turn-taking with browser speech synthesis.

### 4. 💡 Wit Lab
- Cultivates natural, spontaneous conversational wit through 9 archetypes: *Observation*, *Contrast*, *Understatement*, *Exaggeration*, *Unexpected Analogy*, *Callbacks*, *Rule of Three*, *Light Self-Awareness*, and *Reframing Tension*.
- For any statement or technical frustration, generates:
  1. **Tier 1: Safe Professional Version**
  2. **Tier 2: Lightly Witty Version**
  3. **Tier 3: Bolder Version**
  4. *Breakdown of why each version works*
  5. *Contextual guardrail / advisory* (flags active P1 outages, SLAs, or inappropriate situations).
- **Safety Engine**: Strictly forbids and flags humor that mocks customer knowledge, individuals, or protected characteristics.

### 5. ⚡ Deliberate Practice & Attempt 1 vs Attempt 2 Comparison
- Takes any assigned drill and lets you record Attempt 2 immediately.
- Computes direct side-by-side delta metrics:
  - WPM trajectory towards 135 WPM optimal technical cadence.
  - Filler reduction percentage.
  - Run-on sentence reduction.
  - Specific observable behavioral breakthroughs.

### 6. 📈 Baseline & Progress Tracking
- SQLite persistence tracks your long-term communication trajectory across sessions.
- Measures improvement against your **own baseline**—never an artificial or generic speaker.

---

## Architecture

```
speechcoach/
├── .github/workflows/
│   ├── ci.yml                     # Automated Python compile & unittest CI on push/PR
│   └── deploy-pages.yml           # Auto-deploy ./public to GitHub Pages
├── docs/
│   ├── ABOUT.md                   # What StoryPulse is, why we built it & design principles
│   └── ARCHITECTURE_RUNBOOK.md    # Architecture diagrams, ops runbook & troubleshooting
├── tests/
│   ├── __init__.py
│   ├── test_engine.py             # Unit tests for NLP telemetry, Story Lab, Wit Lab & Role-play
│   └── test_handler.py            # Integration tests for HTTP API endpoints
├── public/                        # Distraction-free single-page web app
│   ├── index.html                 # Clean layout, dark/light themes, live HUD
│   ├── css/app.css                # High-contrast, focused design
│   └── js/
│       ├── app.js                 # App coordinator & navigation
│       ├── audio.js               # Web Audio API pause & silence detector
│       ├── vision.js              # HTML5 Canvas posture stability & lens engagement tracker
│       ├── speech.js              # Speech recognition coordinator
│       ├── presentation.js        # Presentation Rehearsal with silent visual cues
│       ├── story_lab.js           # 6-Part Story Lab framework
│       ├── roleplay.js            # 9 realistic enterprise support personas
│       ├── wit_lab.js             # 9 conversational wit archetypes & safety guardrails
│       ├── drills.js              # Deliberate practice & Attempt 1 vs 2 comparison
│       └── history.js             # Personal baseline analytics
├── server.py                      # Stdlib HTTP & REST API server (SQLite backend, zero pip deps)
├── deploy_netlify.py              # Zero-dependency Netlify REST API deployer
├── netlify.toml                   # Netlify SPA routing & media permissions config
├── config.example.json            # API key template (copy to config.json locally)
└── storypulse.db                  # Local SQLite database (gitignored)
```

For deep-dive system diagrams, API endpoints, and operations troubleshooting, see the [Architecture & Operations Runbook](docs/ARCHITECTURE_RUNBOOK.md).

---

## Verification
Run all automated tests anytime:
```bash
python3 -m unittest discover -s tests -v
```

---

## Deployment Options

### 🌐 Deploy to Netlify
1. **Option A: Continuous Deployment via GitHub (Recommended)**
   - Push this repository to your GitHub account.
   - Go to [app.netlify.com](https://app.netlify.com), select **"Add new site"** -> **"Import an existing project"** -> **"GitHub"**.
   - Select `storypulse`. Netlify reads the included `netlify.toml` file automatically.
   - Click **Deploy**! Every future `git push` will deploy automatically.

2. **Option B: Netlify Drop (Instant 10-Second Drag & Drop)**
   - Open [app.netlify.com/drop](https://app.netlify.com/drop).
   - Drag and drop the `public` folder directly onto the page to get an instant live HTTPS link!

### 🐙 Deploy to GitHub Pages
- Push this repo to GitHub.
- In your repository settings: **Settings** -> **Pages** -> Source: **GitHub Actions**.
- The included `.github/workflows/deploy-pages.yml` will automatically build and publish your site!

