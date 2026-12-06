import re


def sanitize_pii(text: str) -> dict:
    """
    Sanitize Personally Identifiable Information (PII).
    Redacts emails, phone numbers (US & international/Indian formats),
    and government/SSN IDs before NLP/LLM inference or sanitized logging.
    """
    if not isinstance(text, str):
        return {"sanitized": "", "was_sanitized": False, "entities": []}

    sanitized = text
    entities = []

    # Email redaction
    email_regex = r'[\w\.-]+@[\w\.-]+\.\w+'
    if re.search(email_regex, sanitized):
        entities.append("EMAIL")
        sanitized = re.sub(email_regex, "[EMAIL_REDACTED]", sanitized)

    # Phone number redaction (supports +91 9876543210, (555) 123-4567, 555-123-4567, 9876543210)
    phone_regex = r'(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\d{10})(?!\w)'
    if re.search(phone_regex, sanitized):
        entities.append("PHONE_NUMBER")
        sanitized = re.sub(phone_regex, "[PHONE_REDACTED]", sanitized)

    # SSN / Gov ID redaction
    ssn_regex = r'\b\d{3}-\d{2}-\d{4}\b'
    if re.search(ssn_regex, sanitized):
        entities.append("GOV_ID")
        sanitized = re.sub(ssn_regex, "[ID_REDACTED]", sanitized)

    return {
        "sanitized": sanitized,
        "was_sanitized": len(entities) > 0,
        "entities": entities,
    }
