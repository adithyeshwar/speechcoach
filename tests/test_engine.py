#!/usr/bin/env python3
"""
StoryPulse Test Suite
Verifies speech telemetry, Story Lab rubric, Wit Lab safety/tiers,
Role-play simulator, and Attempt comparison deltas.
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from server import (
    analyze_transcript_telemetry,
    evaluate_story_lab,
    evaluate_wit_safety,
    generate_wit_options,
    simulate_roleplay_turn,
    compare_attempts,
    init_db
)

class TestStoryPulseEngine(unittest.TestCase):
    def setUp(self):
        init_db()

    def test_telemetry_wpm_and_fillers(self):
        transcript = (
            "Um, basically, we checked the coordinator node. "
            "Actually, the query failed with out of memory on Dremio. "
            "You know, the executor partition was spilling to S3. "
            "For example, when reflections refresh without pushdown, latency spikes."
        )
        duration = 20.0  # 20 seconds
        tel = analyze_transcript_telemetry(transcript, duration)
        
        self.assertGreater(tel["word_count"], 20)
        self.assertGreater(tel["wpm"], 60)
        self.assertGreaterEqual(tel["total_fillers"], 3)  # um, basically, actually, you know
        self.assertIn("dremio", tel["technical_terms"])
        self.assertIn("reflection", tel["technical_terms"])
        self.assertGreaterEqual(tel["analogy_count"], 1)

    def test_story_lab_rubric(self):
        sample_story = (
            "At 2:00 AM, our largest financial customer's executive dashboard crashed on Dremio. "
            "They were running queries against Iceberg tables using reflection acceleration. "
            "The customer panicked because their board meeting was at 8:00 AM. "
            "Instead of restarting blindly, we looked at the jstack thread dump and discovered a cross join blowing up heap memory. "
            "The lesson is that true support speed comes from evidence, not rushing to reboot. "
            "Next time your dashboard freezes at 2:00 AM, inspect the execution profile first."
        )
        eval_res = evaluate_story_lab(sample_story, 40.0)
        
        self.assertIn("framework_evaluation", eval_res)
        self.assertEqual(eval_res["framework_evaluation"]["hook"]["status"], "Strong Hook")
        self.assertEqual(eval_res["framework_evaluation"]["tension"]["status"], "High Tension")
        self.assertEqual(eval_res["framework_evaluation"]["turn"]["status"], "Clear Breakthrough")
        self.assertGreaterEqual(eval_res["scores"]["retellability_score"], 7.0)
        self.assertIn("focused_drill", eval_res)

    def test_wit_safety_and_tiers(self):
        # Safe technical sentence
        res = generate_wit_options("The Dremio cluster crashed because the heap size was set too low.")
        self.assertIn("safe_professional", res)
        self.assertIn("lightly_witty", res)
        self.assertIn("bolder", res)
        self.assertIn("highway", res["lightly_witty"]["version"])

        # Unsafe trigger detection
        safe, reason = evaluate_wit_safety("The dumb customer broke their own cluster because they are stupid.")
        self.assertFalse(safe)
        self.assertIn("Flagged trigger", reason)

    def test_roleplay_bluf_evaluation(self):
        # User message without BLUF
        res1 = simulate_roleplay_turn("impatient_vp", [], "Well, first we investigated the coordinator, and then we checked the executor logs, and we are looking at various configuration options right now.")
        self.assertFalse(res1["user_telemetry"]["has_bluf"])
        self.assertIn("sentence one", res1["coaching_tip"])

        # User message with clear BLUF
        res2 = simulate_roleplay_turn("impatient_vp", [], "Yes, the cluster is back online. All executive queries are running with sub-second latency.")
        self.assertTrue(res2["user_telemetry"]["has_bluf"])
        self.assertIn("Good", res2["simulated_response"])

    def test_attempt_comparison_delta(self):
        att1 = {"metrics": {"wpm": 168.0, "fillers_per_minute": 5.2, "run_on_count": 3}, "score": 6.8}
        att2 = {"metrics": {"wpm": 136.0, "fillers_per_minute": 1.1, "run_on_count": 0}, "score": 8.9}
        comp = compare_attempts(att1, att2)
        
        self.assertGreater(comp["deltas"]["filler_reduction_percentage"], 50)
        self.assertLess(comp["attempt_2"]["wpm"], comp["attempt_1"]["wpm"])
        self.assertGreater(comp["deltas"]["score_delta"], 1.5)
        self.assertGreater(len(comp["breakthroughs"]), 0)

if __name__ == "__main__":
    unittest.main()
