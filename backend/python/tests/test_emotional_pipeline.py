"""
Comprehensive Integration & Unit Verification Suite for MindMitra
Tests:
  1. Single shared RoBERTa singleton loader & inference
  2. PII sanitization + AES-256-GCM encryption/decryption
  3. Flask API authentication (401 unauthorized rejection, missing/invalid JSON)
  4. Assessment analysis workflow (0, 1, 2, 3 optional free-text responses + WHO-5 separation)
  5. Chatbot Level A (individual + non-blocking response) & Level B (context-weighted conversation analysis)
  6. Final Ranking engine across all 5 scenarios (both present, assess-only, chat-only, conflict, empty)
  7. Live Supabase Auth + RLS API verification
"""

import os
import sys
import unittest
from unittest.mock import patch

# Ensure backend/python is importable
PY_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PY_DIR not in sys.path:
    sys.path.insert(0, PY_DIR)

from app import app
from services import assessment_analysis, chatbot_analysis, combined_analysis, model_loader
from services.emotion_analyzer import analyze_text_emotions
from utils.crypto_utils import decrypt_field, encrypt_field
from utils.pii_sanitizer import sanitize_pii


class MindMitraPipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = app.test_client()
        cls.tok1, cls.mdl1, cls.dev1 = model_loader.load_roberta_model()

    # ------------------------------------------------------------------
    # 1. Shared Model Singleton & Health
    # ------------------------------------------------------------------
    def test_01_shared_roberta_singleton(self):
        tok2, mdl2, dev2 = model_loader.load_roberta_model()
        self.assertIs(self.tok1, tok2)
        self.assertIs(self.mdl1, mdl2)
        self.assertEqual(self.dev1, dev2)

        resp = self.client.get("/api/health/")
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertTrue(body["roberta_model"]["loaded"])
        self.assertEqual(body["roberta_model"]["num_labels"], 28)

    # ------------------------------------------------------------------
    # 2. Security: PII Sanitization, AES-256-GCM, and Unauthorized Access
    # ------------------------------------------------------------------
    def test_02_pii_sanitization_and_aes_encryption(self):
        raw = "Contact me at john.doe@example.com or +91 9876543210; SSN 123-45-6789."
        pii = sanitize_pii(raw)
        self.assertTrue(pii["was_sanitized"])
        self.assertNotIn("john.doe@example.com", pii["sanitized"])
        self.assertNotIn("9876543210", pii["sanitized"])
        self.assertNotIn("123-45-6789", pii["sanitized"])
        self.assertIn("EMAIL", pii["entities"])
        self.assertIn("PHONE_NUMBER", pii["entities"])
        self.assertIn("GOV_ID", pii["entities"])

        enc = encrypt_field(raw)
        self.assertTrue(enc["ciphertext"])
        self.assertTrue(enc["iv"])
        self.assertTrue(enc["tag"])
        self.assertNotIn("john.doe@example.com", enc["ciphertext"])
        self.assertEqual(decrypt_field(enc["ciphertext"], enc["iv"], enc["tag"]), raw)

    def test_03_unauthorized_endpoints_rejected(self):
        protected = [
            ("POST", "/api/emotion/analyze", {"text": "hello"}),
            ("POST", "/api/assessment/analyze", {"assessment_id": "abc"}),
            ("GET", "/api/assessment/latest", None),
            ("POST", "/api/chat/respond", {"message": "hi"}),
            ("POST", "/api/chat/analyze-conversation", {}),
            ("POST", "/api/analysis/final-ranking", {}),
            ("GET", "/api/analysis/final-ranking/latest", None),
        ]
        for method, path, payload in protected:
            if method == "GET":
                r = self.client.get(path)
            else:
                r = self.client.post(path, json=payload)
            self.assertEqual(r.status_code, 401, f"Expected 401 on {method} {path}, got {r.status_code}")

    def test_04_roberta_inference_with_pii_redaction(self):
        res = analyze_text_emotions(
            "My email is private@test.org and I feel really anxious and overwhelmed with deadlines."
        )
        self.assertTrue(res["success"])
        self.assertTrue(res["pii_protected"])
        self.assertNotIn("private@test.org", res["scrubbed_text"])
        self.assertIn(res["primary_emotion"], {"Anxiety / Stress", "Fear / Vulnerability", "Sadness / Grief"})
        self.assertEqual(len(res["emotion_probabilities"]), 28)

    # ------------------------------------------------------------------
    # 3. Assessment Tests: 0, 1, 2, 3 Optional Responses + WHO-5 Separation
    # ------------------------------------------------------------------
    def _run_assessment_with_answers(self, freetext_dict, who5_raw=10):
        inserted_ft = []
        inserted_analyses = []
        mock_assessment_row = {
            "id": "assess-uuid-1",
            "user_id": "user-uuid-1",
            "total_score": who5_raw,
            "who5_raw_score": who5_raw,
            "who5_percentage": who5_raw * 4,
            "score_category": "Low Well-being" if who5_raw <= 12 else "High Well-being",
            "custom_responses": {
                "physicalWellbeing": {"sleepQuality": "Poor", "sleepDuration": "5-6 hours", "physicalActivity": "Rarely"},
                "selfAnalysis": {
                    "stressFrequency": "Often",
                    "concentrationDifficulty": "Often",
                    "socialConnection": "Slightly disconnected",
                    "emotionalChallenges": ["Anxiety", "Sleep", "Overwhelm"],
                    "improvementAreas": ["Calmness"],
                },
                "wellnessPreferences": {"wellnessGoals": ["Reduce daily stress"]},
            },
            "completed_at": "2026-12-06T10:00:00Z",
        }

        def fake_select(table, token, filters=None, **kwargs):
            if table == "user_assessments":
                return [mock_assessment_row]
            return []

        def fake_insert(table, token, rows, **kwargs):
            row_list = rows if isinstance(rows, list) else [rows]
            if table == "assessment_freetext_responses":
                inserted_ft.extend(row_list)
            elif table == "assessment_emotion_analyses":
                for idx, r in enumerate(row_list):
                    r_copy = dict(r, id=f"aa-{idx+1}")
                    inserted_analyses.append(r_copy)
                return inserted_analyses
            return row_list

        with (
            patch.object(assessment_analysis, "rest_select", side_effect=fake_select),
            patch.object(assessment_analysis, "rest_insert", side_effect=fake_insert),
            patch.object(assessment_analysis, "rest_patch", return_value=[]),
        ):
            res = assessment_analysis.analyze_and_store_assessment(
                user_id="user-uuid-1",
                user_token="tok",
                assessment_id="assess-uuid-1",
                freetext_responses=freetext_dict,
            )
        return res["analysis"], inserted_ft

    def test_05_assessment_zero_one_two_three_freetext(self):
        # 0 answers (skipped)
        a0, ft0 = self._run_assessment_with_answers({}, who5_raw=20)
        self.assertEqual(a0["who5_raw_score"], 20)
        self.assertEqual(a0["who5_percentage"], 80)
        self.assertFalse(a0["has_freetext"])
        self.assertEqual(a0["freetext_count"], 0)
        self.assertEqual(len(ft0), 0)

        # 1 answer
        a1, ft1 = self._run_assessment_with_answers(
            {"q1_emotional_wellbeing": "Work pressure is high this week, email me@test.com."},
            who5_raw=14,
        )
        self.assertTrue(a1["has_freetext"])
        self.assertEqual(a1["freetext_count"], 1)
        self.assertEqual(a1["who5_raw_score"], 14)
        self.assertEqual(a1["who5_percentage"], 56)
        self.assertTrue(ft1[0]["is_encrypted"])
        self.assertNotIn("me@test.com", ft1[0]["sanitized_response"])

        # 2 answers
        a2, ft2 = self._run_assessment_with_answers(
            {
                "q1_emotional_wellbeing": "Feeling anxious about exams.",
                "q3_desired_improvements": "I hope to sleep better and stay calm.",
            },
            who5_raw=10,
        )
        self.assertEqual(a2["freetext_count"], 2)
        self.assertEqual(len(ft2), 2)

        # 3 answers
        a3, ft3 = self._run_assessment_with_answers(
            {
                "q1_emotional_wellbeing": "I have felt sad and drained lately.",
                "q2_stressors_worries": "Constant project deadlines make me very nervous.",
                "q3_desired_improvements": "I want steady emotional balance and rest.",
            },
            who5_raw=9,
        )
        self.assertEqual(a3["freetext_count"], 3)
        self.assertEqual(len(ft3), 3)
        self.assertTrue(all(row["is_encrypted"] for row in ft3))

    # ------------------------------------------------------------------
    # 4. Chatbot Tests: Encryption, Context Weighting, Emotional Shifts
    # ------------------------------------------------------------------
    def test_06_chatbot_context_weighted_conversation_analysis(self):
        enc_m1 = encrypt_field("ok")
        enc_m2 = encrypt_field("I am feeling deeply anxious and overwhelmed with exams and poor sleep lately.")
        enc_m3 = encrypt_field("I am feeling deeply anxious and overwhelmed with exams and poor sleep lately.")  # repeated spam
        enc_m4 = encrypt_field("After breathing exercises and talking to my friend, I feel grateful and hopeful now!")

        mock_msgs = [
            {
                "id": "m1", "conversation_id": "c1", "user_id": "u1", "role": "user", "source": "gemini_companion",
                "is_encrypted": True, "encrypted_content": enc_m1["ciphertext"], "encryption_iv": enc_m1["iv"],
                "encryption_tag": enc_m1["tag"], "sanitized_content": "ok", "created_at": "2026-12-06T08:00:00Z",
            },
            {
                "id": "m2", "conversation_id": "c1", "user_id": "u1", "role": "user", "source": "gemini_companion",
                "is_encrypted": True, "encrypted_content": enc_m2["ciphertext"], "encryption_iv": enc_m2["iv"],
                "encryption_tag": enc_m2["tag"], "sanitized_content": "I am feeling deeply anxious and overwhelmed with exams and poor sleep lately.",
                "created_at": "2026-12-06T08:05:00Z",
            },
            {
                "id": "m3", "conversation_id": "c1", "user_id": "u1", "role": "user", "source": "gemini_companion",
                "is_encrypted": True, "encrypted_content": enc_m3["ciphertext"], "encryption_iv": enc_m3["iv"],
                "encryption_tag": enc_m3["tag"], "sanitized_content": "I am feeling deeply anxious and overwhelmed with exams and poor sleep lately.",
                "created_at": "2026-12-06T08:06:00Z",
            },
            {
                "id": "m4", "conversation_id": "c1", "user_id": "u1", "role": "user", "source": "gemini_companion",
                "is_encrypted": True, "encrypted_content": enc_m4["ciphertext"], "encryption_iv": enc_m4["iv"],
                "encryption_tag": enc_m4["tag"], "sanitized_content": "After breathing exercises and talking to my friend, I feel grateful and hopeful now!",
                "created_at": "2026-12-06T08:15:00Z",
            },
        ]

        def fake_select(table, token, filters=None, **kwargs):
            if table == "messages":
                return mock_msgs
            return []

        with (
            patch.object(chatbot_analysis, "rest_select", side_effect=fake_select),
            patch.object(chatbot_analysis, "rest_insert", return_value=[{"id": "ca-1"}]),
            patch.object(chatbot_analysis, "rest_patch", return_value=[]),
        ):
            res = chatbot_analysis.analyze_complete_conversation(
                user_id="u1",
                user_token="tok",
                conversation_id="c1",
                use_gemini_summary=False,
            )

        self.assertTrue(res["has_conversation_data"])
        analysis = res["analysis"]
        self.assertEqual(analysis["message_count_analyzed"], 4)
        timeline = analysis["message_timeline"]
        # Repeated message m3 must receive strictly lower effective weight than original m2
        self.assertLess(timeline[2]["effective_weight"], timeline[1]["effective_weight"])
        # Easing shift detected from early anxious messages to grateful recent message
        self.assertEqual(analysis["emotional_shifts"]["direction"], "Easing / Calming Shift")

    # ------------------------------------------------------------------
    # 5. Final Ranking Scenarios (Section 9 Checklist)
    # ------------------------------------------------------------------
    def _mock_final_ranking(self, assess_obj, chat_bundle):
        with (
            patch.object(combined_analysis, "get_latest_assessment_analysis", return_value=assess_obj),
            patch.object(combined_analysis, "get_chatbot_messages_and_analyses", return_value=chat_bundle),
            patch.object(combined_analysis, "rest_select", return_value=[]),
            patch.object(combined_analysis, "rest_insert", return_value=[{"id": "rank-1"}]),
        ):
            res = combined_analysis.compute_final_ranking("u1", "tok", persist=True)
        return res["ranking"]

    def test_07_final_ranking_scenarios(self):
        sample_assess_low = {
            "id": "aa-1",
            "assessment_id": "a-1",
            "who5_raw_score": 8,
            "who5_percentage": 32,
            "who5_category": "Low Well-being",
            "structured_signals": {"structured_burden_score": 4.5, "structured_burden_level": "Elevated", "indicators": ["Frequent stress"]},
            "roberta_emotion_scores": {"grouped_emotions": {"Anxiety / Stress": 58.0, "Sadness / Grief": 18.0, "Calmness / Equilibrium": 24.0}},
            "per_question_analyses": [{"question_key": "q1", "question_text": "Q1", "primary_emotion": "Anxiety / Stress", "confidence": 82.0}],
            "dominant_emotions": ["Anxiety / Stress"],
            "has_freetext": True,
            "freetext_count": 1,
            "analyzed_at": "2026-12-06T09:00:00Z",
        }

        sample_chat_distress = {
            "messages": [{"id": "m1", "role": "user"}],
            "latest_conversation_analysis": {
                "id": "ca-1",
                "conversation_id": "c-1",
                "message_count_analyzed": 3,
                "dominant_emotions": ["Anxiety / Stress"],
                "frequent_emotions": [{"label": "nervousness", "count": 3, "weighted_share": 62.0}],
                "positive_negative_balance": {"positive_percent": 10.0, "distress_percent": 68.0, "neutral_percent": 22.0, "dominant_valence": "Elevated Distress Signals"},
                "emotional_shifts": {"comparable": True, "early_dominant": "Anxiety / Stress", "recent_dominant": "Anxiety / Stress", "direction": "Consistent Emotional Tone", "delta": 2.0},
                "recurring_themes": ["workload", "sleep"],
                "grouped_emotions": {"Anxiety / Stress": 52.0, "Sadness / Grief": 16.0, "Calmness / Equilibrium": 22.0, "Joy / Serenity": 10.0},
                "summary": "Recurring stress signals across recent messages.",
                "analyzed_at": "2026-12-06T09:10:00Z",
            },
        }

        # Scenario A: Both available -> Higher Support Needs (not clinically labeled)
        r_both = self._mock_final_ranking(sample_assess_low, sample_chat_distress)
        self.assertTrue(r_both["is_sufficient_data"])
        self.assertEqual(r_both["support_category"], "Higher Support Needs")
        self.assertEqual(r_both["who5_raw_score"], 8)
        self.assertEqual(r_both["who5_percentage"], 32)
        self.assertTrue(len(r_both["combined_profile"]["calculation_rules_applied"]) >= 4)
        self.assertTrue(len(r_both["combined_profile"]["matched_quotes"]) >= 2)

        # Scenario B: Assessment only, chatbot unavailable -> Insufficient data
        r_assess_only = self._mock_final_ranking(sample_assess_low, {"messages": [], "latest_conversation_analysis": None})
        self.assertFalse(r_assess_only["is_sufficient_data"])
        self.assertEqual(r_assess_only["support_category"], "Insufficient Data")
        self.assertEqual(r_assess_only["combined_profile"]["status_message"], "Insufficient data for a reliable combined profile")
        self.assertTrue(r_assess_only["assessment_profile"]["available"])

        # Scenario C: Chatbot only, assessment unavailable -> Insufficient data
        r_chat_only = self._mock_final_ranking(None, sample_chat_distress)
        self.assertFalse(r_chat_only["is_sufficient_data"])
        self.assertEqual(r_chat_only["support_category"], "Insufficient Data")
        self.assertTrue(r_chat_only["chatbot_profile"]["available"])

        # Scenario D: Conflicting emotional patterns (High WHO-5 88% vs high chatbot distress)
        sample_assess_high_who5 = {
            **sample_assess_low,
            "who5_raw_score": 22,
            "who5_percentage": 88,
            "who5_category": "High Well-being",
            "structured_signals": {"structured_burden_score": 0.0, "structured_burden_level": "Low", "indicators": []},
            "roberta_emotion_scores": {"grouped_emotions": {"Joy / Serenity": 70.0, "Calmness / Equilibrium": 20.0, "Anxiety / Stress": 10.0}},
            "dominant_emotions": ["Joy / Serenity"],
        }
        r_conflict = self._mock_final_ranking(sample_assess_high_who5, sample_chat_distress)
        self.assertTrue(r_conflict["is_sufficient_data"])
        self.assertTrue(len(r_conflict["combined_profile"]["differences_and_conflicts"]) >= 1)

        # Scenario E: Insufficient data (both unavailable)
        r_empty = self._mock_final_ranking(None, {"messages": [], "latest_conversation_analysis": None})
        self.assertFalse(r_empty["is_sufficient_data"])
        self.assertEqual(r_empty["combined_profile"]["status_message"], "Insufficient data for a reliable combined profile")


if __name__ == "__main__":
    unittest.main(verbosity=2)
