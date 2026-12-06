"""
Authentication Decorator for MindMitra Flask API

Verifies the Bearer token against Supabase Auth on protected endpoints and
attaches `g.auth_user` and `g.auth_token` cleanly. Rejects unauthorized calls
with HTTP 401.
"""

from functools import wraps
from flask import g, jsonify, request

from services.supabase_client import SupabaseError, verify_user_jwt


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({
                "success": False,
                "error": "Authentication required. Missing Bearer token."
            }), 401

        token = auth_header.split(" ", 1)[1].strip()
        if not token:
            return jsonify({
                "success": False,
                "error": "Authentication required. Empty Bearer token."
            }), 401

        try:
            user = verify_user_jwt(token)
            g.auth_user = user
            g.auth_token = token
        except SupabaseError as exc:
            return jsonify({
                "success": False,
                "error": str(exc)
            }), exc.status_code

        return fn(*args, **kwargs)

    return wrapper
