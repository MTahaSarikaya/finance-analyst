from __future__ import annotations

from ..models import ClassificationCandidate, ClassificationStatus, EvidenceSpan, ProcessedOpinionUnit, Sentiment

LOW_CONFIDENCE_THRESHOLD = 0.70
AMBIGUITY_MARKERS = ("maybe", "might", "could", "not sure", "lol", "/s", "sarcasm")


def evidence_is_exact(raw_text: str, evidence: EvidenceSpan | None) -> bool:
    if evidence is None or not evidence.text.strip():
        return False
    if evidence.start < 0 or evidence.end > len(raw_text) or evidence.start >= evidence.end:
        return False
    return raw_text[evidence.start:evidence.end] == evidence.text


def validate_candidate(raw_text: str, opinion_text: str, candidate: ClassificationCandidate) -> tuple[ClassificationStatus, bool, str]:
    lowered = opinion_text.lower()
    if candidate.sentiment == Sentiment.UNCLASSIFIED:
        return ClassificationStatus.UNCLASSIFIED, True, candidate.evidence_reason or "The classifier returned unclassified."
    if not evidence_is_exact(raw_text, candidate.evidence_span):
        return ClassificationStatus.UNCLASSIFIED, True, "Classification rejected because evidence_span is missing or is not an exact raw-text substring."
    if candidate.ambiguous or candidate.sarcastic_or_ironic or any(marker in lowered for marker in AMBIGUITY_MARKERS):
        return ClassificationStatus.LOW_CONFIDENCE, True, "Wording contains ambiguity or possible irony; evidence is retained but classification is downgraded."
    if candidate.confidence_score < LOW_CONFIDENCE_THRESHOLD:
        return ClassificationStatus.LOW_CONFIDENCE, True, f"Confidence {candidate.confidence_score:.2f} is below the {LOW_CONFIDENCE_THRESHOLD:.2f} threshold."
    return ClassificationStatus.SUPPORTED, False, candidate.evidence_reason or "Explicit evidence span supports the classification."


def build_processed_unit(*, unit_id: str, post_id: str, raw_text: str, opinion_text: str, topic: str | None, aspect: str | None, candidate: ClassificationCandidate, time_bucket: str | None, engagement_score: float | None) -> ProcessedOpinionUnit:
    status, low_confidence, reason = validate_candidate(raw_text, opinion_text, candidate)
    accepted_sentiment = candidate.sentiment if status in {ClassificationStatus.SUPPORTED, ClassificationStatus.LOW_CONFIDENCE} else Sentiment.UNCLASSIFIED
    accepted_evidence = candidate.evidence_span if status in {ClassificationStatus.SUPPORTED, ClassificationStatus.LOW_CONFIDENCE} else None
    return ProcessedOpinionUnit(id=unit_id, post_id=post_id, raw_text=raw_text, opinion_unit_text=opinion_text, topic=topic, aspect=aspect, sentiment=accepted_sentiment, confidence_score=candidate.confidence_score if accepted_evidence else 0, evidence_span=accepted_evidence, evidence_reason=reason, classification_status=status, low_confidence_flag=low_confidence, time_bucket=time_bucket, engagement_score=engagement_score)
