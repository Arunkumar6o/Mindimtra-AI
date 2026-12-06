import os
import sys
import threading
from flask import Flask, jsonify
from flask_cors import CORS

# Ensure backend/python is on sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import settings
from routes.analysis import analysis_bp
from routes.assessment import assessment_bp
from routes.auth import auth_bp
from routes.chat import chat_bp
from routes.emotion import emotion_bp
from routes.health import health_bp
from services.model_loader import get_model_status, load_roberta_model

app = Flask(__name__)

CORS(
    app,
    resources={
        r"/api/*": {
            "origins": "*",
            "allow_headers": ["Content-Type", "Authorization"],
            "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        }
    },
)

app.register_blueprint(health_bp, url_prefix="/api/health")
app.register_blueprint(auth_bp, url_prefix="/api/auth")
app.register_blueprint(emotion_bp, url_prefix="/api/emotion")
app.register_blueprint(assessment_bp, url_prefix="/api/assessment")
app.register_blueprint(chat_bp, url_prefix="/api/chat")
app.register_blueprint(analysis_bp, url_prefix="/api/analysis")


@app.errorhandler(Exception)
def handle_unexpected_error(exc):
    return jsonify({
        "success": False,
        "error": f"Server error ({type(exc).__name__})",
    }), 500


@app.route("/")
def root():
    return jsonify({
        "service": "MindMitra AI Emotional Analysis & Companion Backend",
        "status": "online",
        "roberta_model": get_model_status(),
        "documentation": "/api/health",
    }), 200


def initialize_shared_model() -> None:
    """Load the shared Hugging Face RoBERTa model once during backend startup."""
    try:
        load_roberta_model()
        info = get_model_status()
        print(
            f"[RoBERTa] Shared model ready: {info['model_identifier']} "
            f"({info['num_labels']} labels on {info['device']})"
        )
    except Exception as exc:
        print(f"[RoBERTa] Startup load warning: {exc}")


def start_background_model_warmup() -> None:
    """Warm up the shared RoBERTa model in the background so Flask binds port 5000 immediately."""
    thread = threading.Thread(target=initialize_shared_model, daemon=True)
    thread.start()


start_background_model_warmup()

if __name__ == "__main__":
    port = settings.PORT
    print("=" * 62)
    print(f"MindMitra Python Backend running on http://localhost:{port}")
    print(f"Health Check:    http://localhost:{port}/api/health")
    print(f"Shared RoBERTa:  {settings.ROBERTA_MODEL_NAME}")
    print("=" * 62)
    # use_reloader=False guarantees the shared RoBERTa model loads only once in memory
    app.run(host="0.0.0.0", port=port, debug=False, use_reloader=False)
