"""
Supabase REST & Auth Client

Enforces user-scoped Row Level Security (RLS) by forwarding the authenticated
user's Supabase JWT alongside the project's anon/publishable key. Supports
service-role key if configured in environment variables.
"""

from typing import Any, Dict, List, Optional, Tuple
import requests

from config import settings


class SupabaseError(RuntimeError):
    def __init__(self, message: str, status_code: int = 500, code: Optional[str] = None):
        super().__init__(message)
        self.status_code = status_code
        self.code = code

    @property
    def is_missing_table(self) -> bool:
        return self.code == "PGRST205" or "Could not find the table" in str(self)


def is_supabase_ready() -> bool:
    return bool(settings.SUPABASE_URL and (settings.SUPABASE_ANON_KEY or settings.has_valid_service_role()))


def verify_user_jwt(token: str) -> Dict[str, Any]:
    """Verify a Supabase Auth Bearer JWT directly against Supabase Auth API."""
    if not token or not is_supabase_ready():
        raise SupabaseError("Supabase authentication is unavailable.", status_code=503)

    api_key = settings.SUPABASE_ANON_KEY or settings.SUPABASE_SERVICE_ROLE_KEY
    url = f"{settings.SUPABASE_URL}/auth/v1/user"
    try:
        resp = requests.get(
            url,
            headers={
                "apikey": api_key,
                "Authorization": f"Bearer {token}",
            },
            timeout=10,
        )
    except requests.RequestException as exc:
        raise SupabaseError("Unable to reach Supabase authentication service.", status_code=503) from exc

    if resp.status_code != 200:
        raise SupabaseError("Invalid or expired session token.", status_code=401)

    user_json = resp.json() or {}
    user_id = user_json.get("id")
    if not user_id:
        raise SupabaseError("Authenticated user ID missing.", status_code=401)

    meta = user_json.get("user_metadata") or {}
    email = user_json.get("email") or ""
    name = meta.get("full_name") or (email.split("@")[0] if email else "MindMitra Friend")

    return {
        "id": user_id,
        "email": email,
        "name": name,
        "token": token,
    }


def _rest_headers(user_token: Optional[str] = None, prefer: Optional[str] = None) -> Dict[str, str]:
    api_key = settings.SUPABASE_ANON_KEY or settings.SUPABASE_SERVICE_ROLE_KEY
    bearer = user_token or (
        settings.SUPABASE_SERVICE_ROLE_KEY if settings.has_valid_service_role() else settings.SUPABASE_ANON_KEY
    )
    headers = {
        "apikey": api_key,
        "Authorization": f"Bearer {bearer}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def rest_select(
    table: str,
    user_token: str,
    filters: Optional[Dict[str, str]] = None,
    select: str = "*",
    order: Optional[str] = None,
    limit: Optional[int] = None,
) -> List[Dict[str, Any]]:
    if not is_supabase_ready():
        raise SupabaseError("Supabase configuration missing.", status_code=503)

    params: Dict[str, Any] = {"select": select}
    if filters:
        params.update(filters)
    if order:
        params["order"] = order
    if limit is not None:
        params["limit"] = str(limit)

    url = f"{settings.SUPABASE_URL}/rest/v1/{table}"
    try:
        resp = requests.get(url, headers=_rest_headers(user_token), params=params, timeout=15)
    except requests.RequestException as exc:
        raise SupabaseError("Unable to reach Supabase service.", status_code=503) from exc

    if resp.status_code >= 400:
        payload = _safe_json(resp)
        raise SupabaseError(
            payload.get("message", resp.text),
            status_code=resp.status_code,
            code=payload.get("code"),
        )

    data = _safe_json_any(resp)
    return data if isinstance(data, list) else []


def rest_insert(
    table: str,
    user_token: str,
    rows: Any,
    upsert_conflict: Optional[str] = None,
) -> List[Dict[str, Any]]:
    if not is_supabase_ready():
        raise SupabaseError("Supabase configuration missing.", status_code=503)

    prefer = "return=representation"
    params: Dict[str, str] = {}
    if upsert_conflict:
        prefer = "resolution=merge-duplicates,return=representation"
        params["on_conflict"] = upsert_conflict

    url = f"{settings.SUPABASE_URL}/rest/v1/{table}"
    try:
        resp = requests.post(
            url,
            headers=_rest_headers(user_token, prefer=prefer),
            params=params,
            json=rows,
            timeout=15,
        )
    except requests.RequestException as exc:
        raise SupabaseError("Unable to reach Supabase service.", status_code=503) from exc

    if resp.status_code >= 400:
        payload = _safe_json(resp)
        raise SupabaseError(
            payload.get("message", resp.text),
            status_code=resp.status_code,
            code=payload.get("code"),
        )

    data = _safe_json_any(resp)
    return data if isinstance(data, list) else ([data] if isinstance(data, dict) and data else [])


def rest_patch(
    table: str,
    user_token: str,
    filters: Dict[str, str],
    values: Dict[str, Any],
) -> List[Dict[str, Any]]:
    if not is_supabase_ready():
        raise SupabaseError("Supabase configuration missing.", status_code=503)

    url = f"{settings.SUPABASE_URL}/rest/v1/{table}"
    try:
        resp = requests.patch(
            url,
            headers=_rest_headers(user_token, prefer="return=representation"),
            params=filters,
            json=values,
            timeout=15,
        )
    except requests.RequestException as exc:
        raise SupabaseError("Unable to reach Supabase service.", status_code=503) from exc

    if resp.status_code >= 400:
        payload = _safe_json(resp)
        raise SupabaseError(
            payload.get("message", resp.text),
            status_code=resp.status_code,
            code=payload.get("code"),
        )

    data = _safe_json_any(resp)
    return data if isinstance(data, list) else []


def rest_delete(table: str, user_token: str, filters: Dict[str, str]) -> Tuple[bool, Optional[str]]:
    if not is_supabase_ready():
        raise SupabaseError("Supabase configuration missing.", status_code=503)

    url = f"{settings.SUPABASE_URL}/rest/v1/{table}"
    try:
        resp = requests.delete(
            url,
            headers=_rest_headers(user_token),
            params=filters,
            timeout=15,
        )
    except requests.RequestException as exc:
        raise SupabaseError("Unable to reach Supabase service.", status_code=503) from exc

    if resp.status_code >= 400:
        payload = _safe_json(resp)
        raise SupabaseError(
            payload.get("message", resp.text),
            status_code=resp.status_code,
            code=payload.get("code"),
        )
    return True, None


def _safe_json(resp: requests.Response) -> Dict[str, Any]:
    try:
        parsed = resp.json()
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _safe_json_any(resp: requests.Response) -> Any:
    if not resp.content:
        return None
    try:
        return resp.json()
    except Exception:
        return None
