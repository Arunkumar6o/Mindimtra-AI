import os
from dotenv import load_dotenv

_PYTHON_DIR = os.path.dirname(os.path.abspath(__file__))
_BACKEND_DIR = os.path.dirname(_PYTHON_DIR)
_ROOT_DIR = os.path.dirname(_BACKEND_DIR)

# Load environment variables from backend/.env, root .env, and frontend/.env (non-overriding)
load_dotenv(os.path.join(_BACKEND_DIR, ".env"), override=False)
load_dotenv(os.path.join(_ROOT_DIR, ".env"), override=False)
load_dotenv(os.path.join(_ROOT_DIR, "frontend", ".env"), override=False)


class Settings:
    PORT: int = int(os.environ.get("PORT", "5000"))
    NODE_ENV: str = os.environ.get("NODE_ENV", "development")
    FRONTEND_URL: str = os.environ.get("FRONTEND_URL", "http://localhost:5173")

    # Shared Hugging Face RoBERTa Emotion Model
    ROBERTA_MODEL_NAME: str = os.environ.get(
        "ROBERTA_MODEL_NAME", "SamLowe/roberta-base-go_emotions"
    )
    ROBERTA_MODEL_VERSION: str = os.environ.get("ROBERTA_MODEL_VERSION", "1.0")
    ROBERTA_LOCAL_FILES_ONLY: bool = (
        os.environ.get("ROBERTA_LOCAL_FILES_ONLY", "false").lower() == "true"
    )

    # Optional Google Gemini API Key (used strictly for empathetic chat & conversation summarization)
    GEMINI_API_KEY: str = (
        os.environ.get("GEMINI_API_KEY")
        or os.environ.get("VITE_GEMINI_API_KEY")
        or ""
    )

    # Supabase Configuration (uses publishable/anon key + user JWT for RLS enforcement)
    SUPABASE_URL: str = (
        os.environ.get("SUPABASE_URL")
        or os.environ.get("VITE_SUPABASE_URL")
        or ""
    ).rstrip("/")
    SUPABASE_ANON_KEY: str = (
        os.environ.get("SUPABASE_ANON_KEY")
        or os.environ.get("VITE_SUPABASE_ANON_KEY")
        or os.environ.get("VITE_SUPABASE_PUBLISHABLE_KEY")
        or ""
    )
    SUPABASE_SERVICE_ROLE_KEY: str = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

    @classmethod
    def has_valid_service_role(cls) -> bool:
        k = cls.SUPABASE_SERVICE_ROLE_KEY or ""
        return bool(k and "your_" not in k and "placeholder" not in k and len(k) > 20)


settings = Settings()
