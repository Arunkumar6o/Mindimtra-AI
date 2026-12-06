from flask import Blueprint, g, jsonify, request

from middleware.auth import require_auth
from services.assessment_analysis import (
    OPTIONAL_FREETEXT_QUESTIONS,
    analyze_and_store_assessment,
    get_latest_assessment_analysis,
)
from services.supabase_client import SupabaseError

assessment_bp = Blueprint("assessment", __name__)


@assessment_bp.route("/questions", methods=["GET"])
def list_optional_questions():
    return jsonify({"success": True, "questions": OPTIONAL_FREETEXT_QUESTIONS}), 200


@assessment_bp.route("/analyze", methods=["POST"])
@require_auth
def analyze_assessment():
    """
    Encrypt optional free-text assessment responses, scrub PII, run shared RoBERTa
    classification, keep WHO-5 score strictly separate, and store results in Supabase.
    """
    data = request.get_json(silent=True) or {}
    assessment_id = str(data.get("assessment_id", "") or "").strip()
    freetext_responses = data.get("freetext_responses")

    if not assessment_id:
        return jsonify({
            "success": False,
            "error": "assessment_id is required.",
        }), 400

    if freetext_responses is not None and not isinstance(freetext_responses, dict):
        return jsonify({
            "success": False,
            "error": "freetext_responses must be an object mapping question keys to strings.",
        }), 400

    try:
        res = analyze_and_store_assessment(
            user_id=g.auth_user["id"],
            user_token=g.auth_token,
            assessment_id=assessment_id,
            freetext_responses=freetext_responses,
        )
        return jsonify(res), 200
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 404
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model inference error: {exc}"}), 503
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to analyze assessment ({type(exc).__name__}).",
        }), 500


@assessment_bp.route("/latest", methods=["GET"])
@require_auth
def latest_assessment_analysis():
    try:
        analysis = get_latest_assessment_analysis(g.auth_user["id"], g.auth_token)
        return jsonify({
            "success": True,
            "has_assessment": analysis is not None,
            "analysis": analysis,
        }), 200
    except SupabaseError as exc:
        return jsonify({"success": False, "error": str(exc)}), exc.status_code
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Failed to retrieve assessment analysis ({type(exc).__name__}).",
        }), 500
