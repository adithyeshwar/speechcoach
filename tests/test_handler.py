#!/usr/bin/env python3
"""
Test HTTP Handler In-Memory
Simulates GET and POST requests against StoryPulseHandler using io.BytesIO.
"""

import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import server
from server import StoryPulseHandler, init_db

class TestStoryPulseHandler(unittest.TestCase):
    def setUp(self):
        init_db()

    def run_request(self, command, path, body=None, headers=None):
        headers = headers or {}
        req_lines = [f"{command} {path} HTTP/1.1", "Host: localhost"]
        body_bytes = b""
        if body is not None:
            body_bytes = json.dumps(body).encode("utf-8")
            headers["Content-Length"] = str(len(body_bytes))
            headers["Content-Type"] = "application/json"

        for k, v in headers.items():
            req_lines.append(f"{k}: {v}")
        req_lines.append("\r\n")
        req_bytes = "\r\n".join(req_lines).encode("utf-8") + body_bytes

        class CustomHandler(StoryPulseHandler):
            def __init__(self, req_data):
                self.client_address = ('127.0.0.1', 54321)
                self.server = None
                self.rfile = io.BytesIO(req_data)
                self.wfile = io.BytesIO()
                self.raw_requestline = self.rfile.readline()
                self.parse_request()

            def log_message(self, format, *args):
                pass  # suppress console log during tests

        handler = CustomHandler(req_bytes)
        if command == "GET":
            handler.do_GET()
        elif command == "POST":
            handler.do_POST()
        elif command == "OPTIONS":
            handler.do_OPTIONS()

        handler.wfile.seek(0)
        return handler.wfile.read()

    def test_api_status(self):
        resp = self.run_request("GET", "/api/status")
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"StoryPulse", resp)
        self.assertIn(b"Adithya", resp)

    def test_api_personas(self):
        resp = self.run_request("GET", "/api/personas")
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"David Sterling", resp)
        self.assertIn(b"Sarah Chen", resp)

    def test_api_analyze_telemetry(self):
        payload = {
            "transcript": "Um, basically, the query failed on Dremio coordinator.",
            "duration_seconds": 15
        }
        resp = self.run_request("POST", "/api/analyze/telemetry", body=payload)
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"wpm", resp)
        self.assertIn(b"fillers_per_minute", resp)

    def test_api_story_analysis(self):
        payload = {
            "transcript": "At 2:00 AM, the cluster crashed because of heap exhaustion. Then we inspected the jstack and solved it.",
            "duration_seconds": 25
        }
        resp = self.run_request("POST", "/api/analyze/story", body=payload)
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"retellability_score", resp)
        self.assertIn(b"focused_drill", resp)

    def test_api_wit_generate(self):
        payload = {
            "statement": "The executor nodes ran out of memory during reflection refresh."
        }
        resp = self.run_request("POST", "/api/wit/generate", body=payload)
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"safe_professional", resp)
        self.assertIn(b"lightly_witty", resp)

    def test_api_roleplay_turn(self):
        payload = {
            "persona_id": "impatient_vp",
            "conversation_history": [],
            "user_message": "Yes, the cluster is back online and all reports are running."
        }
        resp = self.run_request("POST", "/api/roleplay/turn", body=payload)
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"simulated_response", resp)
        self.assertIn(b"coaching_tip", resp)

    def test_api_presentation_report(self):
        payload = {
            "transcript": "Last Thursday, our customer experienced a query freeze. We investigated the profile and fixed it.",
            "duration_seconds": 45,
            "pause_events": [{"duration": 1.2, "type": "thoughtful"}]
        }
        resp = self.run_request("POST", "/api/analyze/presentation", body=payload)
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"scorecard", resp)
        self.assertIn(b"top_improvements", resp)

    def test_api_drills_compare(self):
        payload = {
            "attempt_1": {"metrics": {"wpm": 160, "fillers_per_minute": 5.0, "run_on_count": 2}, "score": 6.5},
            "attempt_2": {"metrics": {"wpm": 135, "fillers_per_minute": 1.2, "run_on_count": 0}, "score": 8.7}
        }
        resp = self.run_request("POST", "/api/drills/compare", body=payload)
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"filler_reduction_percentage", resp)
        self.assertIn(b"breakthroughs", resp)

    def test_api_config(self):
        orig_db = server.DB_PATH
        orig_cfg = server.CONFIG_PATH
        with tempfile.TemporaryDirectory() as tmpdir:
            server.DB_PATH = Path(tmpdir) / "test.db"
            server.CONFIG_PATH = Path(tmpdir) / "config.json"
            try:
                init_db()
                resp = self.run_request("GET", "/api/config")
                self.assertIn(b"200 OK", resp)
                self.assertIn(b"has_key", resp)

                post_resp = self.run_request("POST", "/api/config", body={"gemini_api_key": "test_key_12345"})
                self.assertIn(b"200 OK", post_resp)
                self.assertIn(b"saved", post_resp)
                self.assertTrue(server.CONFIG_PATH.exists())
            finally:
                server.DB_PATH = orig_db
                server.CONFIG_PATH = orig_cfg

    def test_security_cors_and_404(self):
        opt_resp = self.run_request("OPTIONS", "/api/sessions")
        self.assertIn(b"204 No Content", opt_resp)
        self.assertIn(b"Access-Control-Allow-Methods", opt_resp)

        not_found = self.run_request("GET", "/api/does_not_exist")
        self.assertIn(b"404", not_found)
        self.assertIn(b"application/json", not_found)

        traversal = self.run_request("GET", "/../server.py")
        self.assertIn(b"403", traversal)

    def test_static_serving(self):
        resp_root = self.run_request("GET", "/")
        self.assertIn(b"200 OK", resp_root)
        self.assertIn(b"StoryPulse", resp_root)

        resp_css = self.run_request("GET", "/css/app.css")
        self.assertIn(b"200 OK", resp_css)
        self.assertIn(b"text/css", resp_css)

        resp_js = self.run_request("GET", "/js/app.js")
        self.assertIn(b"200 OK", resp_js)
        self.assertIn(b"application/javascript", resp_js)

    def test_sessions_and_baselines_roundtrip(self):
        orig_db = server.DB_PATH
        with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
            tmp_db = Path(tmp.name)
        try:
            server.DB_PATH = tmp_db
            init_db()
            payload = {
                "id": "sess_test_101",
                "mode": "presentation",
                "title": "STAGE: Query Engine Latency",
                "topic": "Apache Arrow pushdown",
                "duration_seconds": 60,
                "transcript": "Query latency dropped by forty percent after alignment.",
                "metrics": {
                    "word_count": 8,
                    "wpm": 132.0,
                    "fillers_per_minute": 1.0,
                    "readability_score": 74.0,
                    "avg_sentence_len": 8.0
                }
            }
            post_resp = self.run_request("POST", "/api/sessions", body=payload)
            self.assertIn(b"200 OK", post_resp)
            self.assertIn(b"sess_test_101", post_resp)

            list_resp = self.run_request("GET", "/api/sessions")
            self.assertIn(b"200 OK", list_resp)
            self.assertIn(b"sess_test_101", list_resp)

            detail_resp = self.run_request("GET", "/api/sessions/sess_test_101")
            self.assertIn(b"200 OK", detail_resp)
            self.assertIn(b"Apache Arrow pushdown", detail_resp)

            base_resp = self.run_request("GET", "/api/baselines")
            self.assertIn(b"200 OK", base_resp)
            self.assertIn(b"137.0", base_resp)  # (142.0 + 132.0) / 2 = 137.0
        finally:
            server.DB_PATH = orig_db
            if tmp_db.exists():
                os.unlink(tmp_db)

if __name__ == "__main__":
    unittest.main()
