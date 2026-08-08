from __future__ import annotations

from typing import Any, Protocol

from .models import FinancialContext


class FinancialProviderAdapter(Protocol):
    """Maps SEC, market-data, filings, or internal BFF responses to our contract."""

    def normalize(self, *, asset_symbol: str, payload: Any) -> FinancialContext: ...


class FilingAdapterSkeleton:
    def normalize(self, *, asset_symbol: str, payload: Any) -> FinancialContext:
        raise NotImplementedError("Implement provider-specific filing parsing here; return FinancialContext only.")
