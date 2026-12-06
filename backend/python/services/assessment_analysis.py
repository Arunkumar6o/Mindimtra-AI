"""
Assessment Analysis Service

Processes optional descriptive assessment responses cleanly alongside existing
WHO-5 scores (never modified or mixed) and deterministic structured multiple-choice
signals. Encrypts raw free-text answers using AES-256-GCM before storage and sends
only PII-sanitized text to the shared RoBERTa model.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from config import settings
from services.emotion_analyzer import ALL_GROUPS, analyze_text_emotions
from services.supabase_client import (
    SupabaseError,
    rest_insert,
    rest_patch,
    rest_select,
)
from utils.crypto_utils import decrypt_field, encrypt_field

OPTIONAL_FREETEXT_QUESTIONS = [
    {
        "key": "q1_emotional_wellbeing",
        "question_text": "Is there anything currently affecting your emotional well-being?",
    },
    {
        "key": "q2_stressors_worries",
        "question_text": "What situations or experiences make you feel stressed, uncomfortable, or worried?",
    },
    {
        "key": "q3_desired_improvements",
        "question_text": "What would you most like to improve about your emotional well-being?",
    },
]


def compute_structured_signals(custom_responses: Dict[str, Any]) -> Dict[str, Any]:
    """
    Deterministically evaluate structured assessment multiple-choice responses.
    Kept strictly separate from WHO-5 and RoBERTa probabilities.
    """
    physical = custom_responses.get("physicalWellbeing") or {}
    self_analysis = custom_responses.get("selfAnalysis") or {}
    prefs = custom_responses.get("wellnessPreferences") or {}

    sleep_quality = str(physical.get("sleepQuality", "")).lower()
    sleep_duration = str(physical.get("sleepDuration", "")).lower()
    activity = str(physical.get("physicalActivity", "")).lower()
    stress_freq = str(self_analysis.get("stressFrequency", "")).lower()
    concentration = str(self_analysis.get("concentrationDifficulty", "")).lower()
    social = str(self_analysis.get("socialConnection", "")).lower()
    challenges = self_analysis.get("emotionalChallenges") or []
    improvements = self_analysis.get("improvementAreas") or []

    burden_points = 0.0
    indicators: List[str] = []

    if any(k in stress_freq for k in ("often", "frequently", "almost always", "constant", "always")):
        burden_points += 2.0
        indicators.append(f"Frequent stress reported ({self_analysis.get('stressFrequency')})")
    elif "sometimes" in stress_freq or "moderate" in stress_freq:
        burden_points += 1.0
        indicators.append(f"Occasional stress reported ({self_analysis.get('stressFrequency')})")

    if any(k in sleep_quality for k in ("poor", "restless", "very poor", "fragmented")) or "less than 5" in sleep_duration or "5–6" in sleep_duration or "5-6" in sleep_duration:
        burden_points += 1.5
        indicators.append("Reduced sleep quality or short sleep duration")

    if any(k in concentration for k in ("often", "always", "significant", "very difficult", "most")):
        burden_points += 1.0
        indicators.append("Difficulty maintaining focus or concentration")

    if any(k in social for k in ("isolated", "rarely", "disconnected", "minimal", "lonely")):
        burden_points += 1.0
        indicators.append("Lower perceived social connection")

    if "sedentary" in activity or "rarely" in activity:
        burden_points += 0.5

    if isinstance(challenges, list) and len(challenges) >= 3:
        burden_points += 1.0
        indicators.append(f"{len(challenges)} emotional challenge areas selected")

    burden_level = (
        "Elevated" if burden_points >= 4.0
        else "Moderate" if burden_points >= 2.0
        else "Low"
    )

    return {
        "stress_frequency": self_analysis.get("stressFrequency", ""),
        "sleep_quality": physical.get("sleepQuality", ""),
        "sleep_duration": physical.get("sleepDuration", ""),
        "physical_activity": physical.get("physicalActivity", ""),
        "concentration_difficulty": self_analysis.get("concentrationDifficulty", ""),
        "social_connection": self_analysis.get("socialConnection", ""),
        "emotional_challenges": challenges if isinstance(challenges, list) else [],
        "improvement_areas": improvements if isinstance(improvements, list) else [],
        "wellness_goals": prefs.get("wellnessGoals") or [],
        "structured_burden_score": round(burden_points, 2),
        "structured_burden_level": burden_level,
        "indicators": indicators,
    }


def _who5_category(raw_score: int) -> str:
    if raw_score >= 19:
        return "High Well-being"
    if raw_score <= 12:
        return "Low Well-being"
    return "Moderate Well-being"


def analyze_and_store_assessment(
    user_id: str,
    user_token: str,
    assessment_id: str,
    freetext_responses: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Analyze an authenticated user's submitted assessment:
      1. Verify assessment ownership & extract separated WHO-5 + custom MCQ responses.
      2. Encrypt optional free-text answers (AES-256-GCM) & scrub PII.
      3. Run shared RoBERTa model on sanitized free-text answers (if >=1 provided).
      4. Persist assessment_freetext_responses & assessment_emotion_analyses.
    """
    rows = rest_select(
        "user_assessments",
        user_token,
        filters={"id": f"eq.{assessment_id}", "user_id": f"eq.{user_id}"},
        select="id,user_id,total_score,who5_raw_score,who5_percentage,score_category,custom_responses,completed_at",
        limit=1,
    )
    if not rows:
        raise ValueError("Assessment record not found for the authenticated user.")

    row = rows[0]
    raw_score = int(row.get("who5_raw_score") if row.get("who5_raw_score") is not None else (row.get("total_score") or 0))
    percentage = int(row.get("who5_percentage") if row.get("who5_percentage") is not None else raw_score * 4)
    category = row.get("score_category") or _who5_category(raw_score)
    custom_responses = row.get("custom_responses") or {}

    if freetext_responses is None:
        freetext_responses = custom_responses.get("freeTextReflections") or {}

    structured_signals = compute_structured_signals(custom_responses)

    per_question_analyses: List[Dict[str, Any]] = []
    encrypted_rows_to_insert: List[Dict[str, Any]] = []
    combined_group_mass: Dict[str, float] = {grp: 0.0 for grp in ALL_GROUPS}
    total_weight = 0.0
    combined_raw_28: Dict[str, float] = {}

    for q_meta in OPTIONAL_FREETEXT_QUESTIONS:
        q_key = q_meta["key"]
        raw_answer = str((freetext_responses or {}).get(q_key, "") or "").strip()
        if not raw_answer:
            continue

        # Run shared RoBERTa analysis (internally sanitizes PII first)
        roberta_res = analyze_text_emotions(raw_answer)
        sanitized_answer = roberta_res["scrubbed_text"]

        # Encrypt original user response using AES-256-GCM
        enc = encrypt_field(raw_answer)

        encrypted_rows_to_insert.append({
            "user_id": user_id,
            "assessment_id": assessment_id,
            "question_key": q_key,
            "question_text": q_meta["question_text"],
            "encrypted_response": enc["ciphertext"],
            "encryption_iv": enc["iv"],
            "encryption_tag": enc["tag"],
            "encryption_version": 1,
            "is_encrypted": True,
            "sanitized_response": sanitized_answer,
            "was_pii_sanitized": roberta_res["pii_protected"],
            "pii_entities": roberta_res["pii_entities"],
        })

        weight = max(0.5, float(roberta_res["word_count"])) * float(roberta_res["reliability_score"])
        total_weight += weight

        for grp, val in roberta_res["emotions_breakdown"].items():
            combined_group_mass[grp] += float(val) * weight

        for lbl, prob in roberta_res["emotion_probabilities"].items():
            combined_raw_28[lbl] = combined_raw_28.get(lbl, 0.0) + float(prob) * weight

        per_question_analyses.append({
            "question_key": q_key,
            "question_text": q_meta["question_text"],
            "primary_emotion": roberta_res["primary_emotion"],
            "raw_top_label": roberta_res["raw_top_label"],
            "confidence": roberta_res["confidence"],
            "emotions_breakdown": roberta_res["emotions_breakdown"],
            "top_labels": roberta_res["top_labels"][:4],
            "extracted_keywords": roberta_res["extracted_keywords"],
            "pii_protected": roberta_res["pii_protected"],
        })

    has_freetext = len(per_question_analyses) > 0
    aggregated_groups: Dict[str, float] = {}
    aggregated_top_28: List[Dict[str, Any]] = []
    dominant_emotions: List[str] = []

    if has_freetext and total_weight > 0:
        for grp in ALL_GROUPS:
            aggregated_groups[grp] = round(combined_group_mass[grp] / total_weight, 2)
        sorted_groups = sorted(aggregated_groups.items(), key=lambda kv: kv[1], reverse=True)
        dominant_emotions = [grp for grp, pct in sorted_groups[:3] if pct >= 12.0]
        if not dominant_emotions and sorted_groups:
            dominant_emotions = [sorted_groups[0][0]]

        norm_28 = sorted(
            ((lbl, round(val / total_weight, 4)) for lbl, val in combined_raw_28.items()),
            key=lambda kv: kv[1],
            reverse=True,
        )
        aggregated_top_28 = [
            {"label": lbl, "probability": prob, "percent": round(prob * 100.0, 2)}
            for lbl, prob in norm_28[:8]
        ]

    analyzed_at = datetime.now(timezone.utc).isoformat()
    roberta_payload = {
        "grouped_emotions": aggregated_groups,
        "top_labels": aggregated_top_28,
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
    }

    analysis_record = {
        "user_id": user_id,
        "assessment_id": assessment_id,
        "who5_raw_score": raw_score,
        "who5_percentage": percentage,
        "who5_category": category,
        "structured_signals": structured_signals,
        "roberta_emotion_scores": roberta_payload,
        "per_question_analyses": per_question_analyses,
        "dominant_emotions": dominant_emotions,
        "has_freetext": has_freetext,
        "freetext_count": len(per_question_analyses),
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
        "analyzed_at": analyzed_at,
    }

    pending_migrations: List[str] = []

    # Persist encrypted free-text responses (migration 024)
    if encrypted_rows_to_insert:
        try:
            rest_insert(
                "assessment_freetext_responses",
                user_token,
                encrypted_rows_to_insert,
                upsert_conflict="assessment_id,question_key",
            )
        except SupabaseError as exc:
            if exc.is_missing_table:
                pending_migrations.append("024_assessment_freetext_and_analysis.sql")
            else:
                raise

    # Persist separated assessment analysis (migration 024)
    stored_analysis_id: Optional[str] = None
    try:
        inserted = rest_insert(
            "assessment_emotion_analyses",
            user_token,
            analysis_record,
            upsert_conflict="assessment_id",
        )
        if inserted:
            stored_analysis_id = inserted[0].get("id")
    except SupabaseError as exc:
        if exc.is_missing_table:
            if "024_assessment_freetext_and_analysis.sql" not in pending_migrations:
                pending_migrations.append("024_assessment_freetext_and_analysis.sql")
        else:
            raise

    # Also store safe non-plaintext analysis snapshot inside custom_responses (without raw PII)
    try:
        sanitized_free_text_map = {
            r["question_key"]: r["sanitized_response"] for r in encrypted_rows_to_insert
        }
        updated_custom = dict(custom_responses)
        updated_custom["freeTextReflectionsSanitized"] = sanitized_free_text_map
        updated_custom["assessmentAnalysisSnapshot"] = {
            **analysis_record,
            "id": stored_analysis_id,
        }
        updated_custom.pop("freeTextReflections", None)
        rest_patch(
            "user_assessments",
            user_token,
            filters={"id": f"eq.{assessment_id}", "user_id": f"eq.{user_id}"},
            values={"custom_responses": updated_custom},
        )
    except Exception:
        pass

    return {
        "success": True,
        "analysis": {**analysis_record, "id": stored_analysis_id},
        "pending_migrations": pending_migrations,
    }


def get_latest_assessment_analysis(user_id: str, user_token: str) -> Optional[Dict[str, Any]]:
    """Retrieve latest assessment analysis + WHO-5 + optional decrypted reflections for user."""
    try:
        rows = rest_select(
            "assessment_emotion_analyses",
            user_token,
            filters={"user_id": f"eq.{user_id}"},
            order="analyzed_at.desc",
            limit=1,
        )
        if rows:
            analysis = rows[0]
            # Decrypt optional responses if present for authorized owner
            try:
                ft_rows = rest_select(
                    "assessment_freetext_responses",
                    user_token,
                    filters={"user_id": f"eq.{user_id}", "assessment_id": f"eq.{analysis['assessment_id']}"},
                    order="created_at.asc",
                )
                analysis["freetext_entries"] = [
                    {
                        "question_key": ft.get("question_key"),
                        "question_text": ft.get("question_text"),
                        "response_text": (
                            decrypt_field(ft["encrypted_response"], ft["encryption_iv"], ft["encryption_tag"])
                            if ft.get("is_encrypted") and ft.get("encrypted_response")
                            else ft.get("sanitized_response", "")
                        ),
                        "was_pii_sanitized": ft.get("was_pii_sanitized", False),
                        "is_encrypted": ft.get("is_encrypted", False),
                    }
                    for ft in ft_rows
                ]
            except Exception:
                analysis["freetext_entries"] = []
            return analysis
    except SupabaseError as exc:
        if not exc.is_missing_table:
            raise

    # Fallback: read from completed user_assessments row if 024 table not yet created
    assess_rows = rest_select(
        "user_assessments",
        user_token,
        filters={
            "user_id": f"eq.{user_id}",
            "assessment_type": "eq.initial_onboarding",
            "status": "eq.completed",
        },
        select="id,user_id,total_score,who5_raw_score,who5_percentage,score_category,custom_responses,completed_at",
        order="completed_at.desc",
        limit=1,
    )
    if not assess_rows:
        return None

    row = assess_rows[0]
    custom = row.get("custom_responses") or {}
    snap = custom.get("assessmentAnalysisSnapshot")
    if isinstance(snap, dict):
        return snap

    raw_score = int(row.get("who5_raw_score") if row.get("who5_raw_score") is not None else (row.get("total_score") or 0))
    pct = int(row.get("who5_percentage") if row.get("who5_percentage") is not None else raw_score * 4)
    return {
        "id": None,
        "user_id": user_id,
        "assessment_id": row["id"],
        "who5_raw_score": raw_score,
        "who5_percentage": pct,
        "who5_category": row.get("score_category") or _who5_category(raw_score),
        "structured_signals": compute_structured_signals(custom),
        "roberta_emotion_scores": {"grouped_emotions": {}, "top_labels": []},
        "per_question_analyses": [],
        "dominant_emotions": [],
        "has_freetext": False,
        "freetext_count": 0,
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
        "analyzed_at": row.get("completed_at"),
    }
