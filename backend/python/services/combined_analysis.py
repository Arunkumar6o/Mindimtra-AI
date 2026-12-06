"""
Final Ranking / Combined Wellness Profile Engine

Combines three explicit, separated information sources:
  Source 1 – Assessment Analysis (WHO-5 score + deterministic MCQ signals + RoBERTa optional free-text)
  Source 2 – Chatbot Analysis (individual message RoBERTa + context-weighted full conversation analysis)
  Source 3 – Combined Synthesis (consistency/conflict analysis, data reliability & transparent
             rule-based non-clinical support classification)

Strict Non-Clinical Safeguards:
  - Never averages WHO-5 scores directly with RoBERTa probabilities.
  - Never treats emotion probabilities as clinical severity scores.
  - Never diagnoses any mental health condition or medical disorder.
  - Returns "Insufficient data for a reliable combined profile" when either required source
    (Assessment or Chatbot) is unavailable rather than fabricating a misleading ranking.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from config import settings
from services.assessment_analysis import get_latest_assessment_analysis
from services.chatbot_analysis import (
    analyze_complete_conversation,
    get_chatbot_messages_and_analyses,
)
from services.emotion_analyzer import ALL_GROUPS, VALENCE_MAP
from services.supabase_client import SupabaseError, rest_insert, rest_select

INSUFFICIENT_MESSAGE = "Insufficient data for a reliable combined profile"

DISCLAIMER = (
    "MindMitra provides non-clinical emotional well-being insights and self-care support. "
    "It does not diagnose depression, anxiety, or any mental health disorder, and does not "
    "replace evaluation by a licensed clinician."
)

RANKING_QUOTES: Dict[str, List[Dict[str, str]]] = {
    "Higher Support Needs": [
        {
            "quote": "You do not have to carry every heavy feeling by yourself—taking one slow breath and reaching out is a quiet act of courage.",
            "author": "MindMitra Care",
            "tone": "Comfort & Grounding",
        },
        {
            "quote": "Rest is not giving up; it is how your mind and body gather strength when the road feels steep.",
            "author": "MindMitra Care",
            "tone": "Gentle Rest",
        },
        {
            "quote": "Even on the stormiest days, small anchors—a calm exhale, a glass of water, a supportive voice—can steady you right where you are.",
            "author": "MindMitra Care",
            "tone": "Steady Support",
        },
    ],
    "Moderate Support Needs": [
        {
            "quote": "Small, consistent pauses each day gently quiet what feels overwhelming over time.",
            "author": "MindMitra Care",
            "tone": "Steady Rhythm",
        },
        {
            "quote": "Feelings are visitors passing through; noticing them with kindness gives you room to choose your next small step.",
            "author": "Thich Nhat Hanh (Adapted)",
            "tone": "Mindful Perspective",
        },
        {
            "quote": "Progress rarely happens all at once—five mindful minutes today still counts toward a calmer tomorrow.",
            "author": "MindMitra Care",
            "tone": "Balanced Encouragement",
        },
    ],
    "General Wellness Support": [
        {
            "quote": "Peace grows when we honor our daily rhythm—protecting moments of quiet gratitude alongside everyday goals.",
            "author": "MindMitra Care",
            "tone": "Sustained Vitality",
        },
        {
            "quote": "When you listen closely to how you feel, every calm habit becomes an anchor for lasting emotional resilience.",
            "author": "MindMitra Care",
            "tone": "Mindful Clarity",
        },
        {
            "quote": "Cherish the small bright moments—steady rest and reflection keep your inner compass clear.",
            "author": "MindMitra Care",
            "tone": "Inner Equilibrium",
        },
    ],
    "Insufficient Data": [
        {
            "quote": "Every check-in helps turn scattered feelings into clearer patterns—start with a single honest reflection whenever you are ready.",
            "author": "MindMitra Care",
            "tone": "Gentle Beginning",
        },
        {
            "quote": "Taking a minute to notice how you feel right now is already a meaningful step toward emotional clarity.",
            "author": "MindMitra Care",
            "tone": "Warm Awareness",
        },
    ],
}


def _who5_interpretation(raw_score: int, pct: int, category: str) -> str:
    if raw_score >= 19:
        return (
            f"WHO-5 score is {raw_score}/25 ({pct}% — {category}), reflecting strong overall vitality "
            "and positive daily equilibrium over the past two weeks."
        )
    if raw_score <= 12:
        return (
            f"WHO-5 score is {raw_score}/25 ({pct}% — {category}), indicating lowered emotional "
            "energy and vitality over the past two weeks; gentle restorative support is recommended."
        )
    return (
        f"WHO-5 score is {raw_score}/25 ({pct}% — {category}), reflecting a moderate baseline with "
        "opportunities to strengthen rest and stress recovery."
    )


def compute_final_ranking(
    user_id: str,
    user_token: str,
    persist: bool = True,
) -> Dict[str, Any]:
    """Generate and optionally store a timestamped Final Ranking snapshot for the user."""
    # Source 1: Assessment Analysis
    assessment_analysis = get_latest_assessment_analysis(user_id, user_token)

    # Source 2: Chatbot Analysis (ensure up-to-date holistic conversation analysis if messages exist)
    chat_bundle = get_chatbot_messages_and_analyses(user_id, user_token)
    user_chat_messages = [m for m in chat_bundle["messages"] if m.get("role") == "user"]
    conversation_analysis = chat_bundle.get("latest_conversation_analysis")

    if user_chat_messages and (
        not conversation_analysis
        or int(conversation_analysis.get("message_count_analyzed", 0)) < len(user_chat_messages)
    ):
        conv_res = analyze_complete_conversation(user_id, user_token, use_gemini_summary=True)
        if conv_res.get("has_conversation_data"):
            conversation_analysis = conv_res["analysis"]

    has_assessment = assessment_analysis is not None
    has_chatbot = bool(conversation_analysis and int(conversation_analysis.get("message_count_analyzed", 0)) >= 1)

    who5_raw = int(assessment_analysis["who5_raw_score"]) if has_assessment else None
    who5_pct = int(assessment_analysis["who5_percentage"]) if has_assessment else None
    who5_cat = str(assessment_analysis["who5_category"]) if has_assessment else None

    assess_groups = (
        (assessment_analysis.get("roberta_emotion_scores") or {}).get("grouped_emotions") or {}
        if has_assessment
        else {}
    )
    chat_groups = (conversation_analysis.get("grouped_emotions") or {}) if has_chatbot else {}

    data_availability = {
        "has_assessment": has_assessment,
        "has_who5": who5_raw is not None,
        "has_assessment_freetext": bool(assessment_analysis.get("has_freetext")) if has_assessment else False,
        "assessment_freetext_count": int(assessment_analysis.get("freetext_count", 0)) if has_assessment else 0,
        "has_chatbot_data": has_chatbot,
        "chatbot_message_count": int(conversation_analysis.get("message_count_analyzed", 0)) if has_chatbot else 0,
    }

    source1_profile = (
        {
            "available": True,
            "assessment_id": assessment_analysis.get("assessment_id"),
            "who5": {
                "raw_score": who5_raw,
                "percentage": who5_pct,
                "category": who5_cat,
                "interpretation": _who5_interpretation(who5_raw, who5_pct, who5_cat),
            },
            "structured_signals": assessment_analysis.get("structured_signals") or {},
            "roberta_freetext": {
                "has_freetext": bool(assessment_analysis.get("has_freetext")),
                "freetext_count": int(assessment_analysis.get("freetext_count", 0)),
                "dominant_emotions": assessment_analysis.get("dominant_emotions") or [],
                "grouped_emotions": assess_groups,
                "per_question_analyses": assessment_analysis.get("per_question_analyses") or [],
            },
            "analyzed_at": assessment_analysis.get("analyzed_at"),
        }
        if has_assessment
        else {
            "available": False,
            "note": "Initial wellness assessment has not been completed yet.",
        }
    )

    source2_profile = (
        {
            "available": True,
            "conversation_id": conversation_analysis.get("conversation_id"),
            "message_count_analyzed": int(conversation_analysis.get("message_count_analyzed", 0)),
            "dominant_emotions": conversation_analysis.get("dominant_emotions") or [],
            "frequent_emotions": conversation_analysis.get("frequent_emotions") or [],
            "positive_negative_balance": conversation_analysis.get("positive_negative_balance") or {},
            "emotional_shifts": conversation_analysis.get("emotional_shifts") or {},
            "recurring_themes": conversation_analysis.get("recurring_themes") or [],
            "grouped_emotions": chat_groups,
            "summary": conversation_analysis.get("summary") or "",
            "analyzed_at": conversation_analysis.get("analyzed_at"),
        }
        if has_chatbot
        else {
            "available": False,
            "note": "No companion conversation messages analyzed yet.",
        }
    )

    # Check sufficiency: Both Assessment AND Chatbot data must be present for Final Ranking
    is_sufficient_data = has_assessment and has_chatbot

    if not is_sufficient_data:
        missing_parts = []
        if not has_assessment:
            missing_parts.append("the initial wellness assessment")
        if not has_chatbot:
            missing_parts.append("at least one AI Companion conversation reflection")

        combined_profile = {
            "status_message": INSUFFICIENT_MESSAGE,
            "explanation": (
                f"{INSUFFICIENT_MESSAGE}. Please complete {' and '.join(missing_parts)} "
                "so both assessment context and conversational patterns can be evaluated together."
            ),
            "combined_emotions": assess_groups or chat_groups,
            "frequently_detected_emotions": source2_profile.get("frequent_emotions", []),
            "consistent_patterns": [],
            "differences_and_conflicts": [],
            "calculation_rules_applied": [],
            "recommended_next_steps": [
                "Complete your initial wellness assessment (if not yet submitted)."
                if not has_assessment
                else "Share a few thoughts in your AI Companion chat to enable cross-source pattern analysis.",
                "Use Mood Tracking or MY MIRROR to build consistent emotional check-ins.",
            ],
            "matched_quotes": RANKING_QUOTES["Insufficient Data"],
            "disclaimer": DISCLAIMER,
        }

        ranking_payload = {
            "user_id": user_id,
            "assessment_id": assessment_analysis.get("assessment_id") if has_assessment else None,
            "assessment_analysis_id": assessment_analysis.get("id") if has_assessment else None,
            "conversation_id": conversation_analysis.get("conversation_id") if has_chatbot else None,
            "conversation_analysis_id": conversation_analysis.get("id") if has_chatbot else None,
            "support_category": "Insufficient Data",
            "is_sufficient_data": False,
            "data_confidence_level": "Insufficient",
            "who5_raw_score": who5_raw,
            "who5_percentage": who5_pct,
            "who5_category": who5_cat,
            "data_availability": data_availability,
            "assessment_profile": source1_profile,
            "chatbot_profile": source2_profile,
            "combined_profile": combined_profile,
            "model_identifier": settings.ROBERTA_MODEL_NAME,
            "model_version": settings.ROBERTA_MODEL_VERSION,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        return _maybe_persist_and_attach_delta(ranking_payload, user_id, user_token, persist=persist)

    # ------------------------------------------------------------------
    # Source 3: Transparent Cross-Source Rule Evaluation (Both Sources Available)
    # ------------------------------------------------------------------
    calculation_rules: List[Dict[str, Any]] = []
    support_points = 0.0

    # Rule 1: Official WHO-5 Well-Being Band (measured separately, never averaged with RoBERTa)
    if who5_raw <= 12:
        pts = 2.5
        reason = f"WHO-5 is in the Low Well-being range ({who5_raw}/25, {who5_pct}%)."
    elif who5_raw <= 18:
        pts = 1.2
        reason = f"WHO-5 is in the Moderate Well-being range ({who5_raw}/25, {who5_pct}%)."
    else:
        pts = 0.2
        reason = f"WHO-5 is in the High Well-being range ({who5_raw}/25, {who5_pct}%)."
    support_points += pts
    calculation_rules.append({"rule": "WHO-5 Well-Being Baseline", "weight": pts, "detail": reason})

    # Rule 2: Deterministic Structured Assessment Signals (sleep, stress frequency, concentration, challenges)
    structured = assessment_analysis.get("structured_signals") or {}
    burden_score = float(structured.get("structured_burden_score") or 0.0)
    struct_pts = round(min(1.5, burden_score * 0.35), 2)
    support_points += struct_pts
    calculation_rules.append({
        "rule": "Structured Lifestyle & Stress Context",
        "weight": struct_pts,
        "detail": (
            f"Structured check-in burden assessed as {structured.get('structured_burden_level', 'Low')} "
            f"(sleep, stress frequency, and daily challenges)."
        ),
    })

    # Rule 3: RoBERTa Optional Assessment Free-Text Signal
    assess_distress_pct = sum(
        float(assess_groups.get(g, 0.0)) for g, v in VALENCE_MAP.items() if v == "distress"
    )
    assess_pos_pct = sum(
        float(assess_groups.get(g, 0.0)) for g, v in VALENCE_MAP.items() if v == "positive"
    )
    if data_availability["has_assessment_freetext"]:
        if assess_distress_pct >= 55.0:
            ft_pts = 1.2
        elif assess_distress_pct >= 32.0:
            ft_pts = 0.7
        else:
            ft_pts = 0.1
        support_points += ft_pts
        calculation_rules.append({
            "rule": "Assessment Descriptive RoBERTa Signal",
            "weight": ft_pts,
            "detail": (
                f"Optional descriptive answers showed {round(assess_distress_pct, 1)}% distress-related "
                f"and {round(assess_pos_pct, 1)}% positive emotional expression."
            ),
        })
    else:
        calculation_rules.append({
            "rule": "Assessment Descriptive RoBERTa Signal",
            "weight": 0.0,
            "detail": "Optional free-text questions were skipped; no penalty applied.",
        })

    # Rule 4: Context-Weighted Chatbot RoBERTa Conversation Pattern
    chat_balance = conversation_analysis.get("positive_negative_balance") or {}
    chat_distress_pct = float(chat_balance.get("distress_percent") or 0.0)
    chat_pos_pct = float(chat_balance.get("positive_percent") or 0.0)
    chat_shifts = conversation_analysis.get("emotional_shifts") or {}
    shift_dir = chat_shifts.get("direction", "")

    if chat_distress_pct >= 55.0:
        chat_pts = 1.8
    elif chat_distress_pct >= 32.0:
        chat_pts = 1.0
    else:
        chat_pts = 0.2

    if shift_dir == "Increasing Emotional Strain":
        chat_pts = round(chat_pts + 0.3, 2)
    elif shift_dir == "Easing / Calming Shift":
        chat_pts = round(max(0.0, chat_pts - 0.2), 2)

    support_points += chat_pts
    calculation_rules.append({
        "rule": "Chatbot Conversation RoBERTa Pattern",
        "weight": chat_pts,
        "detail": (
            f"Across {data_availability['chatbot_message_count']} weighted message(s): "
            f"{round(chat_distress_pct, 1)}% distress-oriented, {round(chat_pos_pct, 1)}% positive "
            f"(Trajectory: {shift_dir})."
        ),
    })

    # Combined Cross-Source Emotion Distribution (only combining RoBERTa emotion groups, NEVER mixing WHO-5)
    combined_emotions: Dict[str, float] = {}
    if data_availability["has_assessment_freetext"] and assess_groups:
        msg_n = data_availability["chatbot_message_count"]
        chat_share = min(0.75, max(0.5, msg_n / (msg_n + data_availability["assessment_freetext_count"])))
        assess_share = 1.0 - chat_share
        for grp in ALL_GROUPS:
            combined_emotions[grp] = round(
                float(chat_groups.get(grp, 0.0)) * chat_share
                + float(assess_groups.get(grp, 0.0)) * assess_share,
                2,
            )
    else:
        combined_emotions = {grp: round(float(chat_groups.get(grp, 0.0)), 2) for grp in ALL_GROUPS}

    # Consistency & Conflicting Signals Analysis
    consistent_patterns: List[str] = []
    conflicting_signals: List[str] = []

    assess_dominant = set(assessment_analysis.get("dominant_emotions") or [])
    chat_dominant = set(conversation_analysis.get("dominant_emotions") or [])
    shared_dominant = sorted(assess_dominant.intersection(chat_dominant))
    if shared_dominant:
        consistent_patterns.append(
            f"Both assessment reflections and chatbot messages highlighted {', '.join(shared_dominant)}."
        )

    # Check alignment between WHO-5 vitality & chatbot expression
    if who5_raw <= 12 and chat_distress_pct >= 38.0:
        consistent_patterns.append(
            "Lower WHO-5 vitality aligns with recurring stress or emotional strain in recent chats."
        )
    elif who5_raw >= 19 and chat_distress_pct < 30.0:
        consistent_patterns.append(
            "Strong WHO-5 vitality aligns with steady, balanced expression in companion conversations."
        )

    if who5_raw >= 19 and chat_distress_pct >= 45.0:
        conflicting_signals.append(
            f"WHO-5 reflects High Well-being ({who5_pct}%), while recent companion messages show elevated distress ({round(chat_distress_pct, 1)}%). Recent acute stressors may be emerging."
        )
    elif who5_raw <= 12 and chat_pos_pct >= 45.0:
        conflicting_signals.append(
            f"WHO-5 indicates Low two-week vitality ({who5_pct}%), whereas companion chat expresses positive or hopeful moments ({round(chat_pos_pct, 1)}%)."
        )

    if data_availability["has_assessment_freetext"]:
        if (assess_distress_pct >= 50.0 and chat_pos_pct >= 45.0) or (
            assess_pos_pct >= 45.0 and chat_distress_pct >= 50.0
        ):
            conflicting_signals.append(
                "Emotional tone shifted noticeably between assessment free-text answers and ongoing chat messages."
            )

    if not consistent_patterns and not conflicting_signals:
        consistent_patterns.append(
            "Assessment context and companion reflections show mild everyday emotional variation without strong divergence."
        )

    # Support Category Determination via Transparent Rules
    if support_points >= 4.2 or (who5_raw <= 10 and chat_distress_pct >= 45.0):
        support_category = "Higher Support Needs"
    elif support_points >= 2.2:
        support_category = "Moderate Support Needs"
    else:
        support_category = "General Wellness Support"

    # Data Confidence Assessment
    if (
        data_availability["chatbot_message_count"] >= 4
        and data_availability["has_assessment_freetext"]
        and not conflicting_signals
    ):
        confidence_level = "High"
    elif data_availability["chatbot_message_count"] >= 2 and len(conflicting_signals) <= 1:
        confidence_level = "Moderate"
    else:
        confidence_level = "Low"

    top_combined = sorted(combined_emotions.items(), key=lambda kv: kv[1], reverse=True)
    dominant_summary = ", ".join(g for g, p in top_combined[:2] if p > 0) or "Balanced"

    explanation = (
        f"Your current profile suggests {support_category} based on your well-being index "
        f"({who5_raw}/25, {who5_pct}%), daily habits, and emotional themes led by {dominant_summary}."
    )

    if support_category == "Higher Support Needs":
        recommended_steps = [
            "Consider scheduling a confidential session or checking specialist options in Therapy Contact.",
            "If you feel overwhelmed right now, 24/7 confidential helplines (KIRAN 1800-599-0019 / Tele-MANAS 14416) are immediately available.",
            "Try a slow 4-7-8 breathing pause or 5-4-3-2-1 grounding in MY MIRROR to ease immediate strain.",
        ]
    elif support_category == "Moderate Support Needs":
        recommended_steps = [
            "Practice a 5-minute calming breathing or progressive muscle relaxation session today.",
            "Use MY MIRROR journaling to unpack recurring stressors noted in your conversations.",
            "Keep tracking daily mood & sleep habits in Mood Tracking and Goals.",
        ]
    else:
        recommended_steps = [
            "Continue your current restful routines and daily wellness habits in Goals.",
            "Use brief gratitude reflections in MY MIRROR to sustain positive emotional balance.",
            "Check in with your AI Companion whenever daily pressures shift.",
        ]

    combined_profile = {
        "status_message": support_category,
        "explanation": explanation,
        "rule_score": round(support_points, 2),
        "rule_max_score": 7.2,
        "combined_emotions": combined_emotions,
        "frequently_detected_emotions": source2_profile.get("frequent_emotions", []),
        "consistent_patterns": consistent_patterns,
        "differences_and_conflicts": conflicting_signals,
        "calculation_rules_applied": calculation_rules,
        "recommended_next_steps": recommended_steps,
        "matched_quotes": RANKING_QUOTES.get(support_category, RANKING_QUOTES["Moderate Support Needs"]),
        "disclaimer": DISCLAIMER,
    }

    ranking_payload = {
        "user_id": user_id,
        "assessment_id": assessment_analysis.get("assessment_id"),
        "assessment_analysis_id": assessment_analysis.get("id"),
        "conversation_id": conversation_analysis.get("conversation_id"),
        "conversation_analysis_id": conversation_analysis.get("id"),
        "support_category": support_category,
        "is_sufficient_data": True,
        "data_confidence_level": confidence_level,
        "who5_raw_score": who5_raw,
        "who5_percentage": who5_pct,
        "who5_category": who5_cat,
        "data_availability": data_availability,
        "assessment_profile": source1_profile,
        "chatbot_profile": source2_profile,
        "combined_profile": combined_profile,
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    return _maybe_persist_and_attach_delta(ranking_payload, user_id, user_token, persist=persist)


def _maybe_persist_and_attach_delta(
    ranking_payload: Dict[str, Any],
    user_id: str,
    user_token: str,
    persist: bool,
) -> Dict[str, Any]:
    previous_snapshot: Optional[Dict[str, Any]] = None
    try:
        prev_rows = rest_select(
            "final_wellness_rankings",
            user_token,
            filters={"user_id": f"eq.{user_id}"},
            order="created_at.desc",
            limit=1,
        )
        if prev_rows:
            previous_snapshot = prev_rows[0]
    except SupabaseError:
        pass

    progress = _compute_progress(previous_snapshot, ranking_payload)
    ranking_payload["combined_profile"]["progress_since_previous"] = progress

    pending_migrations: List[str] = []
    if persist and ranking_payload["is_sufficient_data"]:
        try:
            inserted = rest_insert("final_wellness_rankings", user_token, ranking_payload)
            if inserted:
                ranking_payload["id"] = inserted[0].get("id")
        except SupabaseError as exc:
            if exc.is_missing_table:
                pending_migrations.append("025_chatbot_and_final_ranking_tables.sql")
            else:
                raise

        # Also persist a compatibility mirror inside public.emotional_analyses
        # so ranking snapshots and matched quotes are stored in live Supabase even before migration 025 runs.
        try:
            conv_id = ranking_payload.get("conversation_id")
            rule_val = float((ranking_payload.get("combined_profile") or {}).get("rule_score") or 2.0)
            compat_score = round(min(10.0, max(1.0, (rule_val / 7.2) * 9.0 + 1.0)), 1)
            chat_bal = (ranking_payload.get("chatbot_profile") or {}).get("positive_negative_balance") or {}
            distress_pct = float(chat_bal.get("distress_percent") or 25.0)
            pos_pct = float(chat_bal.get("positive_percent") or 40.0)
            compat_dims = {
                "anxiety_stress": max(1, min(10, round(distress_pct / 10))),
                "sadness_grief": max(1, min(10, round(distress_pct / 12))),
                "anger_frustration": 2,
                "fear_vulnerability": max(1, min(10, round(distress_pct / 14))),
                "positive_emotion": max(1, min(10, round(pos_pct / 10))),
                "emotional_stability": max(1, min(10, 10 - round(distress_pct / 12))),
            }
            mirror_row = {
                "user_id": user_id,
                "conversation_id": conv_id,
                "overall_score": compat_score,
                "concern_level": ranking_payload["support_category"],
                "dominant_emotions": (ranking_payload.get("chatbot_profile") or {}).get("dominant_emotions") or [],
                "dimensions": compat_dims,
                "summary": (ranking_payload.get("combined_profile") or {}).get("explanation") or "",
                "key_indicators": (ranking_payload.get("combined_profile") or {}).get("consistent_patterns") or [],
                "trend": "stable",
                "messages_analyzed_count": int(
                    (ranking_payload.get("data_availability") or {}).get("chatbot_message_count") or 0
                ),
                "classifier_messages_count": 0,
                "companion_messages_count": int(
                    (ranking_payload.get("data_availability") or {}).get("chatbot_message_count") or 0
                ),
                "roberta_snapshot": {
                    "final_ranking_snapshot": ranking_payload,
                },
            }
            rest_insert("emotional_analyses", user_token, mirror_row)
        except Exception:
            pass

    return {
        "success": True,
        "ranking": ranking_payload,
        "previous_ranking": previous_snapshot,
        "pending_migrations": pending_migrations,
    }


def _compute_progress(
    previous_snapshot: Optional[Dict[str, Any]],
    current_ranking: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    if not previous_snapshot or not previous_snapshot.get("is_sufficient_data") or not current_ranking.get("is_sufficient_data"):
        return None

    prev_rule = float((previous_snapshot.get("combined_profile") or {}).get("rule_score", 0.0))
    curr_rule = float((current_ranking.get("combined_profile") or {}).get("rule_score", 0.0))
    delta = round(curr_rule - prev_rule, 2)

    direction = (
        "Easing Support Load"
        if delta <= -0.35
        else "Increased Support Signals"
        if delta >= 0.35
        else "Steady Profile"
    )
    return {
        "previous_category": previous_snapshot.get("support_category"),
        "previous_created_at": previous_snapshot.get("created_at"),
        "rule_score_delta": delta,
        "direction": direction,
    }


def get_latest_and_history_rankings(
    user_id: str,
    user_token: str,
    limit: int = 10,
) -> Dict[str, Any]:
    """Retrieve stored Final Ranking snapshots for the user (does not fabricate dummy data)."""
    try:
        rows = rest_select(
            "final_wellness_rankings",
            user_token,
            filters={"user_id": f"eq.{user_id}"},
            order="created_at.desc",
            limit=limit,
        )
        if rows:
            latest = rows[0]
            prev = rows[1] if len(rows) > 1 else None
            if prev and latest.get("combined_profile") and not latest["combined_profile"].get("progress_since_previous"):
                latest["combined_profile"]["progress_since_previous"] = _compute_progress(prev, latest)
            return {
                "success": True,
                "latest": latest,
                "history": rows,
                "pending_migrations": [],
            }
    except SupabaseError as exc:
        if exc.is_missing_table:
            # Read fallback snapshot from public.emotional_analyses if migration 025 hasn't run yet
            try:
                compat_rows = rest_select(
                    "emotional_analyses",
                    user_token,
                    filters={"user_id": f"eq.{user_id}"},
                    order="created_at.desc",
                    limit=limit,
                )
                snaps = []
                for row in compat_rows:
                    rs = row.get("roberta_snapshot") or {}
                    snap = rs.get("final_ranking_snapshot")
                    if isinstance(snap, dict) and snap.get("support_category"):
                        snaps.append(snap)
                if snaps:
                    return {
                        "success": True,
                        "latest": snaps[0],
                        "history": snaps,
                        "pending_migrations": ["025_chatbot_and_final_ranking_tables.sql"],
                    }
            except Exception:
                pass
            return {
                "success": True,
                "latest": None,
                "history": [],
                "pending_migrations": ["025_chatbot_and_final_ranking_tables.sql"],
            }
        raise

    return {
        "success": True,
        "latest": None,
        "history": [],
        "pending_migrations": [],
    }
