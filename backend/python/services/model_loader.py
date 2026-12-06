"""
Shared RoBERTa Model Loader (Singleton)

Loads the Hugging Face tokenizer and AutoModelForSequenceClassification once at
Python backend startup and exposes a thread-safe shared instance for both
assessment free-text analysis and chatbot message/conversation analysis.
"""

import threading
from typing import Any, Dict, Optional, Tuple
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from config import settings

_model_lock = threading.Lock()
_tokenizer: Optional[Any] = None
_model: Optional[Any] = None
_device: str = "cpu"
_status: str = "idle"  # 'idle' | 'loading' | 'ready' | 'error'
_error_message: Optional[str] = None


def load_roberta_model(force_reload: bool = False) -> Tuple[Any, Any, str]:
    """
    Initialize and return the single shared (tokenizer, model, device) instance.
    Thread-safe: ensures only one RoBERTa instance is loaded in memory.
    """
    global _tokenizer, _model, _device, _status, _error_message

    if not force_reload and _status == "ready" and _tokenizer is not None and _model is not None:
        return _tokenizer, _model, _device

    with _model_lock:
        if not force_reload and _status == "ready" and _tokenizer is not None and _model is not None:
            return _tokenizer, _model, _device

        _status = "loading"
        _error_message = None
        model_id = settings.ROBERTA_MODEL_NAME

        try:
            # Prefer cached weights first to avoid slow/blocked external checks when offline
            try:
                tok = AutoTokenizer.from_pretrained(model_id, local_files_only=True)
                mdl = AutoModelForSequenceClassification.from_pretrained(
                    model_id, local_files_only=True, use_kernels=False
                )
            except Exception:
                if settings.ROBERTA_LOCAL_FILES_ONLY:
                    raise
                tok = AutoTokenizer.from_pretrained(model_id)
                mdl = AutoModelForSequenceClassification.from_pretrained(
                    model_id, use_kernels=False
                )

            device = "cuda" if torch.cuda.is_available() else "cpu"
            mdl.to(device)
            mdl.eval()

            _tokenizer = tok
            _model = mdl
            _device = device
            _status = "ready"
            return _tokenizer, _model, _device
        except Exception as exc:
            _status = "error"
            _error_message = str(exc)
            raise RuntimeError(f"Failed to load RoBERTa model '{model_id}': {exc}") from exc


def get_model_status() -> Dict[str, Any]:
    """Return safe diagnostic status for health checks and frontend readiness UI."""
    num_labels = None
    if _model is not None and hasattr(_model, "config"):
        num_labels = getattr(_model.config, "num_labels", None)

    return {
        "status": _status,
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
        "device": _device,
        "num_labels": num_labels,
        "loaded": _status == "ready",
        "error": _error_message,
    }
