"""
Shared RoBERTa Emotion Analyzer

Handles text preprocessing, mandatory PII sanitization, transformer inference
via the single shared RoBERTa singleton, GoEmotions 28-class probabilities,
MindMitra dimension grouping, and reliability scoring.
"""

import re
import time
from typing import Any, Dict, List
import torch

from config import settings
from services.model_loader import load_roberta_model
from utils.pii_sanitizer import sanitize_pii

# Canonical mapping from GoEmotions 28 labels to MindMitra emotional groups
GO_EMOTIONS_GROUPS: Dict[str, str] = {
    "joy": "Joy / Serenity",
    "amusement": "Joy / Serenity",
    "excitement": "Joy / Serenity",
    "gratitude": "Joy / Serenity",
    "love": "Joy / Serenity",
    "optimism": "Joy / Serenity",
    "pride": "Joy / Serenity",
    "admiration": "Joy / Serenity",
    "caring": "Joy / Serenity",
    "sadness": "Sadness / Grief",
    "grief": "Sadness / Grief",
    "disappointment": "Sadness / Grief",
    "remorse": "Sadness / Grief",
    "embarrassment": "Sadness / Grief",
    "anger": "Anger / Frustration",
    "annoyance": "Anger / Frustration",
    "disapproval": "Anger / Frustration",
    "disgust": "Anger / Frustration",
    "nervousness": "Anxiety / Stress",
    "fear": "Fear / Vulnerability",
    "surprise": "Surprise / Shock",
    "realization": "Surprise / Shock",
    "confusion": "Surprise / Shock",
    "curiosity": "Surprise / Shock",
    "neutral": "Calmness / Equilibrium",
    "relief": "Calmness / Equilibrium",
    "approval": "Calmness / Equilibrium",
    "desire": "Calmness / Equilibrium",
}

VALENCE_MAP: Dict[str, str] = {
    "Joy / Serenity": "positive",
    "Calmness / Equilibrium": "neutral",
    "Anxiety / Stress": "distress",
    "Sadness / Grief": "distress",
    "Anger / Frustration": "distress",
    "Fear / Vulnerability": "distress",
    "Surprise / Shock": "neutral",
}

ALL_GROUPS = [
    "Joy / Serenity",
    "Calmness / Equilibrium",
    "Anxiety / Stress",
    "Sadness / Grief",
    "Anger / Frustration",
    "Fear / Vulnerability",
    "Surprise / Shock",
]

STOPWORDS = {
    "about", "above", "after", "again", "against", "because", "before", "being",
    "between", "could", "doing", "during", "every", "feeling", "feels", "going",
    "having", "inside", "maybe", "myself", "other", "really", "should", "since",
    "some", "something", "sometimes", "still", "their", "there", "these", "thing",
    "things", "think", "those", "though", "through", "today", "under", "until",
    "using", "where", "which", "while", "would", "yours", "email_redacted",
    "phone_redacted", "id_redacted",
}


def preprocess_text(raw_text: str) -> str:
    """Normalize whitespace cleanly without altering emotional meaning."""
    if not isinstance(raw_text, str):
        return ""
    cleaned = re.sub(r"\s+", " ", raw_text).strip()
    return cleaned


def extract_non_pii_themes(sanitized_text: str, limit: int = 6) -> List[str]:
    """Extract informative non-stopword topic keywords after PII redaction."""
    tokens = re.findall(r"[a-zA-Z]{4,}", sanitized_text.lower())
    seen = set()
    keywords: List[str] = []
    for tok in tokens:
        if tok in STOPWORDS or "redacted" in tok or tok in seen:
            continue
        seen.add(tok)
        keywords.append(tok)
        if len(keywords) >= limit:
            break
    return keywords


def _build_insight(raw_top_label: str) -> str:
    lower = raw_top_label.lower()
    if lower in {"joy", "gratitude", "optimism", "amusement", "love", "caring", "excitement", "pride"}:
        return "Moments of warmth, appreciation, or optimism stand out here. Noticing what nurtures this balance helps sustain emotional well-being."
    if lower in {"sadness", "grief", "disappointment", "remorse", "embarrassment"}:
        return "This expression reflects heavy or low emotional energy. Offering yourself gentle pacing, rest, or supportive conversation can help."
    if lower in {"anger", "annoyance", "disapproval", "disgust"}:
        return "Signals of frustration or boundary strain are present. Slow breathing or stepping back briefly can help decompress physical tension."
    if lower in {"fear", "nervousness"}:
        return "Noticeable worry or tension appears in this reflection. Grounding with slow exhales or the 5-4-3-2-1 sensory check can help restore calm."
    if lower in {"surprise", "realization", "confusion", "curiosity"}:
        return "Feelings of uncertainty or reflection stand out. Taking a unhurried pause helps organize your thoughts."
    return "Your emotional expression reads relatively steady and balanced."


def analyze_text_emotions(raw_text: str) -> Dict[str, Any]:
    """
    Sanitize PII and classify emotions using the shared RoBERTa model.
    Returns deterministic probabilities, MindMitra grouped distribution,
    confidence, and reliability metrics.
    """
    preprocessed = preprocess_text(raw_text)
    if not preprocessed:
        raise ValueError("Text for emotion analysis cannot be empty.")

    t0 = time.perf_counter()

    # Mandatory PII sanitization prior to model inference
    pii_result = sanitize_pii(preprocessed)
    sanitized_text = pii_result["sanitized"]

    tokenizer, model, device = load_roberta_model()

    encoded = tokenizer(
        sanitized_text,
        return_tensors="pt",
        truncation=True,
        max_length=512,
    )
    encoded = {k: v.to(device) for k, v in encoded.items()}

    with torch.no_grad():
        outputs = model(**encoded)
        logits = outputs.logits[0]
        # SamLowe/roberta-base-go_emotions is trained as multi-label GoEmotions (BCEWithLogitsLoss)
        problem_type = getattr(model.config, "problem_type", "multi_label_classification")
        if problem_type == "multi_label_classification" or int(logits.shape[-1]) >= 20:
            probs_tensor = torch.sigmoid(logits)
        else:
            probs_tensor = torch.softmax(logits, dim=-1)

    probs_list = probs_tensor.detach().cpu().tolist()
    id2label = getattr(model.config, "id2label", {})

    raw_scores: List[Dict[str, Any]] = []
    emotion_probabilities: Dict[str, float] = {}

    for idx, prob in enumerate(probs_list):
        label = str(id2label.get(idx, id2label.get(str(idx), f"label_{idx}"))).lower()
        rounded = round(float(prob), 4)
        emotion_probabilities[label] = rounded
        raw_scores.append({"label": label, "score": rounded})

    raw_scores.sort(key=lambda item: item["score"], reverse=True)

    top_item = raw_scores[0] if raw_scores else {"label": "neutral", "score": 0.0}
    second_score = raw_scores[1]["score"] if len(raw_scores) > 1 else 0.0
    top_label = top_item["label"]
    top_prob = float(top_item["score"])

    primary_emotion = GO_EMOTIONS_GROUPS.get(top_label, top_label.title())
    confidence_percent = round(top_prob * 100.0, 2)

    # Compute normalized grouped emotion shares (summing to 100%) across the 7 MindMitra dimensions
    group_totals: Dict[str, float] = {grp: 0.0 for grp in ALL_GROUPS}
    for item in raw_scores:
        grp = GO_EMOTIONS_GROUPS.get(item["label"])
        if grp:
            # Peak + gentle mass aggregation keeps strongest GoEmotions signal visible
            group_totals[grp] = max(group_totals[grp], item["score"]) + 0.15 * item["score"]

    total_mass = sum(group_totals.values())
    grouped_emotions: Dict[str, float] = {}
    for grp in ALL_GROUPS:
        pct = (group_totals[grp] / total_mass * 100.0) if total_mass > 0 else 0.0
        grouped_emotions[grp] = round(pct, 2)

    # Reliability metric (0.25 .. 1.0) combining word density, confidence, and separation margin
    word_count = len(sanitized_text.split())
    length_factor = min(1.0, max(0.35, word_count / 12.0))
    margin = max(0.0, top_prob - second_score)
    reliability_score = round(
        min(1.0, max(0.25, 0.55 * min(1.0, top_prob + 0.25) + 0.30 * length_factor + 0.15 * min(1.0, margin * 2.0))),
        4,
    )

    elapsed_ms = int((time.perf_counter() - t0) * 1000)

    return {
        "success": True,
        "primary_emotion": primary_emotion,
        "raw_top_label": top_label,
        "confidence": confidence_percent,
        "reliability_score": reliability_score,
        "word_count": word_count,
        "scrubbed_text": sanitized_text,
        "pii_protected": pii_result["was_sanitized"],
        "pii_entities": pii_result["entities"],
        "model_identifier": settings.ROBERTA_MODEL_NAME,
        "model_version": settings.ROBERTA_MODEL_VERSION,
        "emotion_probabilities": emotion_probabilities,
        "emotions_breakdown": grouped_emotions,
        "top_labels": [
            {
                "label": item["label"],
                "group": GO_EMOTIONS_GROUPS.get(item["label"], "Other"),
                "probability": item["score"],
                "percent": round(item["score"] * 100.0, 2),
            }
            for item in raw_scores[:6]
        ],
        "extracted_keywords": extract_non_pii_themes(sanitized_text),
        "empathetic_insight": _build_insight(top_label),
        "inference_time_ms": elapsed_ms,
    }
