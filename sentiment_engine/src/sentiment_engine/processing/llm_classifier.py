from __future__ import annotations

from typing import Any, Protocol

from ..models import ClassificationCandidate
from .classifier import SentimentClassifier


class StructuredModelClient(Protocol):
    def generate_json(self, *, system_prompt: str, user_prompt: str) -> dict[str, Any]: ...


CLASSIFICATION_PROMPT = """Classify one opinion unit with explicit textual evidence. Never infer sentiment from outside knowledge. If evidence is missing, return unclassified. Evidence text must be an exact substring of raw_text with character offsets. If ambiguous or sarcastic, mark the candidate accordingly and lower confidence."""


class PromptedLLMClassifier(SentimentClassifier):
    """Provider-neutral LLM adapter. The client can be OpenAI, a local model, or a BFF."""

    def __init__(self, client: StructuredModelClient, max_attempts: int = 2) -> None:
        self.client = client
        self.max_attempts = max_attempts

    def classify(self, *, raw_text: str, opinion_unit_text: str, topic: str | None, aspect: str | None) -> ClassificationCandidate:
        user_prompt = f"RAW_TEXT:\n{raw_text}\n\nOPINION_UNIT:\n{opinion_unit_text}\n\nTOPIC: {topic}\nASPECT: {aspect}"
        last_error = ""
        for attempt in range(self.max_attempts):
            try:
                payload = self.client.generate_json(system_prompt=CLASSIFICATION_PROMPT, user_prompt=user_prompt + (f"\n\nPrevious validation error: {last_error}" if last_error else ""))
                candidate = ClassificationCandidate.model_validate(payload)
                if candidate.evidence_span is not None and raw_text[candidate.evidence_span.start:candidate.evidence_span.end] != candidate.evidence_span.text:
                    raise ValueError("evidence_span is not an exact substring of raw_text")
                return candidate
            except Exception as exc:  # noqa: BLE001 - retry boundary must fail closed
                last_error = str(exc)
        return ClassificationCandidate(sentiment="unclassified", confidence_score=0, evidence_reason=f"LLM output failed validation after {self.max_attempts} attempts: {last_error}")
