import re


def normalize_text(text: str) -> str:
    """Deterministic normalization; never invents or rewrites evidence text."""
    return re.sub(r"\s+", " ", text).strip()


def split_opinion_units(text: str) -> list[str]:
    """Conservative sentence/conjunction split for the first engine version."""
    normalized = normalize_text(text)
    if not normalized:
        return []
    units = re.split(r"(?<=[.!?])\s+|\s+(?=(?:but|however|although|while)\s)", normalized, flags=re.IGNORECASE)
    return [unit.strip(" .") for unit in units if unit.strip(" .")]
