import os
import sys

# Add python directory to path so imports work seamlessly from backend root
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'python'))

from config import settings
from app import app

if __name__ == '__main__':
    port = settings.PORT
    print("=" * 62)
    print(f"MindMitra Python Backend running on http://localhost:{port}")
    print(f"Health Check:    http://localhost:{port}/api/health")
    print(f"Shared RoBERTa:  {settings.ROBERTA_MODEL_NAME}")
    print("=" * 62)
    app.run(host='0.0.0.0', port=port, debug=False, use_reloader=False)
