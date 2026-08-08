from sentiment_engine.models import ClassificationCandidate, EvidenceSpan, Sentiment
from sentiment_engine.processing.validation import validate_candidate


def test_missing_evidence_becomes_unclassified() -> None:
    status, low_confidence, reason = validate_candidate(
        "Margins improved this quarter.",
        "Margins improved this quarter",
        ClassificationCandidate(sentiment=Sentiment.BULLISH, confidence_score=0.95),
    )
    assert status == "unclassified"
    assert low_confidence is True
    assert "evidence_span" in reason


def test_exact_evidence_can_be_supported() -> None:
    raw = "Margins improved this quarter."
    candidate = ClassificationCandidate(
        sentiment=Sentiment.BULLISH,
        confidence_score=0.95,
        evidence_span=EvidenceSpan(start=0, end=len(raw), text=raw),
    )
    status, low_confidence, _ = validate_candidate(raw, raw.rstrip("."), candidate)
    assert status == "supported"
    assert low_confidence is False


def test_ambiguous_language_is_low_confidence() -> None:
    raw = "Maybe margins improve next quarter."
    candidate = ClassificationCandidate(
        sentiment=Sentiment.BULLISH,
        confidence_score=0.9,
        evidence_span=EvidenceSpan(start=0, end=len(raw), text=raw),
    )
    status, low_confidence, _ = validate_candidate(raw, raw, candidate)
    assert status == "low_confidence"
    assert low_confidence is True
