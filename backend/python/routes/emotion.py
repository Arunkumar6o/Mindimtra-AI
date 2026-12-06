from flask import Blueprint, jsonify, request

from middleware.auth import require_auth
from services.emotion_analyzer import analyze_text_emotions
from services.model_loader import get_model_status

emotion_bp = Blueprint("emotion", __name__)


@emotion_bp.route("/status", methods=["GET"])
def model_status():
    return jsonify({"success": True, **get_model_status()}), 200


@emotion_bp.route("/analyze", methods=["POST"])
@require_auth
def analyze_emotion():
    """
    Analyze text emotions via the single shared backend RoBERTa model.
    Enforces Bearer JWT authentication and server-side PII scrubbing.
    """
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return jsonify({
            "success": False,
            "error": "Please provide non-empty text for emotion analysis.",
        }), 400

    try:
        result = analyze_text_emotions(text)
        return jsonify(result), 200
    except RuntimeError as exc:
        return jsonify({"success": False, "error": f"Model unavailable: {exc}"}), 503
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({
            "success": False,
            "error": f"Emotion inference failed ({type(exc).__name__}).",
        }), 500
