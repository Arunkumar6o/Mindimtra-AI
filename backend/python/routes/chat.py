from flask import Blueprint, g, jsonify, request

from middleware.auth import require_auth
from services.chatbot_analysis import (
    GeminiServiceError,
    analyze_complete_conversation,
    analyze_individual_message,
    create_conversation_thread,
    delete_conversation_thread,
    generate_companion_reply,
    get_chatbot_messages_and_analyses,
    get_or_create_active_conversation,
    get_user_ai_memory,
    list_user_conversations,
    load_recent_conversation_context,
    load_user_assessment_context,
    rename_conversation_thread,
    reset_user_chat_history,
    save_encrypted_message,
    save_user_ai_memory,
    schedule_background_message_analysis,
)
from utils.pii_sanitizer import sanitize_pii
from services.supabase_client import SupabaseError, rest_select

chat_bp = Blueprint("chat", __name__)


@chat_bp.route("/history", methods=["GET"])
@require_auth
def fetch_chat_history():
    conversation_id = request.args.get("conversation_id")
    try:
        bundle = get_chatbot_messages_and_analyses(
            user_id=g.auth_user["id"],
            user_token=g.auth_token,
            conversation_id=conversation_id,
        )
        return jsonify({"success": True, **bundle}), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Could not load conversation history ({type(exc).__name__}).",
        }), 500


@chat_bp.route("/history", methods=["DELETE"])
@require_auth
def clear_chat_history():
    try:
        reset_user_chat_history(g.auth_user["id"], g.auth_token)
        return jsonify({"success": True, "message": "Conversation history cleared."}), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to clear conversation history ({type(exc).__name__}).",
        }), 500


@chat_bp.route("/respond", methods=["POST"])
@require_auth
def chat_respond():
    """
    Save encrypted user message, return empathetic Gemini reply immediately, and
    run Level A shared RoBERTa emotion analysis asynchronously in the background
    so the companion reply is never delayed or blocked.
    """
    data = request.get_json(silent=True) or {}
    user_msg = str(data.get("message", "") or "").strip()
    style = str(data.get("style", "empathetic") or "empathetic")
    conv_id = data.get("conversation_id")
    regenerate = bool(data.get("regenerate", False))
    input_mode = str(data.get("input_mode", "text") or "text").strip().lower()
    if input_mode not in ("text", "voice"):
        input_mode = "text"

    if not user_msg:
        return jsonify({"success": False, "error": "Message cannot be empty."}), 400

    user_id = g.auth_user["id"]
    token = g.auth_token

    try:
        conversation_id = conv_id or get_or_create_active_conversation(user_id, token)

        # Load prior conversation turns, subtle assessment background, and approved AI memory
        recent_context = load_recent_conversation_context(user_id, token, conversation_id, limit=12)
        assessment_context = load_user_assessment_context(user_id, token)
        try:
            memory_state = get_user_ai_memory(user_id, token)
        except Exception:
            memory_state = {"enabled": False, "items": []}
        active_memories = memory_state.get("items", []) if memory_state.get("enabled") else []
        scrubbed_user_input = sanitize_pii(user_msg)["sanitized"]

        # 1. Generate real contextual reply via Gemini FIRST (never save/fake replies on API failure)
        reply = generate_companion_reply(
            sanitized_user_message=scrubbed_user_input,
            style=style,
            recent_context=recent_context,
            assessment_context=assessment_context,
            memory_items=active_memories,
        )

        user_message_id = None
        scrubbed_input = scrubbed_user_input
        pii_protected = False
        pii_entities: list = []

        if not regenerate:
            # 2. Save AES-256-GCM encrypted & PII-scrubbed user message
            saved_user = save_encrypted_message(
                user_id=user_id,
                user_token=token,
                conversation_id=conversation_id,
                role="user",
                source="gemini_companion",
                raw_content=user_msg,
                metadata={"input_mode": input_mode},
            )
            user_message_id = saved_user["message_row"].get("id")
            scrubbed_input = saved_user["scrubbed_text"]
            pii_protected = saved_user["pii_protected"]
            pii_entities = saved_user["pii_entities"]

            # 3. Schedule non-blocking background RoBERTa Level A analysis on user text
            if user_message_id:
                schedule_background_message_analysis(
                    user_id=user_id,
                    user_token=token,
                    message_id=user_message_id,
                    conversation_id=conversation_id,
                    raw_text=user_msg,
                )

        # 4. Save AES-256-GCM encrypted assistant message
        saved_bot = save_encrypted_message(
            user_id=user_id,
            user_token=token,
            conversation_id=conversation_id,
            role="assistant",
            source="gemini_companion",
            raw_content=reply["response"],
            metadata={
                "suggested_actions": reply["suggested_actions"],
                "model_used": reply.get("model_used"),
            },
        )

        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "user_message_id": user_message_id,
            "assistant_message_id": saved_bot["message_row"].get("id"),
            "response": reply["response"],
            "suggested_actions": reply["suggested_actions"],
            "scrubbed_input": scrubbed_input,
            "pii_protected": pii_protected,
            "pii_entities_detected": pii_entities,
            "emotion_analysis_queued": bool(user_message_id),
            "model_used": reply.get("model_used"),
            "gemini_active": True,
            "assessment_grounded": bool(assessment_context.get("has_assessment")),
        }), 200
    except GeminiServiceError as exc:
        return jsonify({
            "success": False,
            "error": str(exc),
            "error_code": exc.code,
        }), exc.status_code
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Chat processing error ({type(exc).__name__}).",
        }), 500


@chat_bp.route("/analyze-message", methods=["POST"])
@require_auth
def analyze_single_message():
    """
    Synchronously save (when text supplied) and/or run Level A shared RoBERTa
    analysis on an individual message (e.g. direct check-in or explicit re-analysis).
    """
    data = request.get_json(silent=True) or {}
    message_id = data.get("message_id")
    raw_text = str(data.get("text", "") or "").strip()
    source = str(data.get("source", "gemini_companion") or "gemini_companion")
    if source not in ("emotion_classifier", "gemini_companion", "reflection_checkin"):
        source = "emotion_classifier"

    user_id = g.auth_user["id"]
    token = g.auth_token

    try:
        conversation_id = data.get("conversation_id") or get_or_create_active_conversation(user_id, token)

        if message_id and not raw_text:
            rows = rest_select(
                "messages",
                token,
                filters={"id": f"eq.{message_id}", "user_id": f"eq.{user_id}"},
                limit=1,
            )
            if not rows:
                return jsonify({"success": False, "error": "Message not found."}), 404
            from services.chatbot_analysis import _extract_plaintext_from_message
            raw_text = _extract_plaintext_from_message(rows[0])
            conversation_id = rows[0].get("conversation_id") or conversation_id

        if not raw_text:
            return jsonify({"success": False, "error": "Non-empty message text is required."}), 400

        if not message_id:
            saved = save_encrypted_message(
                user_id=user_id,
                user_token=token,
                conversation_id=conversation_id,
                role="user",
                source=source,
                raw_content=raw_text,
            )
            message_id = saved["message_row"].get("id")

        analysis = analyze_individual_message(
            user_id=user_id,
            user_token=token,
            message_id=message_id,
            conversation_id=conversation_id,
            raw_text=raw_text,
        )
        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "message_id": message_id,
            "analysis": analysis,
        }), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model unavailable: {exc}"}), 503
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to analyze message ({type(exc).__name__}).",
        }), 500


@chat_bp.route("/analyze-conversation", methods=["POST"])
@require_auth
def analyze_conversation():
    """Run holistic Level B complete conversation RoBERTa analysis for the user."""
    data = request.get_json(silent=True) or {}
    conversation_id = data.get("conversation_id")
    use_gemini = bool(data.get("use_gemini_summary", True))

    try:
        res = analyze_complete_conversation(
            user_id=g.auth_user["id"],
            user_token=g.auth_token,
            conversation_id=conversation_id,
            use_gemini_summary=use_gemini,
        )
        return jsonify(res), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model unavailable: {exc}"}), 503
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to analyze conversation ({type(exc).__name__}).",
        }), 500


@chat_bp.route("/conversations", methods=["GET", "POST"])
@require_auth
def manage_conversations():
    user_id = g.auth_user["id"]
    token = g.auth_token
    try:
        if request.method == "GET":
            items = list_user_conversations(user_id, token)
            return jsonify({"success": True, "conversations": items}), 200
        data = request.get_json(silent=True) or {}
        created = create_conversation_thread(user_id, token, str(data.get("title", "New Reflection Session")))
        return jsonify({"success": True, "conversation": created}), 201
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({"success": False, "error": f"Conversation operation failed ({type(exc).__name__})."}), 500


@chat_bp.route("/conversations/<conversation_id>", methods=["PATCH", "DELETE"])
@require_auth
def manage_single_conversation(conversation_id: str):
    user_id = g.auth_user["id"]
    token = g.auth_token
    try:
        if request.method == "PATCH":
            data = request.get_json(silent=True) or {}
            updated = rename_conversation_thread(user_id, token, conversation_id, str(data.get("title", "")))
            return jsonify({"success": True, "conversation": updated}), 200
        delete_conversation_thread(user_id, token, conversation_id)
        return jsonify({"success": True, "deleted": True}), 200
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({"success": False, "error": f"Conversation update failed ({type(exc).__name__})."}), 500


@chat_bp.route("/memory", methods=["GET", "PUT"])
@require_auth
def manage_ai_memory():
    user_id = g.auth_user["id"]
    token = g.auth_token
    try:
        if request.method == "GET":
            mem = get_user_ai_memory(user_id, token)
            return jsonify({"success": True, **mem}), 200
        data = request.get_json(silent=True) or {}
        enabled = bool(data.get("enabled", True))
        items = data.get("items") if isinstance(data.get("items"), list) else []
        saved = save_user_ai_memory(user_id, token, enabled, items)
        return jsonify({"success": True, **saved}), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({"success": False, "error": f"Memory update failed ({type(exc).__name__})."}), 500
