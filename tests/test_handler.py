#!/usr/bin/env python3
"""
Test HTTP Handler In-Memory
Simulates GET and POST requests against StoryPulseHandler using io.BytesIO.
"""

import io
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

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
        resp = self.run_request("GET", "/api/config")
        self.assertIn(b"200 OK", resp)
        self.assertIn(b"has_key", resp)

        post_resp = self.run_request("POST", "/api/config", body={"gemini_api_key": "test_key_12345"})
        self.assertIn(b"200 OK", post_resp)
        self.assertIn(b"saved", post_resp)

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

if __name__ == "__main__":
    unittest.main()
