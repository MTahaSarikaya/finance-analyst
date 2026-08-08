from __future__ import annotations

from typing import Any

from .adapters import FinancialProviderAdapter
from .models import FinancialContext
from .repository import FinancialContextRepository


class FinancialIngestionService:
    def __init__(self, repository: FinancialContextRepository, adapter: FinancialProviderAdapter) -> None:
        self.repository = repository
        self.adapter = adapter

    def ingest(self, *, asset_symbol: str, payload: Any) -> FinancialContext:
        context = self.adapter.normalize(asset_symbol=asset_symbol.upper(), payload=payload)
        return self.repository.save(context)
