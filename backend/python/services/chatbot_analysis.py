"""
Chatbot Emotion Analysis Service

Implements two levels of chatbot analysis powered by the shared RoBERTa model:
  A. Individual Message Analysis:
     - Scrubs PII, encrypts message content with AES-256-GCM in `public.messages`
     - Analyzes each user message asynchronously (or synchronously when requested)
     - Stores per-message probabilities, reliability, and timestamps in `message_emotion_analyses`
  B. Complete Conversation Analysis:
     - Retrieves full conversation history for the authenticated user
     - Context- & reliability-weighted aggregation (word length, repetition dampening,
       model confidence, and temporal shift detection — NOT naive simple averaging)
     - Identifies recurring themes, positive/distress patterns, and emotional shifts
     - Uses Gemini optionally strictly for conversational summarization (never replaces RoBERTa)
     - Stores historical snapshot in `conversation_emotion_analyses`
"""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import difflib
import re
from typing import Any, Dict, List, Optional
import requests

from config import settings
from services.emotion_analyzer import ALL_GROUPS, VALENCE_MAP, analyze_text_emotions
from services.supabase_client import (
    SupabaseError,
    rest_delete,
    rest_insert,
    rest_patch,
    rest_select,
)
from utils.crypto_utils import decrypt_field, encrypt_field
from utils.pii_sanitizer import sanitize_pii

# Background thread pool for non-blocking per-message RoBERTa analysis
_analysis_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="roberta-msg")


def _extract_plaintext_from_message(msg_row: Dict[str, Any]) -> str:
    """Safely obtain plaintext for authorized user via AES-256-GCM decryption or fallback."""
    if msg_row.get("is_encrypted") and msg_row.get("encrypted_content"):
        try:
            decrypted = decrypt_field(
                msg_row["encrypted_content"],
                msg_row["encryption_iv"],
                msg_row["encryption_tag"],
            )
            if decrypted:
                return decrypted
        except Exception:
            pass
    return msg_row.get("content") or msg_row.get("sanitized_content") or ""


def get_or_create_active_conversation(user_id: str, user_token: str) -> str:
    """Resolve user's active conversation ID or create a new one under RLS."""
    existing = rest_select(
        "conversations",
        user_token,
        filters={"user_id": f"eq.{user_id}", "status": "eq.active"},
        select="id",
        order="updated_at.desc",
        limit=1,
    )
    if existing:
        return existing[0]["id"]

    created = rest_insert(
        "conversations",
        user_token,
        {
            "user_id": user_id,
            "title": "MindMitra Companion Session",
            "status": "active",
        },
    )
    if not created:
        raise RuntimeError("Could not initialize conversation thread.")
    return created[0]["id"]


def generate_companion_reply(
    sanitized_user_message: str,
    style: str = "empathetic",
    recent_context: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Generate an empathetic AI Companion reply via Gemini (with safe fallback)."""
    reply_text = ""
    suggested_actions = [
        "Log this reflection in Mood Tracker",
        "Try a 2-minute Guided Breathing session",
        "Visit MY MIRROR for journaling",
    ]
    model_used = "mindmitra-fallback"

    if settings.GEMINI_API_KEY:
        style_map = {
            "gentle": "Use a gentle, soothing, soft grounding tone with calming presence.",
            "direct": "Be clear, supportive, and structured with practical coping steps.",
            "reflective": "Ask gentle, thoughtful questions that help the user explore their feelings.",
            "empathetic": "Respond with genuine empathy, warmth, and non-judgmental validation.",
        }
        style_instruction = style_map.get(style, style_map["empathetic"])
        context_block = ""
        if recent_context:
            context_block = "Recent conversation context:\n" + "\n".join(recent_context[-4:]) + "\n\n"

        prompt = (
            f"You are MindMitra, a compassionate and supportive emotional well-being companion.\n"
            f"Guidance style: {style_instruction}\n"
            f"{context_block}"
            f"User message: \"{sanitized_user_message}\"\n\n"
            "Instructions:\n"
            "1. Respond with empathy, warmth, and non-judgmental emotional support in 2 concise paragraphs.\n"
            "2. Do NOT clinically diagnose any mental health condition or prescribe treatment.\n"
            "3. At the end on a new line include 3 short action chips:\n"
            "SUGGESTIONS: [Short action 1 | Short action 2 | Short action 3]"
        )

        for candidate_model in ("gemini-1.5-flash", "gemini-2.0-flash", "gemini-2.5-flash"):
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate_model}:generateContent?key={settings.GEMINI_API_KEY}"
                resp = requests.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 500},
                    },
                    timeout=12,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    raw = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [{}])[0]
                        .get("text", "")
                    )
                    if raw:
                        full_text = raw.strip()
                        match = re.search(r"SUGGESTIONS:\s*\[([^\]]+)\]", full_text, re.IGNORECASE)
                        if match:
                            parsed = [s.strip() for s in match.group(1).split("|") if s.strip()]
                            if parsed:
                                suggested_actions = parsed[:3]
                            full_text = re.sub(r"SUGGESTIONS:\s*\[([^\]]+)\]", "", full_text, flags=re.IGNORECASE).strip()
                        reply_text = full_text
                        model_used = candidate_model
                        break
            except Exception:
                continue

    if not reply_text:
        lower = sanitized_user_message.lower()
        if any(w in lower for w in ("anxious", "anxiety", "overwhelm", "stress", "worried", "panic")):
            reply_text = (
                "Thank you for sharing how heavy things feel right now. Feeling overwhelmed when pressure builds "
                "up is a very real response. Taking a few slow, steady exhales can give your nervous system room to settle.\n\n"
                "What feels like the single smallest thing you could take off your plate right now?"
            )
            suggested_actions = ["Start 4-7-8 Breathing", "Try 5-4-3-2-1 Grounding", "Break task into one small step"]
        elif any(w in lower for w in ("sad", "alone", "lonely", "down", "tired", "exhausted", "cry")):
            reply_text = (
                "I hear how draining this feels, and your feelings deserve care without judgment. You don't have to "
                "figure everything out at once.\n\n"
                "What gentle activity would bring you even a small sense of comfort in this moment?"
            )
            suggested_actions = ["Take a quiet pause", "Write in MY MIRROR", "Reach out to someone you trust"]
        else:
            reply_text = (
                "Thank you for opening up and sharing what's on your mind. Checking in with yourself like this is "
                "a meaningful way to stay grounded.\n\n"
                "Notice how your breathing and body feel right now—would you like to explore that thought a little more?"
            )

    return {
        "response": reply_text,
        "suggested_actions": suggested_actions,
        "model_used": model_used,
    }


def save_encrypted_message(
    user_id: str,
    user_token: str,
    conversation_id: str,
    role: str,
    source: str,
    raw_content: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Encrypt message content via AES-256-GCM + store scrubbed text cleanly in `public.messages`."""
    pii = sanitize_pii(raw_content)
    enc = encrypt_field(raw_content)

    row_payload = {
        "conversation_id": conversation_id,
        "user_id": user_id,
        "role": role,
        "source": source,
        "content": None,  # Raw plaintext is never stored in plain `content` when encrypted
        "encrypted_content": enc["ciphertext"],
        "encryption_iv": enc["iv"],
        "encryption_tag": enc["tag"],
        "encryption_version": 1,
        "is_encrypted": True,
        "is_sanitized": True,
        "sanitized_content": pii["sanitized"],
        "metadata": metadata or {},
    }

    inserted = rest_insert("messages", user_token, row_payload)
    saved = inserted[0] if inserted else row_payload
    return {
        "message_row": saved,
        "scrubbed_text": pii["sanitized"],
        "pii_protected": pii["was_sanitized"],
        "pii_entities": pii["entities"],
    }


def analyze_individual_message(
    user_id: str,
    user_token: str,
    message_id: str,
    conversation_id: str,
    raw_text: str,
) -> Dict[str, Any]:
    """
    Level A: Analyze one chatbot user message via shared RoBERTa model, update message metadata,
    and persist historical `message_emotion_analyses` record.
    """
    roberta_res = analyze_text_emotions(raw_text)

    # Update parent `messages` row with detected top emotion & confidence
    try:
        rest_patch(
            "messages",
            user_token,
            filters={"id": f"eq.{message_id}", "user_id": f"eq.{user_id}"},
            values={
                "detected_emotion": roberta_res["primary_emotion"],
                "emotion_confidence": roberta_res["confidence"],
                "sanitized_content": roberta_res["scrubbed_text"],
                "is_sanitized": True,
            },
        )
    except Exception:
        pass

    analysis_row = {
        "user_id": user_id,
        "conversation_id": conversation_id,
        "message_id": message_id,
        "is_sanitized": True,
        "was_pii_sanitized": roberta_res["pii_protected"],
        "pii_entities": roberta_res["pii_entities"],
        "primary_emotion": roberta_res["primary_emotion"],
        "raw_top_label": roberta_res["raw_top_label"],
        "confidence_score": roberta_res["confidence"],
        "reliability_score": roberta_res["reliability_score"],
        "emotion_probabilities": roberta_res["emotion_probabilities"],
        "grouped_emotions": roberta_res["emotions_breakdown"],
        "extracted_themes": roberta_res["extracted_keywords"],
        "model_identifier": roberta_res["model_identifier"],
        "model_version": roberta_res["model_version"],
        "analyzed_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        inserted = rest_insert(
            "message_emotion_analyses",
            user_token,
            analysis_row,
            upsert_conflict="message_id",
        )
        if inserted:
            analysis_row["id"] = inserted[0].get("id")
    except SupabaseError as exc:
        if not exc.is_missing_table:
            raise

    return {
        **analysis_row,
        "top_labels": roberta_res["top_labels"],
        "inference_time_ms": roberta_res["inference_time_ms"],
        "empathetic_insight": roberta_res["empathetic_insight"],
    }


def schedule_background_message_analysis(
    user_id: str,
    user_token: str,
    message_id: str,
    conversation_id: str,
    raw_text: str,
) -> None:
    """Run Level A message analysis asynchronously so chatbot replies are never interrupted."""

    def _task():
        try:
            analyze_individual_message(
                user_id=user_id,
                user_token=user_token,
                message_id=message_id,
                conversation_id=conversation_id,
                raw_text=raw_text,
            )
        except Exception as exc:
            # Log error type only — never log raw user text
            print(f"[Background Message Analysis] Warning ({type(exc).__name__})")

    _analysis_executor.submit(_task)


def _generate_conversation_summary_with_gemini(
    sanitized_messages: List[str],
    dominant_emotions: List[str],
    frequent_emotions: List[Dict[str, Any]],
    shift_direction: str,
    themes: List[str],
) -> Optional[str]:
    """Use Gemini strictly for conversational synthesis grounded in RoBERTa results."""
    if not settings.GEMINI_API_KEY or not sanitized_messages:
        return None

    snippets = "\n".join(f"- {m[:220]}" for m in sanitized_messages[-8:])
    prompt = (
        "You are an empathetic emotional well-being summarizer for MindMitra.\n"
        "Summarize ONLY the patterns below in 2-3 clear, supportive, non-clinical sentences.\n"
        "Do NOT diagnose any medical or psychiatric condition. Do NOT invent scores.\n"
        f"RoBERTa Dominant Patterns: {', '.join(dominant_emotions)}\n"
        f"Top Frequent Emotions: {', '.join(e['label'] for e in frequent_emotions[:4])}\n"
        f"Emotional Trajectory: {shift_direction}\n"
        f"Recurring Topics: {', '.join(themes[:6]) if themes else 'General daily reflection'}\n"
        f"Recent PII-scrubbed user expressions:\n{snippets}"
    )

    for candidate in ("gemini-1.5-flash", "gemini-2.0-flash", "gemini-2.5-flash"):
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent?key={settings.GEMINI_API_KEY}"
            resp = requests.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.3, "maxOutputTokens": 220},
                },
                timeout=10,
            )
            if resp.status_code == 200:
                text = (
                    resp.json()
                    .get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                if text:
                    return text.strip()
        except Exception:
            continue
    return None


def analyze_complete_conversation(
    user_id: str,
    user_token: str,
    conversation_id: Optional[str] = None,
    use_gemini_summary: bool = True,
) -> Dict[str, Any]:
    """
    Level B: Analyze a complete user conversation holistically using context-,
    length-, repetition-, and reliability-weighted aggregation of RoBERTa outputs.
    """
    filters: Dict[str, str] = {"user_id": f"eq.{user_id}", "role": "eq.user"}
    if conversation_id:
        filters["conversation_id"] = f"eq.{conversation_id}"

    user_messages = rest_select(
        "messages",
        user_token,
        filters=filters,
        order="created_at.asc",
    )

    if not user_messages:
        return {
            "success": True,
            "has_conversation_data": False,
            "analysis": None,
            "message": "No chatbot messages found for analysis yet.",
        }

    target_conv_id = conversation_id or user_messages[-1]["conversation_id"]

    # Load existing Level A analyses for these messages
    existing_map: Dict[str, Dict[str, Any]] = {}
    try:
        msg_analyses = rest_select(
            "message_emotion_analyses",
            user_token,
            filters={"user_id": f"eq.{user_id}"},
            order="analyzed_at.asc",
        )
        for ma in msg_analyses:
            existing_map[ma["message_id"]] = ma
    except SupabaseError as exc:
        if not exc.is_missing_table:
            raise

    analyzed_items: List[Dict[str, Any]] = []
    seen_texts: List[str] = []

    for idx, msg in enumerate(user_messages):
        msg_id = msg["id"]
        conv_id = msg["conversation_id"]
        sanitized_text = msg.get("sanitized_content")
        if not sanitized_text:
            plain = _extract_plaintext_from_message(msg)
            sanitized_text = sanitize_pii(plain)["sanitized"]

        if not sanitized_text.strip():
            continue

        cached = existing_map.get(msg_id)
        if not cached:
            # Compute using shared RoBERTa singleton cleanly
            cached = analyze_individual_message(
                user_id=user_id,
                user_token=user_token,
                message_id=msg_id,
                conversation_id=conv_id,
                raw_text=sanitized_text,
            )

        normalized = re.sub(r"[^a-z0-9 ]", "", sanitized_text.lower()).strip()
        near_duplicates = sum(
            1
            for prev in seen_texts
            if prev == normalized
            or (normalized and prev and difflib.SequenceMatcher(None, prev, normalized).ratio() >= 0.88)
        )
        seen_texts.append(normalized)

        word_count = len(sanitized_text.split())
        length_weight = min(1.35, max(0.35, word_count / 12.0))
        repetition_weight = 1.0 / (1.0 + 0.75 * near_duplicates)
        reliability_weight = float(cached.get("reliability_score") or 0.75)
        recency_weight = 0.8 + 0.4 * (idx / max(1, len(user_messages) - 1))

        effective_weight = round(
            length_weight * repetition_weight * reliability_weight * recency_weight, 4
        )

        analyzed_items.append({
            "message_id": msg_id,
            "created_at": msg.get("created_at"),
            "sanitized_text": sanitized_text,
            "word_count": word_count,
            "near_duplicate_count": near_duplicates,
            "primary_emotion": cached.get("primary_emotion", "Calmness / Equilibrium"),
            "raw_top_label": cached.get("raw_top_label", "neutral"),
            "confidence_score": float(cached.get("confidence_score") or 50.0),
            "reliability_score": reliability_weight,
            "effective_weight": effective_weight,
            "grouped_emotions": cached.get("grouped_emotions") or {},
            "emotion_probabilities": cached.get("emotion_probabilities") or {},
            "extracted_themes": cached.get("extracted_themes") or [],
        })

    if not analyzed_items:
        return {
            "success": True,
            "has_conversation_data": False,
            "analysis": None,
            "message": "No substantive messages available for analysis.",
        }

    total_weight = sum(it["effective_weight"] for it in analyzed_items)
    weighted_groups: Dict[str, float] = {grp: 0.0 for grp in ALL_GROUPS}
    label_counter: Counter = Counter()
    label_weight_sum: Dict[str, float] = {}
    theme_counter: Counter = Counter()

    for it in analyzed_items:
        w = it["effective_weight"]
        for grp in ALL_GROUPS:
            weighted_groups[grp] += float(it["grouped_emotions"].get(grp, 0.0)) * w

        top_lbl = it["raw_top_label"]
        label_counter[top_lbl] += 1
        label_weight_sum[top_lbl] = label_weight_sum.get(top_lbl, 0.0) + w

        for kw in it["extracted_themes"]:
            theme_counter[kw] += 1

    normalized_groups = {
        grp: round(weighted_groups[grp] / total_weight, 2) if total_weight > 0 else 0.0
        for grp in ALL_GROUPS
    }
    sorted_groups = sorted(normalized_groups.items(), key=lambda kv: kv[1], reverse=True)
    dominant_emotions = [grp for grp, pct in sorted_groups[:3] if pct >= 11.0]
    if not dominant_emotions and sorted_groups:
        dominant_emotions = [sorted_groups[0][0]]

    frequent_emotions = [
        {
            "label": lbl,
            "count": count,
            "weighted_share": round((label_weight_sum[lbl] / total_weight) * 100.0, 1)
            if total_weight > 0
            else 0.0,
        }
        for lbl, count in label_counter.most_common(6)
    ]

    pos_pct = sum(pct for grp, pct in normalized_groups.items() if VALENCE_MAP.get(grp) == "positive")
    distress_pct = sum(pct for grp, pct in normalized_groups.items() if VALENCE_MAP.get(grp) == "distress")
    neutral_pct = sum(pct for grp, pct in normalized_groups.items() if VALENCE_MAP.get(grp) == "neutral")

    positive_negative_balance = {
        "positive_percent": round(pos_pct, 1),
        "distress_percent": round(distress_pct, 1),
        "neutral_percent": round(neutral_pct, 1),
        "dominant_valence": (
            "Elevated Distress Signals"
            if distress_pct >= 50.0
            else "Balanced / Mixed Expression"
            if distress_pct >= 28.0
            else "Positive & Grounded Expression"
        ),
    }

    # Analyze emotional shift comparing early messages vs recent messages
    def _distress_of_slice(items: List[Dict[str, Any]]) -> float:
        sw = sum(x["effective_weight"] for x in items)
        if sw <= 0:
            return 0.0
        val = sum(
            sum(float(x["grouped_emotions"].get(g, 0.0)) for g, v in VALENCE_MAP.items() if v == "distress")
            * x["effective_weight"]
            for x in items
        )
        return round(val / sw, 1)

    if len(analyzed_items) >= 2:
        split_idx = max(1, len(analyzed_items) // 2)
        early_slice = analyzed_items[:split_idx]
        recent_slice = analyzed_items[split_idx:]
        early_distress = _distress_of_slice(early_slice)
        recent_distress = _distress_of_slice(recent_slice)
        delta = round(recent_distress - early_distress, 1)
        shift_direction = (
            "Increasing Emotional Strain"
            if delta >= 8.0
            else "Easing / Calming Shift"
            if delta <= -8.0
            else "Consistent Emotional Tone"
        )
        emotional_shifts = {
            "comparable": True,
            "early_dominant": max(
                ALL_GROUPS,
                key=lambda g: sum(float(x["grouped_emotions"].get(g, 0.0)) for x in early_slice),
            ),
            "recent_dominant": max(
                ALL_GROUPS,
                key=lambda g: sum(float(x["grouped_emotions"].get(g, 0.0)) for x in recent_slice),
            ),
            "early_distress_share": early_distress,
            "recent_distress_share": recent_distress,
            "delta": delta,
            "direction": shift_direction,
        }
    else:
        shift_direction = "Single Entry Baseline"
        emotional_shifts = {
            "comparable": False,
            "direction": shift_direction,
            "delta": 0.0,
        }

    recurring_themes = [kw for kw, _ in theme_counter.most_common(6)]

    sanitized_snippets = [it["sanitized_text"] for it in analyzed_items]
    gemini_summary = (
        _generate_conversation_summary_with_gemini(
            sanitized_snippets,
            dominant_emotions,
            frequent_emotions,
            shift_direction,
            recurring_themes,
        )
        if use_gemini_summary
        else None
    )

    summary_text = gemini_summary or (
        f"Across {len(analyzed_items)} reflection message(s), the strongest recurring pattern was "
        f"{dominant_emotions[0] if dominant_emotions else 'Balanced'} "
        f"({positive_negative_balance['dominant_valence'].lower()}). "
        f"Over timestamps, expression showed a {shift_direction.lower()} trend"
        + (f", centering on themes like {', '.join(recurring_themes[:3])}." if recurring_themes else ".")
    )

    confidence_level = (
        "High" if len(analyzed_items) >= 4
        else "Moderate" if len(analyzed_items) >= 2
        else "Limited"
    )

    analyzed_at = datetime.now(timezone.utc).isoformat()
    conv_record = {
        "user_id": user_id,
        "conversation_id": target_conv_id,
        "message_count_analyzed": len(analyzed_items),
        "effective_weight_total": round(total_weight, 3),
        "dominant_emotions": dominant_emotions,
        "frequent_emotions": frequent_emotions,
        "positive_negative_balance": positive_negative_balance,
        "emotional_shifts": emotional_shifts,
        "recurring_themes": recurring_themes,
        "grouped_emotions": normalized_groups,
        "summary": summary_text,
        "gemini_summary_used": bool(gemini_summary),
        "confidence_level": confidence_level,
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
        "analyzed_at": analyzed_at,
    }

    stored_conv_analysis_id: Optional[str] = None
    try:
        inserted = rest_insert("conversation_emotion_analyses", user_token, conv_record)
        if inserted:
            stored_conv_analysis_id = inserted[0].get("id")
    except SupabaseError as exc:
        if not exc.is_missing_table:
            raise

    return {
        "success": True,
        "has_conversation_data": True,
        "analysis": {
            **conv_record,
            "id": stored_conv_analysis_id,
            "message_timeline": [
                {
                    "message_id": it["message_id"],
                    "created_at": it["created_at"],
                    "primary_emotion": it["primary_emotion"],
                    "raw_top_label": it["raw_top_label"],
                    "confidence_score": it["confidence_score"],
                    "reliability_score": it["reliability_score"],
                    "effective_weight": it["effective_weight"],
                }
                for it in analyzed_items
            ],
        },
    }


def get_chatbot_messages_and_analyses(
    user_id: str,
    user_token: str,
    conversation_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Retrieve decrypted conversation messages plus latest individual & holistic analyses."""
    msg_filters: Dict[str, str] = {"user_id": f"eq.{user_id}"}
    if conversation_id:
        msg_filters["conversation_id"] = f"eq.{conversation_id}"

    messages = rest_select(
        "messages",
        user_token,
        filters=msg_filters,
        order="created_at.asc",
    )

    msg_analyses_by_id: Dict[str, Dict[str, Any]] = {}
    try:
        ma_rows = rest_select(
            "message_emotion_analyses",
            user_token,
            filters={"user_id": f"eq.{user_id}"},
            order="analyzed_at.asc",
        )
        for ma in ma_rows:
            msg_analyses_by_id[ma["message_id"]] = ma
    except SupabaseError:
        pass

    formatted_messages = []
    for m in messages:
        plaintext = _extract_plaintext_from_message(m)
        formatted_messages.append({
            "id": m["id"],
            "conversation_id": m.get("conversation_id"),
            "role": m.get("role", "user"),
            "source": m.get("source", "gemini_companion"),
            "content": plaintext,
            "detected_emotion": m.get("detected_emotion"),
            "emotion_confidence": m.get("emotion_confidence"),
            "is_encrypted": bool(m.get("is_encrypted")),
            "is_sanitized": bool(m.get("is_sanitized")),
            "created_at": m.get("created_at"),
            "roberta_analysis": msg_analyses_by_id.get(m["id"]),
        })

    latest_conv_analysis: Optional[Dict[str, Any]] = None
    try:
        conv_filters: Dict[str, str] = {"user_id": f"eq.{user_id}"}
        if conversation_id:
            conv_filters["conversation_id"] = f"eq.{conversation_id}"
        conv_rows = rest_select(
            "conversation_emotion_analyses",
            user_token,
            filters=conv_filters,
            order="analyzed_at.desc",
            limit=1,
        )
        if conv_rows:
            latest_conv_analysis = conv_rows[0]
    except SupabaseError:
        pass

    return {
        "messages": formatted_messages,
        "latest_conversation_analysis": latest_conv_analysis,
    }


def reset_user_chat_history(user_id: str, user_token: str) -> None:
    """Clear user's own chat messages & analyses cleanly under RLS."""
    for tbl in ("message_emotion_analyses", "conversation_emotion_analyses", "messages"):
        try:
            rest_delete(tbl, user_token, filters={"user_id": f"eq.{user_id}"})
        except SupabaseError as exc:
            if not exc.is_missing_table:
                raise
