from __future__ import annotations

from typing import Protocol

from ..models import ClassificationCandidate


class SentimentClassifier(Protocol):
    def classify(self, *, raw_text: str, opinion_unit_text: str, topic: str | None, aspect: str | None) -> ClassificationCandidate: ...


class UnclassifiedClassifier:
    """Production-safe default until an LLM/NLP classifier is configured."""

    def classify(self, **_: object) -> ClassificationCandidate:
        return ClassificationCandidate(
            sentiment="unclassified",
            confidence_score=0,
            evidence_span=None,
            evidence_reason="No evidence-grounded classifier is configured.",
        )
