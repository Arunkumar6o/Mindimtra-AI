from flask import Blueprint, g, jsonify, request

from middleware.auth import require_auth
from services.chatbot_analysis import analyze_complete_conversation
from services.combined_analysis import (
    compute_final_ranking,
    get_latest_and_history_rankings,
)
from services.supabase_client import SupabaseError

analysis_bp = Blueprint("analysis", __name__)


@analysis_bp.route("/unified", methods=["POST"])
@require_auth
def unified_chatbot_analysis():
    """Run holistic Chatbot Conversation Analysis powered by the shared RoBERTa model."""
    data = request.get_json(silent=True) or {}
    conversation_id = data.get("conversation_id")
    try:
        res = analyze_complete_conversation(
            user_id=g.auth_user["id"],
            user_token=g.auth_token,
            conversation_id=conversation_id,
            use_gemini_summary=True,
        )
        return jsonify(res), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model unavailable: {exc}"}), 503
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Chatbot conversation analysis failed ({type(exc).__name__}).",
        }), 500


@analysis_bp.route("/final-ranking", methods=["POST"])
@require_auth
def generate_final_ranking():
    """
    Compute and persist a new Final Ranking combining:
      Source 1 – Assessment Analysis (WHO-5 + structured MCQ + RoBERTa optional free-text)
      Source 2 – Chatbot Analysis (individual + complete conversation RoBERTa profile)
      Source 3 – Combined Synthesis (cross-source patterns, conflicts & support profile)
    """
    data = request.get_json(silent=True) or {}
    persist = bool(data.get("persist", True))

    try:
        result = compute_final_ranking(
            user_id=g.auth_user["id"],
            user_token=g.auth_token,
            persist=persist,
        )
        return jsonify(result), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model unavailable: {exc}"}), 503
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Final ranking generation failed ({type(exc).__name__}).",
        }), 500


@analysis_bp.route("/final-ranking/latest", methods=["GET"])
@require_auth
def fetch_latest_final_ranking():
    """
    Retrieve the latest stored Final Ranking snapshot + history, or compute a
    fresh view if `refresh=1` is passed (never returns dummy scores).
    """
    refresh = request.args.get("refresh", "0") == "1"
    persist = request.args.get("persist", "0") == "1"

    try:
        stored = get_latest_and_history_rankings(g.auth_user["id"], g.auth_token)
        if refresh or not stored.get("latest"):
            live = compute_final_ranking(
                user_id=g.auth_user["id"],
                user_token=g.auth_token,
                persist=persist,
            )
            return jsonify({
                "success": True,
                "latest": live["ranking"],
                "previous_ranking": live.get("previous_ranking"),
                "history": stored.get("history", []),
                "pending_migrations": list(
                    set((stored.get("pending_migrations") or []) + (live.get("pending_migrations") or []))
                ),
            }), 200

        return jsonify(stored), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model unavailable: {exc}"}), 503
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to retrieve final ranking ({type(exc).__name__}).",
        }), 500


@analysis_bp.route("/final-ranking/history", methods=["GET"])
@require_auth
def fetch_final_ranking_history():
    try:
        limit = min(50, max(1, int(request.args.get("limit", "15"))))
    except (TypeError, ValueError):
        limit = 15
    try:
        res = get_latest_and_history_rankings(g.auth_user["id"], g.auth_token, limit=limit)
        return jsonify(res), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to fetch final ranking history ({type(exc).__name__}).",
        }), 500
