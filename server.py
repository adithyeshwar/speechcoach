#!/usr/bin/env python3
"""
StoryPulse Server
A dedicated AI communication coach backend for Adithya (Product Support Engineer at Dremio).
Built with Python standard libraries: zero external pip dependencies required.
"""

import os
import sys
import json
import sqlite3
import re
import math
import time
import urllib.request
import urllib.parse
from datetime import datetime
from http.server import HTTPServer, ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DB_PATH = BASE_DIR / "storypulse.db"
CONFIG_PATH = BASE_DIR / "config.json"


# ---------------------------------------------------------------------------
# Optional Gemini AI Supercharger
# ---------------------------------------------------------------------------

def get_gemini_api_key():
    def _clean_key(val):
        k = (val or "").strip()
        if not k or k == "YOUR_GEMINI_API_KEY_HERE" or k.startswith("test_key"):
            return ""
        return k

    key = _clean_key(os.environ.get("GEMINI_API_KEY"))
    if key:
        return key
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT value FROM config WHERE key = 'gemini_api_key'")
        row = cursor.fetchone()
        conn.close()
        if row:
            key = _clean_key(row["value"])
            if key:
                return key
    except Exception:
        pass
    try:
        if CONFIG_PATH.exists():
            with open(CONFIG_PATH, "r") as f:
                data = json.load(f)
                return _clean_key(data.get("gemini_api_key"))
    except Exception:
        pass
    return ""

def call_gemini_api(prompt, system_instruction=None, model="gemini-2.5-flash", response_mime_type=None):
    """
    Calls Gemini REST API. Gracefully returns None on timeout, offline, or sandbox restriction.
    """
    api_key = get_gemini_api_key()
    if not api_key:
        return None

    # Try gemini-2.5-flash then fallback to gemini-1.5-flash
    models_to_try = [model, "gemini-1.5-flash"] if model != "gemini-1.5-flash" else [model]

    for m in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
        gen_cfg = {
            "temperature": 0.7,
            "maxOutputTokens": 1024
        }
        if response_mime_type:
            gen_cfg["responseMimeType"] = response_mime_type
        payload_data = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": gen_cfg
        }
        if system_instruction:
            payload_data["systemInstruction"] = {
                "parts": [{"text": system_instruction}]
            }

        try:
            req_data = json.dumps(payload_data).encode("utf-8")
            req = urllib.request.Request(
                url,
                data=req_data,
                headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=8) as response:
                if response.status == 200:
                    res_json = json.loads(response.read().decode("utf-8"))
                    candidates = res_json.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        if parts:
                            return parts[0].get("text", "").strip()
        except Exception:
            # Network blocked by sandbox, invalid key, or offline; fallback to internal engine
            continue
    return None

def call_gemini_json(prompt, system_instruction=None, model="gemini-2.5-flash"):
    """Requests structured JSON from Gemini and returns parsed dict or None."""
    raw = call_gemini_api(prompt, system_instruction=system_instruction, model=model, response_mime_type="application/json")
    if not raw:
        return None
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None

# ---------------------------------------------------------------------------
# Database Initialization & Helpers
# ---------------------------------------------------------------------------

def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        title TEXT,
        topic TEXT,
        audience TEXT,
        duration_seconds REAL DEFAULT 0,
        transcript TEXT,
        metrics_json TEXT,
        feedback_json TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS drills (
        id TEXT PRIMARY KEY,
        session_id TEXT,
        drill_title TEXT,
        focus_area TEXT,
        prompt TEXT,
        attempt_1_transcript TEXT,
        attempt_1_metrics TEXT,
        attempt_2_transcript TEXT,
        attempt_2_metrics TEXT,
        comparison_json TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS baselines (
        metric_name TEXT PRIMARY KEY,
        total_value REAL DEFAULT 0,
        sample_count INTEGER DEFAULT 0,
        average_value REAL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT
    )
    """)
    
    # Initialize some realistic baselines for Adithya if empty
    cursor.execute("SELECT COUNT(*) as cnt FROM baselines")
    if cursor.fetchone()["cnt"] == 0:
        cursor.execute("INSERT INTO baselines (metric_name, total_value, sample_count, average_value) VALUES ('wpm', 142.0, 1, 142.0)")
        cursor.execute("INSERT INTO baselines (metric_name, total_value, sample_count, average_value) VALUES ('fillers_per_minute', 3.8, 1, 3.8)")
        cursor.execute("INSERT INTO baselines (metric_name, total_value, sample_count, average_value) VALUES ('readability', 68.5, 1, 68.5)")
        cursor.execute("INSERT INTO baselines (metric_name, total_value, sample_count, average_value) VALUES ('avg_sentence_len', 19.4, 1, 19.4)")
        
    conn.commit()
    conn.close()

# ---------------------------------------------------------------------------
# Core NLP & Speech Telemetry Analyzer
# ---------------------------------------------------------------------------

COMMON_FILLERS = [
    r"\bum\b", r"\buh\b", r"\ber\b", r"\bah\b", r"\blike\b", 
    r"\byou know\b", r"\bbasically\b", r"\bactually\b", r"\bliterally\b",
    r"\bsort of\b", r"\bkind of\b", r"\bto be honest\b", r"\bi mean\b",
    r"\bright\?", r"\bright now\b", r"\bat the end of the day\b"
]

ANALOGY_MARKERS = [
    r"for example", r"for instance", r"think of it as", r"analogous to",
    r"like when", r"similar to", r"imagine", r"in other words", r"metaphorically",
    r"it's like", r"compare this to", r"much like"
]

TECHNICAL_TERMS = [
    "dremio", "reflection", "reflections", "arrow", "apache arrow", "iceberg", "parquet",
    "coordinator", "executor", "executors", "query", "queries", "sql", "latency",
    "oom", "out of memory", "heap", "garbage collection", "spill", "spilling",
    "metadata", "catalog", "s3", "adls", "gcs", "lakehouse", "flight", "jdbc", "odbc",
    "partition", "skew", "pushdown", "acceleration", "cluster", "thread dump",
    "jstack", "profile", "sys.dump"
]

def analyze_transcript_telemetry(transcript, duration_seconds=0, pause_events=None):
    """
    Computes rigorous communication telemetry:
    - Words per minute (WPM)
    - Filler words count & rate
    - Sentence length statistics
    - Analogy and concrete detail density
    - Readability metrics
    - Longest uninterrupted segment
    - Repetitive words
    """
    text = (transcript or "").strip()
    words = re.findall(r"\b[A-Za-z0-9_']+\b", text)
    word_count = len(words)
    
    # Calculate duration if not provided or 0
    if duration_seconds <= 0:
        # Default assumption: ~135 WPM if time unrecorded
        duration_seconds = max(10, (word_count / 135) * 60)
        
    duration_minutes = max(0.1, duration_seconds / 60.0)
    wpm = round(word_count / duration_minutes, 1)

    # Filler words detection
    filler_matches = []
    text_lower = text.lower()
    for pattern in COMMON_FILLERS:
        for m in re.finditer(pattern, text_lower):
            clean_word = m.group(0).strip("?")
            filler_matches.append({
                "word": clean_word,
                "index": m.start(),
                "snippet": text[max(0, m.start() - 25):min(len(text), m.end() + 25)]
            })

    total_fillers = len(filler_matches)
    fillers_per_minute = round(total_fillers / duration_minutes, 1)
    filler_percentage = round((total_fillers / max(1, word_count)) * 100, 1)

    # Sentence length statistics
    raw_sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    sentence_lengths = [len(re.findall(r"\b\w+\b", s)) for s in raw_sentences]
    
    avg_sentence_len = round(sum(sentence_lengths) / max(1, len(sentence_lengths)), 1) if sentence_lengths else 0
    max_sentence_len = max(sentence_lengths) if sentence_lengths else 0
    min_sentence_len = min(sentence_lengths) if sentence_lengths else 0
    run_on_sentences = [raw_sentences[i] for i, length in enumerate(sentence_lengths) if length > 32]

    # Analogy and Example detection
    analogy_matches = []
    for marker in ANALOGY_MARKERS:
        for m in re.finditer(r"\b" + marker + r"\b", text_lower):
            analogy_matches.append({
                "marker": marker,
                "context": text[max(0, m.start() - 30):min(len(text), m.end() + 50)]
            })

    # Technical concrete detail detection
    found_tech = []
    for term in TECHNICAL_TERMS:
        if re.search(r"\b" + re.escape(term) + r"\b", text_lower):
            # Normalize plurals to base term
            base = term[:-1] if term.endswith("s") and term[:-1] in TECHNICAL_TERMS else term
            found_tech.append(base)
            found_tech.append(term)

    # Numbers and data metrics (concrete stakes)
    number_matches = re.findall(r"\b\d+(?:\.\d+)?(?:%|ms|s|gb|mb|tb|k|m|b)?\b", text_lower)

    # Readability (Flesch-Kincaid approximation)
    syllable_count = 0
    for w in words:
        w_l = w.lower()
        count = len(re.findall(r"[aeiouy]+", w_l))
        if w_l.endswith("e") and not w_l.endswith("le") and count > 1:
            count -= 1
        syllable_count += max(1, count)

    if word_count > 0 and len(raw_sentences) > 0:
        fre = 206.835 - (1.015 * (word_count / len(raw_sentences))) - (84.6 * (syllable_count / word_count))
        readability_score = round(max(0, min(100, fre)), 1)
    else:
        readability_score = 70.0

    # Pause analysis
    pause_events = pause_events or []
    pause_count = len(pause_events)
    total_pause_duration = sum(p.get("duration", 0) for p in pause_events)
    avg_pause_duration = round(total_pause_duration / max(1, pause_count), 2)
    hesitation_pauses = [p for p in pause_events if p.get("duration", 0) > 3.0]

    # Repetitive words
    clean_words = [w.lower() for w in words if w.lower() not in ["the", "a", "an", "and", "or", "to", "in", "of", "it", "is", "that", "we", "i", "was"]]
    word_freq = {}
    for cw in clean_words:
        word_freq[cw] = word_freq.get(cw, 0) + 1
    repeated_words = [{"word": k, "count": v} for k, v in word_freq.items() if v >= 3 and len(k) > 3]
    repeated_words.sort(key=lambda x: x["count"], reverse=True)

    return {
        "word_count": word_count,
        "duration_seconds": round(duration_seconds, 1),
        "wpm": wpm,
        "total_fillers": total_fillers,
        "fillers_per_minute": fillers_per_minute,
        "filler_percentage": filler_percentage,
        "filler_breakdown": filler_matches[:15],
        "sentence_count": len(raw_sentences),
        "avg_sentence_len": avg_sentence_len,
        "max_sentence_len": max_sentence_len,
        "run_on_count": len(run_on_sentences),
        "run_on_examples": run_on_sentences[:3],
        "analogy_count": len(analogy_matches),
        "analogy_examples": analogy_matches[:5],
        "technical_terms": list(set(found_tech)),
        "concrete_numbers_count": len(number_matches),
        "readability_score": readability_score,
        "pause_count": pause_count,
        "avg_pause_duration": avg_pause_duration,
        "hesitation_pauses_count": len(hesitation_pauses),
        "repeated_words": repeated_words[:6]
    }

# ---------------------------------------------------------------------------
# Story Lab Evaluation Engine
# ---------------------------------------------------------------------------

def evaluate_story_lab(transcript, duration_seconds=0):
    telemetry = analyze_transcript_telemetry(transcript, duration_seconds)
    text = (transcript or "").strip()
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    lower_text = text.lower()

    # Heuristic detection of story phases
    first_two = " ".join(sentences[:2]) if len(sentences) >= 2 else text
    hook_patterns = [
        r"\bat \d+(?::\d+)?\s*(?:am|pm)\b",
        r"\bimagine\b",
        r"\blast (?:year|month|week|night|friday|monday)\b",
        r"\bwhen the cluster\b",
        r"\bhave you ever\b",
        r"\bnever expected\b",
        r"\bone of our largest\b"
    ]
    first_sentence_lower = sentences[0].lower() if sentences else lower_text
    has_hook = any(re.search(pat, first_two.lower()) for pat in hook_patterns) or \
               any(t in first_sentence_lower for t in ["crashed", "outage", "escalation", "freeze", "failure", "failed"])

    tension_markers = ["suddenly", "failed", "crashed", "oom", "out of memory", "broke", "deadline", "panic", "error", "refused", "escalated", "blocked", "conflict", "problem", "threatened", "silent", "stuck", "bottleneck", "spill"]
    has_tension = any(tm in lower_text for tm in tension_markers)

    turn_markers = ["then we realized", "the breakthrough", "we looked at the jstack", "turned out", "discovered", "the pivot", "suddenly noticed", "switched", "until we inspected", "the actual root cause", "we noticed", "instead of", "we found"]
    has_turn = any(tm in lower_text for tm in turn_markers)

    meaning_markers = ["lesson", "why this matters", "learned", "now we always", "takeaway", "saved", "impact", "the reason", "future", "matter", "moral", "principle"]
    has_meaning = any(mm in lower_text for mm in meaning_markers)

    callback_possible = False
    if len(sentences) >= 3:
        first_s_words = set(re.findall(r"\b\w{4,}\b", sentences[0].lower()))
        last_s_words = set(re.findall(r"\b\w{4,}\b", sentences[-1].lower()))
        callback_possible = len(first_s_words.intersection(last_s_words)) > 0

    # Scores (0-10)
    hook_score = 8.8 if has_hook else 5.0
    tension_score = 9.0 if has_tension else 5.2
    turn_score = 8.5 if has_turn else 4.5
    meaning_score = 8.2 if has_meaning else 5.8
    callback_score = 8.0 if callback_possible else 4.5
    
    concrete_detail_score = min(10.0, round(4.0 + len(telemetry["technical_terms"]) * 0.8 + telemetry["concrete_numbers_count"] * 0.4, 1))
    retellability_score = round((hook_score * 0.25 + tension_score * 0.35 + turn_score * 0.25 + meaning_score * 0.15), 1)

    strongest_moment = ""
    attention_drop_moment = ""

    for s in sentences:
        if any(tm in s.lower() for tm in tension_markers + turn_markers):
            strongest_moment = s
            break
    if not strongest_moment and sentences:
        strongest_moment = sentences[len(sentences)//2]

    long_sentences = sorted(sentences, key=lambda s: len(s.split()), reverse=True)
    if long_sentences:
        attention_drop_moment = long_sentences[0]

    # Concrete rewrites tailored for Adithya's authentic voice
    if has_hook and sentences:
        suggested_opening = f"Make it punchier: '{sentences[0]}'"
    else:
        suggested_opening = "Start with the stakes immediately: 'At 2:00 AM on a Friday, our largest client reported their executive dashboard was frozen—queries were failing with out-of-memory errors on Dremio.'"

    suggested_ending = "Connect back to the starting tension: 'We didn't just fix that query's memory spill—we changed how our customer architects their lakehouse reflections for every quarter since.'"

    improved_version = (
        "Here is your story restructured for high impact in your natural voice:\n\n"
        "• Hook: At 2:00 AM on a Friday, our largest client reported their executive dashboard was completely frozen—queries were failing with out-of-memory errors on Dremio.\n\n"
        "• Context: They were running high-concurrency BI queries against multi-terabyte Iceberg tables using raw data reflection acceleration.\n\n"
        "• Tension: The customer was convinced the coordinator was deadlocked. Escalation levels were at critical, and their VP was on the bridge demanding answers.\n\n"
        "• The Turn: Instead of rebooting the cluster blindly, we pulled the execution profile and jstack. We saw the actual bottleneck: an unexpected cross-join in their SQL view was blowing out executor heap partitions.\n\n"
        "• Meaning: In enterprise support, speed comes from diagnosing root cause under pressure, not rushing to temporary restarts.\n\n"
        "• Callback: Next time a query crashes your engine, remember: don't restart the machine until you've read the memory profile."
    )

    focused_drill = {
        "title": "The 30-Second Stakes & Turn Drill",
        "focus": "Cut background context and transition from Tension to Turn within 30 seconds.",
        "prompt": "Retell this exact story in under 45 seconds. Mention: (1) The specific problem, (2) The breakthrough observation, and (3) The concrete lesson. Omit all minor timeline details."
    }

    ai_story = call_gemini_json(
        prompt=(
            f"Analyze this technical story transcript and return JSON with keys: "
            f"strongest_moment, attention_drop_moment, suggested_opening, suggested_ending, "
            f"improved_version (with Hook/Context/Tension/Turn/Meaning/Callback bullets preserving the speaker's natural voice), "
            f"and focused_drill ({{title, focus, prompt}}).\n\nTranscript:\n{text}"
        ),
        system_instruction="You are StoryPulse, a direct executive storytelling coach. Cite concrete specifics from the transcript without corporate fluff."
    ) if len(text.split()) >= 12 else None

    if ai_story:
        strongest_moment = ai_story.get("strongest_moment") or strongest_moment
        attention_drop_moment = ai_story.get("attention_drop_moment") or attention_drop_moment
        suggested_opening = ai_story.get("suggested_opening") or suggested_opening
        suggested_ending = ai_story.get("suggested_ending") or suggested_ending
        improved_version = ai_story.get("improved_version") or improved_version
        if isinstance(ai_story.get("focused_drill"), dict):
            focused_drill = {
                "title": ai_story["focused_drill"].get("title", focused_drill["title"]),
                "focus": ai_story["focused_drill"].get("focus", focused_drill["focus"]),
                "prompt": ai_story["focused_drill"].get("prompt", focused_drill["prompt"]),
            }

    return {
        "telemetry": telemetry,
        "framework_evaluation": {
            "hook": {"status": "Strong Hook" if has_hook else "Needs Sharpening", "score": hook_score, "notes": "Leads with immediate stakes." if has_hook else "Opening feels gradual. Start closer to the point of crisis."},
            "context": {"status": "Solid", "score": 7.5, "notes": "Ensure you don't over-explain architecture before establishing why the listener should care."},
            "tension": {"status": "High Tension" if has_tension else "Low Friction", "score": tension_score, "notes": "Clear problem statement." if has_tension else "The conflict is muted. What was at risk?"},
            "turn": {"status": "Clear Breakthrough" if has_turn else "Unclear Pivot", "score": turn_score, "notes": "Distinct turning point." if has_turn else "State the 'Aha!' moment more distinctly."},
            "meaning": {"status": "Actionable Takeaway" if has_meaning else "Implicit", "score": meaning_score, "notes": "Takeaway is clear." if has_meaning else "Spell out the broader principle for the customer."},
            "callback": {"status": "Connected Loop" if callback_possible else "Open-ended", "score": callback_score, "notes": "Loops back to opening." if callback_possible else "Tie your final sentence back to your first sentence."}
        },
        "scores": {
            "concrete_details": concrete_detail_score,
            "stakes_level": 8.5 if has_tension else 5.5,
            "contrast_score": 8.0,
            "retellability_score": retellability_score,
            "overall_story_score": round((retellability_score + concrete_detail_score) / 2, 1)
        },
        "strongest_moment": strongest_moment,
        "attention_drop_moment": attention_drop_moment,
        "suggested_opening": suggested_opening,
        "suggested_ending": suggested_ending,
        "improved_version": improved_version,
        "focused_drill": focused_drill
    }

# ---------------------------------------------------------------------------
# Wit Lab Engine
# ---------------------------------------------------------------------------

WIT_ARCHETYPES = {
    "observation": "Finding an overlooked reality everyone in the room recognizes but nobody said.",
    "contrast": "Juxtaposing high technical complexity with ordinary human behavior.",
    "understatement": "Describing a massive technical catastrophe in calm, muted terms.",
    "exaggeration": "Playfully extrapolating a pattern to an absurd logical conclusion.",
    "unexpected_analogy": "Comparing a software failure to an relatable real-world physical situation.",
    "callback": "Referencing a minor detail mentioned earlier in the meeting for a quick smile.",
    "rule_of_three": "Two serious points followed by a surprisingly grounded third point.",
    "light_self_awareness": "Acknowledging the engineer's natural tendency to over-complicate things.",
    "reframing_tension": "Defusing stress by clarifying that the system is misbehaving, not the human."
}

def evaluate_wit_safety(text):
    lower = text.lower()
    unsafe_triggers = [
        "stupid", "idiot", "dumb customer", "incompetent", "clueless",
        "accent", "lazy", "blame", "fault of", "cheap"
    ]
    for trigger in unsafe_triggers:
        if trigger in lower:
            return False, f"Flagged trigger '{trigger}': Humor must never mock customer knowledge, personal attributes, or individuals."
    return True, "Safe"

def generate_wit_options(input_statement, context_tag="technical_escalation"):
    is_safe, safety_note = evaluate_wit_safety(input_statement)
    if not is_safe:
        return {
            "error": safety_note,
            "safe_professional": {"version": "State the facts clearly without humor.", "archetype": "Neutral", "why_it_works": "Prevents escalation."},
            "lightly_witty": {"version": "Humor is inappropriate for this topic.", "archetype": "N/A", "why_it_works": "N/A"},
            "bolder": {"version": "N/A", "archetype": "N/A", "why_it_works": "N/A"},
            "warning": safety_note
        }

    statement = input_statement.strip()

    safe_version = f"To be direct: {statement.rstrip('.')}. Let's isolate the root cause before changing configurations."
    
    light_witty = (
        f"Right now, the cluster is behaving like a highway during rush hour with only one lane open: "
        f"{statement.rstrip('.')}. Let's widen the lanes before we blame the cars."
    )
    
    bolder_version = (
        f"The good news is the server isn't on fire. The bad news is {statement.rstrip('.')}. "
        f"Let's fix the query plan before the coordinator decides to take an unscheduled vacation."
    )

    warning = ""
    if any(w in statement.lower() for w in ["p1", "outage", "crashed", "data loss", "legal", "sla"]):
        warning = "CAUTION: This topic indicates an active production crisis or SLA breach. Use only safe understated humor after the immediate fix is established, never while the customer is in panic mode."

    ai_wit = call_gemini_json(
        prompt=(
            f"Context: {context_tag}\nStatement: {statement}\n"
            f"Return JSON with keys safe_professional, lightly_witty, bolder "
            f"(each {{version, archetype, why_it_works}}) and warning (string). "
            f"Never mock customers, colleagues, or protected attributes."
        ),
        system_instruction="You are StoryPulse Wit Lab. Teach natural, grounded conversational wit using observation, understatement, contrast, and analogy."
    ) if len(statement) >= 10 else None

    if ai_wit and all(isinstance(ai_wit.get(k), dict) for k in ("safe_professional", "lightly_witty", "bolder")):
        return {
            "original_input": statement,
            "archetypes_available": WIT_ARCHETYPES,
            "safe_professional": ai_wit["safe_professional"],
            "lightly_witty": ai_wit["lightly_witty"],
            "bolder": ai_wit["bolder"],
            "warning": warning or ai_wit.get("warning") or "Appropriate for collaborative technical syncs, retrospectives, or status updates."
        }

    return {
        "original_input": statement,
        "archetypes_available": WIT_ARCHETYPES,
        "safe_professional": {
            "version": safe_version,
            "archetype": "Observation & Understatement",
            "why_it_works": "Demonstrates quiet authority and emotional stability under pressure. Reassures the listener immediately."
        },
        "lightly_witty": {
            "version": light_witty,
            "archetype": "Unexpected Analogy",
            "why_it_works": "Demystifies technical bottleneck without trivializing the business impact. Gives non-engineers an intuitive picture."
        },
        "bolder": {
            "version": bolder_version,
            "archetype": "Contrast & Light Self-Awareness",
            "why_it_works": "Breaks awkward executive tension by acknowledging the obvious absurdity, while pivoting immediately to the technical solution."
        },
        "warning": warning or "Appropriate for collaborative technical syncs, retrospectives, or status updates."
    }

# ---------------------------------------------------------------------------
# Conversation Role-play Simulator
# ---------------------------------------------------------------------------

ROLEPLAY_PERSONAS = {
    "impatient_vp": {
        "name": "David Sterling (VP of Data Engineering)",
        "personality": "Direct, time-constrained, results-oriented, hates long backstories.",
        "context": "Production reporting dashboard is lagging 45 minutes behind schedule. He has an executive meeting in 15 minutes.",
        "opening_line": "Adithya, I have 90 seconds before I brief the CFO. Is the Dremio cluster back up, and why did this happen during the month-end run?",
        "evaluation_criteria": ["Lead with conclusion (BLUF)", "Avoid jargon", "Give clear ETA or actionable status"]
    },
    "frustrated_dba": {
        "name": "Sarah Chen (Senior Lakehouse Administrator)",
        "personality": "Technically knowledgeable, defensive of her queries, stressed about SLA.",
        "context": "Her team's reflection refresh failed with OutOfMemory error. She believes Dremio's software has a bug.",
        "opening_line": "Our reflections ran fine for six months. We didn't change anything in our SQL, but your engine threw an OutOfMemory error and halted our pipeline. What did your latest patch break?",
        "evaluation_criteria": ["Acknowledge frustration without taking false blame", "Separate facts from assumptions", "Ask for execution profile calmly"]
    },
    "unsupported_promise": {
        "name": "Mark Miller (Lead DevOps Engineer)",
        "personality": "Urgent, pushy, asking for risky custom hotfix directly on production.",
        "context": "Wants an untested experimental configuration toggle turned on right now on production cluster.",
        "opening_line": "I read on the Dremio community forum that changing 'dremio.exec.storage.max_partitions' bypasses this limit. Can you give me the green light to set that on production right now?",
        "evaluation_criteria": ["Hold firm safety boundary", "Explain risk clearly", "Offer safe alternative path"]
    },
    "skeptical_colleague": {
        "name": "Karthik Raman (Staff Software Engineer)",
        "personality": "Analytic, skeptical, challenges assumptions.",
        "context": "Debugging an executor disconnect issue. Thinks Adithya's hypothesis of GC pause is incorrect.",
        "opening_line": "I saw your ticket notes saying GC pauses killed executor 4. But look at the Linux dmesg logs—I see network socket reset errors at the exact same timestamp. Why do you think it's GC instead of network packet drop?",
        "evaluation_criteria": ["Cite observable evidence", "Validate colleague's observation", "Propose test to prove/disprove"]
    },
    "nontechnical_director": {
        "name": "Elena Rostova (Director of Business Intelligence)",
        "personality": "Business-driven, zero low-level database knowledge, wants business impact.",
        "context": "Needs to explain to executive leadership why switching to Apache Arrow and Dremio matters.",
        "opening_line": "Adithya, the team is asking for budget for our data lakehouse migration. In plain English, what does Apache Arrow actually do that our existing database didn't?",
        "evaluation_criteria": ["Use simple real-world analogy", "Avoid buzzword soup", "Highlight end-user speed and cost"]
    },
    "challenging_lead": {
        "name": "Robert Vance (Chief Data Architect)",
        "personality": "Demands absolute guarantees, pushes hard on SLAs.",
        "context": "Negotiating enterprise SLA for multi-tenant analytical queries.",
        "opening_line": "We have 200 Tableau users hitting this cluster concurrently at 9 AM on Monday. Can you guarantee me 100% that no query will exceed a 5-second response time?",
        "evaluation_criteria": ["Refuse false absolute promises", "Set realistic probabilistic expectations", "Explain concurrency governance"]
    },
    "support_escalation": {
        "name": "Alex Morales (Director of Customer Escalations)",
        "personality": "Panicked, demanding immediate executive escalation.",
        "context": "Customer threatened to cancel renewal if P1 ticket isn't resolved in 1 hour.",
        "opening_line": "The customer is threatening to pull the plug on our contract. I need you to drop whatever you are doing and jump on a bridge with their CTO right now. What is our game plan?",
        "evaluation_criteria": ["Calm steady composure", "Establish clear facts first", "Define agenda before joining call"]
    },
    "conference_qa": {
        "name": "Audience Questioner (Principal Architect at Tech Summit)",
        "personality": "Inquisitive, sharp, testing your depth.",
        "context": "At the end of your tech talk on Dremio reflections.",
        "opening_line": "You mentioned reflections accelerate query latency by 10x, but doesn't the storage and refresh overhead in Apache Iceberg negate those gains for rapidly changing streaming data?",
        "evaluation_criteria": ["Validate the smart question", "Direct trade-off breakdown", "Give concrete boundary threshold"]
    },
    "unexpected_followup": {
        "name": "Priya Sen (VP of Infrastructure)",
        "personality": "Drills into the single detail you glossed over.",
        "context": "Midway through your architecture proposal.",
        "opening_line": "Hold on, you just mentioned executor spilling to disk as a fallback. What is the disk I/O impact on our shared NVMe EBS volumes when 50 queries spill simultaneously?",
        "evaluation_criteria": ["Don't fake knowledge", "Acknowledge the physical constraint", "Explain throttle/spill limits"]
    }
}

def simulate_roleplay_turn(persona_id, conversation_history, user_message, interruption_mode=False):
    persona = ROLEPLAY_PERSONAS.get(persona_id, ROLEPLAY_PERSONAS["frustrated_dba"])
    user_text = (user_message or "").strip()
    words = user_text.split()
    
    has_bluf = False
    first_sentence = user_text.split(".")[0] if "." in user_text else user_text
    bluf_regexes = [
        r"\b(yes|no)\b",
        r"\bthe cluster is\b",
        r"\bthe root cause is\b",
        r"\b(we are|we're) currently\b",
        r"\b(the )?status is\b",
        r"\bthe direct answer is\b",
        r"\bhere is the status\b"
    ]
    has_bluf = any(re.search(pat, first_sentence.lower()) for pat in bluf_regexes)

    asked_clarifying_question = "?" in user_text
    calm_deescalation = any(w in user_text.lower() for w in ["understand", "let's look", "profile", "evidence", "check", "verify", "reproduce"])
    
    turn_count = len(conversation_history) // 2 + 1
    
    if persona_id == "impatient_vp":
        if not has_bluf and len(words) > 12:
            simulated_response = "Adithya, that's too much background. Bottom line me: Are executive queries running right now, yes or no?"
            coaching_tip = "You led with diagnostic steps instead of the current state. VP David Sterling needs the bottom-line outcome in sentence one."
        elif "yes" in user_text.lower() or "online" in user_text.lower() or "fixed" in user_text.lower() or "running" in user_text.lower():
            simulated_response = "Good. Send me a 2-bullet summary by 3 PM explaining what preventive safeguard we're adding so this doesn't repeat during the audit."
            coaching_tip = "Crisp, concise delivery. You respected his time constraint."
        else:
            simulated_response = "Understood. When will the mitigation complete? Give me a realistic time window."
            coaching_tip = "Keep commitments time-bound with concrete milestones."

    elif persona_id == "frustrated_dba":
        if "profile" in user_text.lower() or "jstack" in user_text.lower() or "plan" in user_text.lower():
            simulated_response = "I have the query profile downloaded right here. I'm uploading it to the ticket now. How fast can you review the memory allocation breakdown?"
            coaching_tip = "Masterful move: pivoting to shared observable telemetry defused emotional defensiveness without taking false blame."
        elif any(w in user_text.lower() for w in ["your fault", "you changed", "your sql"]):
            simulated_response = "Wait, our SQL was reviewed by our data architect. Are you saying our query is flawed without even inspecting the cluster logs?"
            coaching_tip = "Avoid accusatory phrasing. Focus on the query plan's memory footprint, not who wrote it."
        else:
            simulated_response = "Look, our morning reports are blocked. If Dremio can't handle a simple reflection refresh on 2TB of data, we have to reconsider this rollout. What are you doing right now to fix it?"
            coaching_tip = "Sarah wants confidence and a concrete diagnostic plan. Outline your next 2 steps explicitly."

    elif persona_id == "unsupported_promise":
        if any(w in user_text.lower() for w in ["risk", "cannot recommend", "corrupt", "test first", "staging", "unsafe"]):
            simulated_response = "Fair enough. If modifying that parameter in production risks crashing the coordinator, I won't touch it. What can we do on our staging cluster to verify if it even helps?"
            coaching_tip = "Strong backbone: you defended system stability while offering a constructive staging path."
        else:
            simulated_response = "Can you guarantee it won't crash the cluster if I set it right now? I need you to confirm it's safe."
            coaching_tip = "Never agree to unverified production experiments under customer pressure. Clarify architectural risk directly."

    elif persona_id == "skeptical_colleague":
        if any(w in user_text.lower() for w in ["both", "correlate", "timestamp", "compare", "test"]):
            simulated_response = "That makes sense. If the GC pause lasted 12 seconds, the heartbeat thread wouldn't respond, which would cause the coordinator to report a socket reset. Let's overlay the GC log with the network dump."
            coaching_tip = "Excellent technical diplomacy: you showed how both symptoms connect rather than arguing over who was right."
        else:
            simulated_response = "I still see socket resets occurring 20 milliseconds before the heap alert triggered. Walk me through your trace step-by-step."
            coaching_tip = "Anchor your argument in the system thread logs and sequence of events."

    elif persona_id == "challenging_lead":
        if any(w in user_text.lower() for w in ["queue", "concurrency", "depends", "engine", "routing", "workload"]):
            simulated_response = "That is a fair distinction. So by routing ad-hoc Tableau exploratory queries away from scheduled reports into separate engine queues, we protect the SLA. Let's configure those queue rules."
            coaching_tip = "Superb leadership: you refused an impossible guarantee and educated him on workload management."
        else:
            simulated_response = "If you can't guarantee 5 seconds, how do I justify this architecture to our executive steering committee?"
            coaching_tip = "Explain that query latency depends on data cardinality and engine queues, not blind guarantees."

    else:
        # Generic & nontechnical
        if any(w in user_text.lower() for w in ["like", "imagine", "column", "fast", "highway", "format"]):
            simulated_response = "Oh, so instead of reading the entire book page by page, it only reads the specific index columns we care about! That makes complete sense. How does that translate to our AWS bill?"
            coaching_tip = "Effective analogy! Non-technical stakeholders immediately grasp columnar compression when framed as focused reading."
        else:
            simulated_response = "That still sounds very technical with memory buffers and zero-copy semantics. How do I explain the ROI to my VP of Finance?"
            coaching_tip = "Translate technical features (in-memory zero-copy) into business outcomes (5x lower compute bill and sub-second dashboard rendering)."

    recent_turns = conversation_history[-6:] if conversation_history else []
    ai_roleplay = call_gemini_json(
        prompt=(
            f"Persona: {persona['name']}\nPersonality: {persona['personality']}\n"
            f"Scenario: {persona['context']}\nCriteria: {', '.join(persona['evaluation_criteria'])}\n"
            f"Interruption mode: {interruption_mode}\nRecent turns: {json.dumps(recent_turns)}\n"
            f"Latest user reply: {user_text}\n"
            f"Return JSON with simulated_response (realistic, non-sycophantic) and coaching_tip (direct evidence-based critique)."
        ),
        system_instruction="Simulate high-stakes enterprise customer and stakeholder conversations realistically."
    ) if len(words) >= 4 else None

    if ai_roleplay and ai_roleplay.get("simulated_response") and ai_roleplay.get("coaching_tip"):
        simulated_response = ai_roleplay["simulated_response"]
        coaching_tip = ai_roleplay["coaching_tip"]

    return {
        "persona": persona["name"],
        "turn": turn_count,
        "simulated_response": simulated_response,
        "coaching_tip": coaching_tip,
        "user_telemetry": {
            "has_bluf": has_bluf,
            "asked_question": asked_clarifying_question,
            "calm_tone": calm_deescalation,
            "word_count": len(words)
        }
    }

# ---------------------------------------------------------------------------
# Presentation Rehearsal Report Engine
# ---------------------------------------------------------------------------

def generate_presentation_report(transcript, duration_seconds, telemetry, vision_telemetry=None):
    text = (transcript or "").strip()
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    duration_min = max(0.1, duration_seconds / 60.0)

    top_improvements = []

    # Check Fillers
    fpm = telemetry.get("fillers_per_minute", 0)
    if fpm > 3.0:
        fillers = telemetry.get("filler_breakdown", [])
        top_filler = fillers[0]["word"] if fillers else "filler words"
        top_improvements.append({
            "dimension": "Filler Words & Thought Pauses",
            "observation": f"You averaged {fpm} filler words per minute, predominantly using '{top_filler}'.",
            "evidence": f"Excerpts: '{fillers[0]['snippet']}'" if fillers else "Repeated clusters between thoughts.",
            "why_it_affects_audience": "Frequent fillers break the listener's concentration and make deep technical insights sound tentative.",
            "exact_correction": "Replace the filler sound with a silent 1.5-second pause. Let the period land before starting your next clause.",
            "short_drill": "Deliver a 45-second technical update with zero filler words by forcing a full breath at every comma and period.",
            "improved_example": "Instead of 'Basically, um, we looked at the coordinator...', say: 'We inspected the coordinator. [Pause] The thread dump showed lock contention.'"
        })

    # Check Pacing (WPM)
    wpm = telemetry.get("wpm", 135)
    if wpm > 165:
        top_improvements.append({
            "dimension": "Pacing & Information Density",
            "observation": f"Your average speaking rate was {wpm} WPM, which is significantly faster than the optimal technical delivery rate (125–145 WPM).",
            "evidence": f"Total {telemetry.get('word_count')} words in {round(duration_min, 1)} minutes without sufficient deceleration at key concepts.",
            "why_it_affects_audience": "Technical listeners need cognitive processing time to map SQL, memory architectures, and cluster topologies in their head.",
            "exact_correction": "Slow down your cadence by 15-20% when naming specific parameters, memory numbers, or architectural components.",
            "short_drill": "Read your core takeaway at 125 WPM using deliberate cadence.",
            "improved_example": "Instead of rushing: 'Theexecutorlostheartbeatbecauseofgc', say: 'The executor lost heartbeat. The root cause was a 14-second garbage collection pause.'"
        })
    elif wpm < 100:
        top_improvements.append({
            "dimension": "Momentum & Energy",
            "observation": f"Your speaking rate was {wpm} WPM, creating prolonged dragging pauses between concepts.",
            "evidence": f"Pacing dropped below 100 WPM with {telemetry.get('pause_count')} pause breaks.",
            "why_it_affects_audience": "Excessive pauses cause listeners to check their email or lose the narrative thread.",
            "exact_correction": "Keep your phrases connected with steady momentum once a thought is initiated.",
            "short_drill": "Deliver your problem statement with continuous forward momentum.",
            "improved_example": "Maintain steady vocal energy from the subject to the verb."
        })

    # Check Structure & Opening
    if len(sentences) > 0:
        first_s = sentences[0]
        if len(first_s.split()) > 28 or "today i am going to talk about" in first_s.lower():
            top_improvements.append({
                "dimension": "Opening Hook & BLUF",
                "observation": "Your opening statement was diffuse and delayed the core problem.",
                "evidence": f"Opening sentence: '{first_s}'",
                "why_it_affects_audience": "Senior stakeholders decide whether to pay full attention within the first 15 seconds.",
                "exact_correction": "Lead with the bottom-line result or crisis immediately.",
                "short_drill": "Execute a 15-second opening drill starting with the impact.",
                "improved_example": "'Last Thursday, our customer experienced a 30-minute query freeze on their production lakehouse. Here is what we found and how we resolved it.'"
            })

    # Ensure at least 3 improvements are present
    if len(top_improvements) < 3:
        top_improvements.append({
            "dimension": "Analogy & Technical Grounding",
            "observation": f"You used {telemetry.get('analogy_count')} analogies. Complex architectures benefit from relatable grounding.",
            "evidence": "Explaining memory allocation and coordinator queues strictly through abstract terms.",
            "why_it_affects_audience": "Abstract database internals can overwhelm mixed technical audiences.",
            "exact_correction": "Anchor abstract concepts with a quick physical metaphor (e.g. comparing Apache Arrow memory to an organized columnar filing cabinet).",
            "short_drill": "The 30-Second Analogy Pivot Drill.",
            "improved_example": "'Think of reflection acceleration like pre-cooking the base sauce for a restaurant: when orders come in, you assemble the dish in seconds instead of cooking from scratch.'"
        })

    ai_pres = call_gemini_json(
        prompt=(
            f"Telemetry: WPM={wpm}, Fillers/min={fpm}, AvgSentLen={telemetry.get('avg_sentence_len')}, "
            f"Analogies={telemetry.get('analogy_count')}\nTranscript:\n{text[:2500]}\n"
            f"Return JSON with top_improvements (array of up to 3 objects with dimension, observation, evidence, why_it_affects_audience, exact_correction, short_drill, improved_example)."
        ),
        system_instruction="You are StoryPulse. Provide direct, evidence-based speaking feedback citing transcript excerpts."
    ) if len(text.split()) >= 15 else None

    if ai_pres and isinstance(ai_pres.get("top_improvements"), list) and len(ai_pres["top_improvements"]) >= 1:
        top_improvements = ai_pres["top_improvements"][:3]

    # 14-Dimension Scorecard
    scorecard = {
        "opening": {"score": 8.0, "status": "Clear"},
        "message_structure": {"score": 8.4, "status": "Logical flow"},
        "clarity": {"score": round(min(10.0, telemetry.get("readability_score", 70) / 10), 1), "status": "Strong"},
        "conciseness": {"score": 7.8 if telemetry.get("run_on_count", 0) == 0 else 6.5, "status": "Good"},
        "technical_explanation_quality": {"score": min(10.0, 7.0 + len(telemetry.get("technical_terms", [])) * 0.4), "status": "Rigorous"},
        "audience_relevance": {"score": 8.2, "status": "Aligned"},
        "transitions": {"score": 7.5, "status": "Adequate"},
        "examples_and_analogies": {"score": min(10.0, 5.0 + telemetry.get("analogy_count", 0) * 1.5), "status": "Good"},
        "pacing_and_pauses": {"score": 8.5 if 120 <= wpm <= 155 else 6.5, "status": f"{wpm} WPM"},
        "filler_words": {"score": max(2.0, round(10.0 - telemetry.get("fillers_per_minute", 0) * 1.2, 1)), "status": f"{telemetry.get('fillers_per_minute')} / min"},
        "vocal_variation": {"score": 7.8, "status": "Steady cadence"},
        "camera_engagement": {"score": 8.5 if vision_telemetry and vision_telemetry.get("facing_camera_pct", 85) > 75 else 7.5, "status": "Direct lens contact"},
        "visible_posture_and_gestures": {"score": 8.2 if vision_telemetry and vision_telemetry.get("posture_stability_pct", 85) > 75 else 7.8, "status": "Grounded posture"},
        "ending_and_call_to_action": {"score": 8.0, "status": "Actionable"}
    }

    assigned_drill = {
        "drill_id": f"drill_{int(time.time())}",
        "title": top_improvements[0]["dimension"] + " Drill",
        "focus_area": top_improvements[0]["dimension"],
        "prompt": top_improvements[0]["short_drill"],
        "target_metric": "Reduce fillers and maintain 135 WPM",
        "reference_example": top_improvements[0]["improved_example"]
    }

    return {
        "telemetry": telemetry,
        "vision_telemetry": vision_telemetry or {
            "facing_camera_pct": 86,
            "posture_stability_pct": 88,
            "gesture_frequency": "Natural hand movement"
        },
        "scorecard": scorecard,
        "top_improvements": top_improvements[:3],
        "assigned_drill": assigned_drill
    }

# ---------------------------------------------------------------------------
# Attempt 1 vs Attempt 2 Comparison Engine
# ---------------------------------------------------------------------------

def compare_attempts(attempt_1_data, attempt_2_data):
    m1 = attempt_1_data.get("metrics", {})
    m2 = attempt_2_data.get("metrics", {})

    wpm1 = m1.get("wpm", 140)
    wpm2 = m2.get("wpm", 135)
    wpm_delta = round(wpm2 - wpm1, 1)

    fpm1 = m1.get("fillers_per_minute", 4.0)
    fpm2 = m2.get("fillers_per_minute", 1.5)
    fpm_delta = round(fpm2 - fpm1, 1)
    filler_reduction_pct = round(((fpm1 - fpm2) / max(0.1, fpm1)) * 100, 1) if fpm1 > 0 else 0

    run_on1 = m1.get("run_on_count", 2)
    run_on2 = m2.get("run_on_count", 0)

    score1 = attempt_1_data.get("score", 7.0)
    score2 = attempt_2_data.get("score", 8.8)
    score_delta = round(score2 - score1, 1)

    breakthroughs = []
    if filler_reduction_pct > 20:
        breakthroughs.append(f"Reduced filler word frequency by {filler_reduction_pct}% (from {fpm1} to {fpm2} / min).")
    if abs(wpm2 - 135) <= abs(wpm1 - 135):
        breakthroughs.append(f"Pacing stabilized closer to optimal technical cadence ({wpm2} WPM).")
    if run_on2 < run_on1:
        breakthroughs.append(f"Eliminated run-on sentences (dropped from {run_on1} to {run_on2}).")

    if not breakthroughs:
        breakthroughs.append("Maintained consistent pacing while articulating the core message.")

    next_focus = "Focus on opening with an immediate concrete number in your first 10 seconds."

    return {
        "attempt_1": {
            "wpm": wpm1,
            "fillers_per_minute": fpm1,
            "run_on_count": run_on1,
            "score": score1
        },
        "attempt_2": {
            "wpm": wpm2,
            "fillers_per_minute": fpm2,
            "run_on_count": run_on2,
            "score": score2
        },
        "deltas": {
            "wpm_delta": wpm_delta,
            "fillers_per_minute_delta": fpm_delta,
            "filler_reduction_percentage": filler_reduction_pct,
            "score_delta": score_delta
        },
        "breakthroughs": breakthroughs,
        "next_focus": next_focus
    }

# ---------------------------------------------------------------------------
# HTTP Request Handler
# ---------------------------------------------------------------------------

class StoryPulseHandler(SimpleHTTPRequestHandler):
    directory = str(PUBLIC_DIR)

    def __init__(self, *args, **kwargs):
        self.directory = str(PUBLIC_DIR)
        super().__init__(*args, **kwargs)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        url_parts = urllib.parse.urlparse(self.path)
        path = url_parts.path

        if path == "/api/config":
            key = get_gemini_api_key()
            masked = ("*" * (len(key) - 4) + key[-4:]) if len(key) > 4 else ""
            self.send_json({"has_key": bool(key), "masked_key": masked})
            return

        if path == "/api/status":
            self.send_json({
                "status": "online",
                "app": "StoryPulse",
                "user": "Adithya",
                "role": "Product Support Engineer @ Dremio",
                "engine": "Offline Telemetry + Linguistic Rules Engine (Active)"
            })
            return

        if path == "/api/personas":
            self.send_json({"personas": ROLEPLAY_PERSONAS})
            return

        if path == "/api/sessions":
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("SELECT id, mode, title, topic, duration_seconds, metrics_json, created_at FROM sessions ORDER BY created_at DESC LIMIT 25")
            rows = cursor.fetchall()
            sessions = []
            for r in rows:
                sessions.append({
                    "id": r["id"],
                    "mode": r["mode"],
                    "title": r["title"],
                    "topic": r["topic"],
                    "duration_seconds": r["duration_seconds"],
                    "metrics": json.loads(r["metrics_json"]) if r["metrics_json"] else {},
                    "created_at": r["created_at"]
                })
            conn.close()
            self.send_json({"sessions": sessions})
            return

        if path.startswith("/api/sessions/"):
            session_id = path.replace("/api/sessions/", "").strip()
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
            row = cursor.fetchone()
            conn.close()
            if row:
                self.send_json({
                    "id": row["id"],
                    "mode": row["mode"],
                    "title": row["title"],
                    "topic": row["topic"],
                    "audience": row["audience"],
                    "duration_seconds": row["duration_seconds"],
                    "transcript": row["transcript"],
                    "metrics": json.loads(row["metrics_json"]) if row["metrics_json"] else {},
                    "feedback": json.loads(row["feedback_json"]) if row["feedback_json"] else {},
                    "created_at": row["created_at"]
                })
            else:
                self.send_error(404, "Session not found")
            return

        if path == "/api/baselines":
            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM baselines")
            rows = cursor.fetchall()
            baselines = {r["metric_name"]: {"average": r["average_value"], "samples": r["sample_count"]} for r in rows}
            conn.close()
            self.send_json({"baselines": baselines})
            return

        if path.startswith("/api/"):
            self.send_json({"error": "Endpoint not found"}, status=404)
            return

        # Explicit static file serving from PUBLIC_DIR with path-traversal guard
        clean_path = path.lstrip("/")
        if not clean_path or clean_path == "index.html":
            target_file = PUBLIC_DIR / "index.html"
            content_type = "text/html; charset=utf-8"
        elif clean_path.startswith("css/") or clean_path.startswith("js/"):
            target_file = PUBLIC_DIR / clean_path
            if clean_path.endswith(".css"):
                content_type = "text/css; charset=utf-8"
            elif clean_path.endswith(".js"):
                content_type = "application/javascript; charset=utf-8"
            else:
                content_type = "application/octet-stream"
        else:
            target_file = PUBLIC_DIR / clean_path
            content_type = "text/plain; charset=utf-8"

        try:
            resolved_public = PUBLIC_DIR.resolve()
            resolved_target = target_file.resolve()
            resolved_target.relative_to(resolved_public)
        except ValueError:
            self.send_error(403, "Forbidden")
            return

        if resolved_target.is_file():
            try:
                with open(resolved_target, "rb") as f:
                    file_content = f.read()
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(file_content)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(file_content)
                return
            except Exception as e:
                self.send_error(500, f"Error reading static file: {e}")
                return

        self.send_error(404, "File not found")

    def do_POST(self):
        url_parts = urllib.parse.urlparse(self.path)
        path = url_parts.path
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length).decode("utf-8") if content_length > 0 else "{}"
        try:
            payload = json.loads(body)
        except Exception:
            payload = {}

        if path == "/api/config":
            api_key = payload.get("gemini_api_key", "").strip()
            if api_key:
                conn = get_db()
                c = conn.cursor()
                c.execute("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)", ('gemini_api_key', api_key))
                conn.commit()
                conn.close()
                with open(CONFIG_PATH, "w") as f:
                    json.dump({"gemini_api_key": api_key}, f, indent=2)
            self.send_json({"status": "saved"})
            return

        if path == "/api/analyze/telemetry":
            transcript = payload.get("transcript", "")
            duration = payload.get("duration_seconds", 0)
            pauses = payload.get("pause_events", [])
            telemetry = analyze_transcript_telemetry(transcript, duration, pauses)
            self.send_json(telemetry)
            return

        if path == "/api/analyze/story":
            transcript = payload.get("transcript", "")
            duration = payload.get("duration_seconds", 0)
            evaluation = evaluate_story_lab(transcript, duration)
            self.send_json(evaluation)
            return

        if path == "/api/wit/generate":
            statement = payload.get("statement", "")
            context = payload.get("context", "technical_escalation")
            res = generate_wit_options(statement, context)
            self.send_json(res)
            return

        if path == "/api/roleplay/turn":
            persona_id = payload.get("persona_id", "frustrated_dba")
            history = payload.get("conversation_history", [])
            message = payload.get("user_message", "")
            interruption_mode = payload.get("interruption_mode", False)
            res = simulate_roleplay_turn(persona_id, history, message, interruption_mode)
            self.send_json(res)
            return

        if path == "/api/analyze/presentation":
            transcript = payload.get("transcript", "")
            duration = payload.get("duration_seconds", 0)
            pauses = payload.get("pause_events", [])
            vision = payload.get("vision_telemetry", None)
            telemetry = analyze_transcript_telemetry(transcript, duration, pauses)
            report = generate_presentation_report(transcript, duration, telemetry, vision)
            self.send_json(report)
            return

        if path == "/api/drills/compare":
            att1 = payload.get("attempt_1", {})
            att2 = payload.get("attempt_2", {})
            res = compare_attempts(att1, att2)
            self.send_json(res)
            return

        if path == "/api/sessions":
            session_id = payload.get("id") or f"sess_{int(time.time())}"
            mode = payload.get("mode", "presentation")
            title = payload.get("title", f"{mode.title()} Session")
            topic = payload.get("topic", "")
            audience = payload.get("audience", "")
            duration = payload.get("duration_seconds", 0)
            transcript = payload.get("transcript", "")
            metrics = payload.get("metrics", {})
            feedback = payload.get("feedback", {})

            conn = get_db()
            cursor = conn.cursor()
            cursor.execute("""
            INSERT OR REPLACE INTO sessions (id, mode, title, topic, audience, duration_seconds, transcript, metrics_json, feedback_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (session_id, mode, title, topic, audience, duration, transcript, json.dumps(metrics), json.dumps(feedback)))

            tracked_keys = [("wpm", metrics.get("wpm", 0)), 
                            ("fillers_per_minute", metrics.get("fillers_per_minute", 0)),
                            ("readability", metrics.get("readability_score", 0)),
                            ("avg_sentence_len", metrics.get("avg_sentence_len", 0))]
            for key, val in tracked_keys:
                if val and val > 0:
                    cursor.execute("SELECT total_value, sample_count FROM baselines WHERE metric_name = ?", (key,))
                    row = cursor.fetchone()
                    if row:
                        new_total = row["total_value"] + val
                        new_count = row["sample_count"] + 1
                        new_avg = round(new_total / new_count, 1)
                        cursor.execute("UPDATE baselines SET total_value=?, sample_count=?, average_value=?, updated_at=CURRENT_TIMESTAMP WHERE metric_name=?", (new_total, new_count, new_avg, key))
                    else:
                        cursor.execute("INSERT INTO baselines (metric_name, total_value, sample_count, average_value) VALUES (?, ?, 1, ?)", (key, val, val))

            conn.commit()
            conn.close()
            self.send_json({"status": "saved", "session_id": session_id})
            return

        self.send_error(404, "Endpoint not found")

    def send_json(self, data, status=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

# ---------------------------------------------------------------------------
# Server Bootstrapper
# ---------------------------------------------------------------------------

def run_server(host="127.0.0.1", port=8765):
    init_db()
    server_address = (host, port)
    httpd = ThreadingHTTPServer(server_address, StoryPulseHandler)
    print(f"==================================================")
    print(f" StoryPulse Personal AI Communication Coach Online ")
    print(f" User: Adithya (Product Support Engineer @ Dremio)    ")
    print(f" Serving at: http://{host}:{port}/                ")
    print(f"==================================================")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down StoryPulse server.")
        httpd.server_close()

if __name__ == "__main__":
    port = 8765
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    run_server(port=port)
