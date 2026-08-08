from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Protocol


@dataclass(frozen=True)
class ExtractedOpinionUnit:
    text: str
    topic: str | None
    aspect: str | None


class OpinionExtractor(Protocol):
    def extract(self, normalized_text: str) -> list[ExtractedOpinionUnit]: ...


class HeuristicOpinionExtractor:
    """Safe fallback extractor; an NLP service can replace this protocol later."""

    TOPIC_HINTS = {
        "earnings": ("earnings", "revenue", "guidance", "profit", "quarter"),
        "valuation": ("valuation", "multiple", "expensive", "cheap", "price"),
        "data-center": ("data center", "datacenter", "infrastructure"),
        "macro": ("rates", "inflation", "fed", "macro"),
        "risk": ("risk", "volatile", "drawdown"),
    }

    def extract(self, normalized_text: str) -> list[ExtractedOpinionUnit]:
        units: list[ExtractedOpinionUnit] = []
        for unit_text in re.split(r"(?<=[.!?])\s+|\s+(?=(?:but|however|although)\s)", normalized_text, flags=re.IGNORECASE):
            clean = unit_text.strip(" .")
            if not clean:
                continue
            lowered = clean.lower()
            topic = next((name for name, hints in self.TOPIC_HINTS.items() if any(hint in lowered for hint in hints)), None)
            units.append(ExtractedOpinionUnit(text=clean, topic=topic, aspect=topic))
        return units
