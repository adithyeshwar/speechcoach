# About StoryPulse — What It Is & Why We Built It

**Built for:** Technical Professionals, Support Engineers & Public Speakers  
**Live App:** [storypulse-adithya.netlify.app](https://storypulse-adithya.netlify.app)  
**Repository:** [github.com/adithyeshwar/speechcoach](https://github.com/adithyeshwar/speechcoach)

---

## 1. What Is StoryPulse?

**StoryPulse** is an evidence-based personal AI communication, presentation, and storytelling coach.

It is **not** another transcription pad, grammar corrector, or generic "how to sound like a scripted salesperson" app. It is a deliberate-practice studio designed to turn real technical work—outage postmortems, executive updates, customer escalations, architecture walkthroughs, and conference talks—into clear, calm, memorable spoken communication.

Every coaching note inside StoryPulse is anchored to observable evidence from what you actually said and how you delivered it:
- **Speaking cadence** (Words Per Minute vs. the `125–145 WPM` sweet spot for technical explanations)
- **Filler density** (`um`, `uh`, `basically`, `actually`, `like`, `you know`) and pause timing (`> 3.0s` hesitation pauses vs. deliberate pauses)
- **Sentence clarity** (average sentence length, run-on detection `> 32` words, readability score)
- **Technical grounding & analogies** (concrete system terms like `Dremio`, `Iceberg`, `Apache Arrow`, `reflection`, `jstack`, `heap` paired with relatable analogies)
- **Narrative & executive structure** (BLUF — Bottom Line Up Front, plus the 6-part story arc)
- **Camera presence & posture stability** (analyzed locally in browser canvas memory without uploading video frames)

---

## 2. Why We Built It

### The Real-World Gap
For **technical and customer-facing engineers**, communication is rarely a prepared keynote in a quiet room. High-stakes moments happen fast:
- A VP of Data Engineering joins a call with **90 seconds** before briefing the CFO and asks *"Is the cluster up, yes or no?"*
- A frustrated Lakehouse DBA blames a product bug for an `OutOfMemory` reflection failure and demands proof.
- A DevOps lead pushes you to green-light an untested production config toggle during a P1 incident.
- A non-technical Director of BI asks what Apache Arrow actually does for the business without wanting to hear about memory buffers.
- A Principal Architect in a conference Q&A challenges your trade-off assumptions on streaming Iceberg refreshes.

Existing speaking and AI tools fail engineers in four ways:
1. **They optimize for accent removal instead of clarity:** StoryPulse respects a natural **Indian English cadence** completely—it optimizes for intelligibility, pacing, pauses, and confidence, never accent erasure.
2. **They give vague praise or generic criticism:** Telling someone *"be more engaging"* doesn't help on a live customer bridge. StoryPulse gives exact observations, transcript evidence, audience impact, and a concrete correction.
3. **They interrupt full thoughts or flood the screen:** During a complete rehearsal, noisy popups ruin flow. StoryPulse keeps live coaching silent and minimal, saving deep analysis for after you finish.
4. **They rewrite everything into robotic corporate jargon:** StoryPulse preserves your natural, direct engineering voice.

---

## 3. Core Design Principles

1. **Fluency before perfection** — Build momentum and clear thinking before polishing every word.
2. **Never interrupt a complete performance** — Live coaching cues stay silent and subtle; detailed diagnostics wait until you finish.
3. **Evidence over opinion** — Every critique cites transcript excerpts, timestamps, WPM, or measurable telemetry.
4. **No fake psychological guesses** — Telemetry reports observable signals (sway, center-frame presence, RMS silence), never fabricated mind-reading.
5. **Simplicity beats buzzwords** — Concrete numbers and plain analogies score higher than dense jargon.
6. **Wit must serve the message** — Humor is never forced, never punches down, and is explicitly flagged as inappropriate during active P1 outages or SLA crises.
7. **Progress against *your* baseline** — SQLite tracking measures improvement against your own historical averages (`storypulse.db`), not an artificial idealized speaker.

---

## 4. How the Modules Work Together

| Module | What Problem It Targets | How You Practice |
| :--- | :--- | :--- |
| **Presentation Rehearsal (ORATOR HUD)** | Rambling openings, rushing through dense technical details, losing camera focus | Rehearse live with mic + webcam, receive silent stage cues, and review a 14-dimension diagnostic scorecard |
| **Story Lab** | Technical postmortems that sound like dry log dumps instead of memorable stories | Practice with the **Hook → Context → Tension → Turn → Meaning → Callback** framework and pinpoint where attention drops |
| **Conversation Role-Play** | Freezing or over-explaining on tough customer & leadership calls | Spar with **9 realistic Dremio-context personas** (impatient VPs, skeptical Staff Engineers, angry DBAs) scored on BLUF & calm de-escalation |
| **Wit Lab** | Sounding stiff on one hand or accidentally risky on customer calls on the other | Convert tense technical observations into **Safe Professional**, **Lightly Witty**, and **Bolder** options with safety guardrails |
| **Deliberate Practice & Retry Loop** | Reading feedback without actually changing speaking habits | Take the #1 problem from a session, run an immediate **Attempt 2** drill, and compare exact WPM, filler %, and run-on deltas |

---

## 5. Related Documentation

- **[README.md](../README.md)** — Quick start, feature list, and deployment options
- **[docs/ARCHITECTURE_RUNBOOK.md](ARCHITECTURE_RUNBOOK.md)** — System architecture diagram, API endpoints, configuration reference, and operations troubleshooting
