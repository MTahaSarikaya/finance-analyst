from __future__ import annotations

from typing import Protocol

from .models import FinancialContext


class FinancialContextRepository(Protocol):
    def save(self, context: FinancialContext) -> FinancialContext: ...
    def get(self, asset_symbol: str) -> FinancialContext | None: ...


class InMemoryFinancialContextRepository:
    def __init__(self) -> None:
        self._contexts: dict[str, FinancialContext] = {}

    def save(self, context: FinancialContext) -> FinancialContext:
        self._contexts[context.asset_symbol.upper()] = context
        return context

    def get(self, asset_symbol: str) -> FinancialContext | None:
        return self._contexts.get(asset_symbol.upper())
