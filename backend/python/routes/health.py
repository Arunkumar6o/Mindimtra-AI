from datetime import datetime, timezone
from flask import Blueprint, jsonify

from config import settings
from services.model_loader import get_model_status
from services.supabase_client import is_supabase_ready

health_bp = Blueprint("health", __name__)


@health_bp.route("/", methods=["GET"])
def health_check():
    model_info = get_model_status()
    return jsonify({
        "status": "healthy" if model_info.get("loaded") else "degraded",
        "service": "MindMitra AI Emotional Analysis & Companion API",
        "version": "2.0.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "roberta_model": model_info,
        "architecture": {
            "auth": "Supabase Auth JWT",
            "security": "AES-256-GCM + PostgreSQL Row Level Security (RLS)",
            "privacy": "Server-Side PII Scrubbing Pipeline",
            "ml_pipeline": f"Hugging Face Transformers RoBERTa ({settings.ROBERTA_MODEL_NAME})",
            "llm": "Google Gemini API (Companion & Holistic Summary Only)" if settings.GEMINI_API_KEY else "Local Empathetic Fallback",
            "database": "PostgreSQL (Supabase)" if is_supabase_ready() else "Unconfigured",
        },
    }), 200
