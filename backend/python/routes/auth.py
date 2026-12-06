from flask import Blueprint, g, jsonify
from middleware.auth import require_auth

auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/me", methods=["GET"])
@require_auth
def get_current_user():
    """Return authenticated Supabase user metadata resolved via Bearer JWT."""
    user = dict(g.auth_user)
    user.pop("token", None)
    return jsonify({"success": True, "user": user}), 200
