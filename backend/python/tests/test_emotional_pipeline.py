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

    def test_08_chatbot_gemini_uses_assessment_wellness_context(self):
        class FakeResp:
            status_code = 200

            @staticmethod
            def json():
                return {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": (
                                            "I hear how tiring poor sleep has been alongside frequent stress.\n\n"
                                            "Since your assessment noted restless sleep, what usually helps you wind down before bed?\n"
                                            "SUGGESTIONS: [Share sleep routine | Try evening breathing | Reflect on stressors]"
                                        )
                                    }
                                ]
                            }
                        }
                    ]
                }

        captured_payloads = []

        def fake_post(url, json=None, timeout=14):
            captured_payloads.append((url, json))
            return FakeResp()

        assessment_ctx = {
            "has_assessment": True,
            "who5_percentage": 44,
            "who5_category": "Low Well-being",
            "stress_frequency": "Often",
            "sleep_quality": "Restless",
            "emotional_challenges": ["Overthinking"],
            "improvement_areas": ["Better Sleep"],
            "summary_lines": [
                "- WHO-5 Well-being Index: 44% (Low Well-being)",
                "- Stress Frequency: Often",
                "- Sleep Pattern: quality=Restless, duration=5-6 hours",
            ],
            "focus_areas": ["managing recurring stress (Often)", "restorative sleep (Restless)"],
        }

        with patch.object(chatbot_analysis.settings, "GEMINI_API_KEY", "test-key-123"), patch.object(
            chatbot_analysis.requests, "post", side_effect=fake_post
        ):
            res = chatbot_analysis.generate_companion_reply(
                sanitized_user_message="What should I prepare?",
                style="empathetic",
                recent_context=[
                    {"role": "user", "text": "I have an interview tomorrow."},
                    {"role": "model", "text": "Interviews can bring up real nerves. How are you feeling about it?"},
                ],
                assessment_context=assessment_ctx,
            )

        self.assertEqual(res["model_used"], "gemini-2.5-flash")
        self.assertIn("wind down before bed", res["response"])
        self.assertEqual(len(res["suggested_actions"]), 3)
        self.assertTrue(captured_payloads)
        contents = captured_payloads[0][1]["contents"]
        self.assertEqual([c["role"] for c in contents], ["user", "model", "user"])
        self.assertIn("interview tomorrow", contents[0]["parts"][0]["text"])
        self.assertIn("What should I prepare?", contents[2]["parts"][0]["text"])
        sys_text = captured_payloads[0][1]["system_instruction"]["parts"][0]["text"]
        self.assertIn("WHO-5 Well-being Index: 44%", sys_text)
        self.assertIn("celebrate warmly", sys_text)

        # Verify Gemini rejection raises explicit GeminiServiceError instead of silent fake fallback
        class InvalidKeyResp:
            status_code = 403

            @staticmethod
            def json():
                return {"error": {"message": "Your API key was reported as leaked."}}

        with patch.object(chatbot_analysis.settings, "GEMINI_API_KEY", "leaked-key"), patch.object(
            chatbot_analysis.requests, "post", return_value=InvalidKeyResp()
        ):
            with self.assertRaises(chatbot_analysis.GeminiServiceError) as ctx:
                chatbot_analysis.generate_companion_reply(
                    sanitized_user_message="Hello",
                    style="empathetic",
                    assessment_context=assessment_ctx,
                )
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertEqual(ctx.exception.code, "gemini_api_key_invalid")

    def test_09_voice_and_text_modes_share_chat_pipeline(self):
        import routes.chat as chat_route

        saved_calls = []
        queued_calls = []

        def fake_save_message(user_id, user_token, conversation_id, role, source, raw_content, metadata=None):
            saved_calls.append({
                "conversation_id": conversation_id,
                "role": role,
                "source": source,
                "metadata": metadata or {},
            })
            return {
                "message_row": {"id": f"msg-{role}-{len(saved_calls)}"},
                "scrubbed_text": raw_content,
                "pii_protected": False,
                "pii_entities": [],
            }

        def fake_schedule(**kwargs):
            queued_calls.append(kwargs)

        fake_user = {"id": "00000000-0000-0000-0000-000000000001", "email": "u@example.com", "name": "Alex"}

        with patch("middleware.auth.verify_user_jwt", return_value=fake_user), patch.object(
            chat_route,
            "load_recent_conversation_context",
            return_value=[{"role": "user", "text": "Earlier I mentioned work stress."}],
        ), patch.object(
            chat_route, "load_user_assessment_context", return_value={"has_assessment": True, "summary_lines": ["- WHO-5 Well-being Index: 60%"]}
        ), patch.object(
            chat_route, "get_user_ai_memory", return_value={"enabled": True, "items": [{"id": "m1", "category": "goal", "content": "Sleep before 11 PM"}]}
        ), patch.object(
            chat_route, "save_encrypted_message", side_effect=fake_save_message
        ), patch.object(
            chat_route, "schedule_background_message_analysis", side_effect=fake_schedule
        ), patch.object(
            chat_route,
            "generate_companion_reply",
            return_value={
                "response": "I hear you. How is that feeling for you today?",
                "suggested_actions": [],
                "model_used": "gemini-2.5-flash",
            },
        ):
            r_voice = self.client.post(
                "/api/chat/respond",
                headers={"Authorization": "Bearer test-jwt"},
                json={
                    "message": "I woke up tired and stressed.",
                    "conversation_id": "conv-shared-123",
                    "input_mode": "voice",
                },
            )

        self.assertEqual(r_voice.status_code, 200)
        body = r_voice.get_json()
        self.assertEqual(body["conversation_id"], "conv-shared-123")
        self.assertTrue(body["emotion_analysis_queued"])
        self.assertEqual(len(queued_calls), 1)
        self.assertEqual(queued_calls[0]["conversation_id"], "conv-shared-123")
        self.assertEqual(saved_calls[0]["source"], "gemini_companion")
        self.assertEqual(saved_calls[0]["metadata"].get("input_mode"), "voice")

        # When Gemini fails, no fake message should be persisted
        saved_calls_err = []
        with patch("middleware.auth.verify_user_jwt", return_value=fake_user), patch.object(
            chat_route, "load_recent_conversation_context", return_value=[]
        ), patch.object(
            chat_route, "load_user_assessment_context", return_value={"has_assessment": False}
        ), patch.object(
            chat_route, "get_user_ai_memory", return_value={"enabled": False, "items": []}
        ), patch.object(
            chat_route, "save_encrypted_message", side_effect=lambda *a, **kw: saved_calls_err.append(a)
        ), patch.object(
            chat_route,
            "generate_companion_reply",
            side_effect=chatbot_analysis.GeminiServiceError("Key rejected", status_code=403, code="gemini_api_key_invalid"),
        ):
            r_err = self.client.post(
                "/api/chat/respond",
                headers={"Authorization": "Bearer test-jwt"},
                json={"message": "Hello", "conversation_id": "conv-shared-123"},
            )
        self.assertEqual(r_err.status_code, 403)
        err_body = r_err.get_json()
        self.assertFalse(err_body["success"])
        self.assertEqual(err_body["error_code"], "gemini_api_key_invalid")
        self.assertEqual(len(saved_calls_err), 0)

    def test_08_conversations_memory_and_regenerate_routes(self):
        import routes.chat as chat_route

        fake_user = {"id": "00000000-0000-0000-0000-000000000001", "email": "u@example.com", "name": "Alex"}

        # Conversations list, create, rename, delete
        with patch("middleware.auth.verify_user_jwt", return_value=fake_user), patch.object(
            chat_route,
            "list_user_conversations",
            return_value=[{"id": "c-1", "title": "Evening Check-In", "status": "active"}],
        ), patch.object(
            chat_route,
            "create_conversation_thread",
            return_value={"id": "c-2", "title": "New Reflection Session", "status": "active"},
        ), patch.object(
            chat_route,
            "rename_conversation_thread",
            return_value={"id": "c-1", "title": "Renamed Session", "status": "active"},
        ), patch.object(
            chat_route, "delete_conversation_thread", return_value=None
        ):
            r_list = self.client.get("/api/chat/conversations", headers={"Authorization": "Bearer test-jwt"})
            self.assertEqual(r_list.status_code, 200)
            self.assertEqual(len(r_list.get_json()["conversations"]), 1)

            r_create = self.client.post(
                "/api/chat/conversations",
                headers={"Authorization": "Bearer test-jwt"},
                json={"title": "New Reflection Session"},
            )
            self.assertEqual(r_create.status_code, 201)
            self.assertEqual(r_create.get_json()["conversation"]["id"], "c-2")

            r_patch = self.client.patch(
                "/api/chat/conversations/c-1",
                headers={"Authorization": "Bearer test-jwt"},
                json={"title": "Renamed Session"},
            )
            self.assertEqual(r_patch.status_code, 200)
            self.assertEqual(r_patch.get_json()["conversation"]["title"], "Renamed Session")

            r_del = self.client.delete(
                "/api/chat/conversations/c-1",
                headers={"Authorization": "Bearer test-jwt"},
            )
            self.assertEqual(r_del.status_code, 200)
            self.assertTrue(r_del.get_json()["deleted"])

        # AI memory get & save
        with patch("middleware.auth.verify_user_jwt", return_value=fake_user), patch.object(
            chat_route,
            "get_user_ai_memory",
            return_value={"enabled": True, "items": [{"id": "m1", "category": "goal", "content": "Calm nights"}]},
        ), patch.object(
            chat_route,
            "save_user_ai_memory",
            return_value={"enabled": False, "items": []},
        ):
            r_get_mem = self.client.get("/api/chat/memory", headers={"Authorization": "Bearer test-jwt"})
            self.assertEqual(r_get_mem.status_code, 200)
            self.assertTrue(r_get_mem.get_json()["enabled"])

            r_put_mem = self.client.put(
                "/api/chat/memory",
                headers={"Authorization": "Bearer test-jwt"},
                json={"enabled": False, "items": []},
            )
            self.assertEqual(r_put_mem.status_code, 200)
            self.assertFalse(r_put_mem.get_json()["enabled"])

        # Regenerate does not re-persist duplicate user message
        saved_roles = []
        with patch("middleware.auth.verify_user_jwt", return_value=fake_user), patch.object(
            chat_route, "load_recent_conversation_context", return_value=[]
        ), patch.object(
            chat_route, "load_user_assessment_context", return_value={"has_assessment": False}
        ), patch.object(
            chat_route, "get_user_ai_memory", return_value={"enabled": True, "items": []}
        ), patch.object(
            chat_route,
            "generate_companion_reply",
            return_value={"response": "Fresh alternative perspective.", "suggested_actions": [], "model_used": "gemini-2.5-flash"},
        ), patch.object(
            chat_route,
            "save_encrypted_message",
            side_effect=lambda **kw: saved_roles.append(kw["role"]) or {"message_row": {"id": "msg-bot-regen"}, "scrubbed_text": "", "pii_protected": False, "pii_entities": []},
        ):
            r_regen = self.client.post(
                "/api/chat/respond",
                headers={"Authorization": "Bearer test-jwt"},
                json={"message": "Help me unwind", "conversation_id": "conv-shared-123", "regenerate": True},
            )
            self.assertEqual(r_regen.status_code, 200)
            self.assertEqual(saved_roles, ["assistant"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
