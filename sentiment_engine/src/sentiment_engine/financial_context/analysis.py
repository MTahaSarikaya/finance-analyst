from __future__ import annotations

from dataclasses import dataclass
import re

from .models import ClaimCategory, EvidenceMetric, FinancialAlignment, FinancialClaimAnalysis, FinancialContext, FinancialDimension, FinancialFact


@dataclass(frozen=True)
class ClaimRule:
    category: ClaimCategory
    patterns: tuple[str, ...]
    dimensions: tuple[FinancialDimension, ...]


CLAIM_RULES = (
    ClaimRule(ClaimCategory.BANKRUPTCY, (r"bankrupt", r"going under", r"collapse", r"can't pay", r"cannot pay", r"liquidity crisis"), (FinancialDimension.LIQUIDITY, FinancialDimension.CASH, FinancialDimension.DEBT, FinancialDimension.DEBT_MATURITY)),
    ClaimRule(ClaimCategory.NO_INVESTMENT, (r"stopped investing", r"no investment", r"not investing", r"cut capex", r"cutting investment"), (FinancialDimension.CAPEX, FinancialDimension.RD, FinancialDimension.STRATEGIC_INVESTMENT)),
    ClaimRule(ClaimCategory.PRICING, (r"overpriced", r"pricing is too high", r"too expensive", r"price.*because", r"cost pressure"), (FinancialDimension.MARGINS, FinancialDimension.PRICING, FinancialDimension.COST_PRESSURE)),
    ClaimRule(ClaimCategory.SHRINKING_BUSINESS, (r"business is shrinking", r"shrinking business", r"revenue is falling", r"sales are falling", r"getting worse", r"business is collapsing"), (FinancialDimension.REVENUE, FinancialDimension.PROFITABILITY, FinancialDimension.MARGINS)),
)


def detect_claim(text: str) -> tuple[ClaimCategory | None, list[FinancialDimension], str | None]:
    lowered = text.lower()
    for rule in CLAIM_RULES:
        if any(re.search(pattern, lowered) for pattern in rule.patterns):
            return rule.category, list(rule.dimensions), text
    return None, [], None


class FinancialClaimAnalyzer:
    """Deterministic first pass; an LLM may extract claims, but alignment stays fact-bound."""

    def analyze(self, *, post_id: str, asset_symbol: str, text: str, context: FinancialContext | None) -> FinancialClaimAnalysis:
        category, dimensions, claim_text = detect_claim(text)
        if category is None:
            return FinancialClaimAnalysis(post_id=post_id, asset_symbol=asset_symbol.upper(), claim_detected=False, evidence_explanation="No supported finance-related claim pattern was detected.")
        if context is None:
            return FinancialClaimAnalysis(post_id=post_id, asset_symbol=asset_symbol.upper(), claim_detected=True, claim_text=claim_text, claim_category=category, mapped_financial_dimensions=dimensions, evidence_explanation="Financial context is unavailable for this asset.")
        facts = [fact for fact in context.facts if fact.dimension in dimensions]
        alignment, selected, explanation, confidence = self._evaluate(category, facts)
        return FinancialClaimAnalysis(post_id=post_id, asset_symbol=asset_symbol.upper(), claim_detected=True, claim_text=claim_text, claim_category=category, mapped_financial_dimensions=dimensions, financial_alignment=alignment, evidence_metrics=[self._evidence_metric(fact, alignment) for fact in selected], evidence_explanation=explanation, evidence_period=self._period(selected), evidence_source_ids=[fact.source.source_id for fact in selected], analysis_confidence=confidence)

    def _evaluate(self, category: ClaimCategory, facts: list[FinancialFact]) -> tuple[FinancialAlignment, list[FinancialFact], str, float]:
        by_dimension: dict[FinancialDimension, list[FinancialFact]] = {}
        for fact in facts:
            by_dimension.setdefault(fact.dimension, []).append(fact)

        if category == ClaimCategory.BANKRUPTCY:
            cash = self._latest(by_dimension.get(FinancialDimension.CASH, []))
            liabilities = self._latest(by_dimension.get(FinancialDimension.LIQUIDITY, []))
            debt = self._latest(by_dimension.get(FinancialDimension.DEBT, []))
            selected = [fact for fact in (cash, liabilities, debt) if fact]
            if cash and liabilities and cash.value is not None and liabilities.value:
                ratio = cash.value / liabilities.value
                if ratio < 0.75:
                    return FinancialAlignment.SUPPORTED, selected, f"Cash is {ratio:.2f}x the available liquidity liability measure, which is consistent with financial stress; this is not a bankruptcy determination.", 0.72
                if ratio > 1.25:
                    return FinancialAlignment.CONTRADICTED, selected, f"Cash is {ratio:.2f}x the available liquidity liability measure, which does not support an immediate collapse claim.", 0.70
            return FinancialAlignment.INSUFFICIENT, selected, "Cash, liquidity, and debt evidence is incomplete or inconclusive for this claim.", 0.35

        if category == ClaimCategory.NO_INVESTMENT:
            investment_facts = [fact for fact in facts if fact.dimension in {FinancialDimension.CAPEX, FinancialDimension.RD}]
            changes = [fact.change_percent for fact in investment_facts if fact.change_percent is not None]
            if len(changes) >= 2 and all(change <= -10 for change in changes):
                return FinancialAlignment.SUPPORTED, investment_facts, "Capex and R&D both declined materially versus the prior comparable period.", 0.78
            if len(changes) >= 1 and all(change >= 10 for change in changes):
                return FinancialAlignment.CONTRADICTED, investment_facts, "Available investment metrics increased versus the prior comparable period.", 0.74
            return FinancialAlignment.INSUFFICIENT, investment_facts, "Investment evidence is partial or does not establish a clear reduction in investment.", 0.38

        if category == ClaimCategory.SHRINKING_BUSINESS:
            revenue = self._latest(by_dimension.get(FinancialDimension.REVENUE, []))
            profitability = self._latest(by_dimension.get(FinancialDimension.PROFITABILITY, []))
            selected = [fact for fact in (revenue, profitability) if fact]
            changes = [fact.change_percent for fact in selected if fact.change_percent is not None]
            if len(changes) >= 1 and any(change <= -10 for change in changes):
                return FinancialAlignment.SUPPORTED, selected, "At least one available revenue or profitability measure declined materially.", 0.69
            if len(changes) >= 2 and all(change >= 5 for change in changes):
                return FinancialAlignment.CONTRADICTED, selected, "Revenue and profitability measures both improved in the available comparison period.", 0.73
            return FinancialAlignment.INSUFFICIENT, selected, "Revenue and profitability trend evidence is incomplete or mixed.", 0.36

        if category == ClaimCategory.PRICING:
            margins = self._latest(by_dimension.get(FinancialDimension.MARGINS, []))
            costs = self._latest(by_dimension.get(FinancialDimension.COST_PRESSURE, []))
            selected = [fact for fact in (margins, costs) if fact]
            if margins and margins.change_percent is not None and margins.change_percent <= -5:
                return FinancialAlignment.SUPPORTED, selected, "Margin deterioration provides financial evidence consistent with a cost or pricing-pressure claim.", 0.64
            if margins and margins.change_percent is not None and margins.change_percent >= 5:
                return FinancialAlignment.CONTRADICTED, selected, "Margins improved in the available period, so the claim is not supported by margin pressure evidence.", 0.62
            return FinancialAlignment.INSUFFICIENT, selected, "Pricing commentary and margin/cost evidence are insufficient to evaluate the claim.", 0.32

        return FinancialAlignment.INSUFFICIENT, facts, "No deterministic rule can evaluate this financial claim category.", 0.2

    @staticmethod
    def _latest(facts: list[FinancialFact]) -> FinancialFact | None:
        return facts[-1] if facts else None

    @staticmethod
    def _period(facts: list[FinancialFact]) -> str | None:
        periods = sorted({fact.period_label for fact in facts})
        return ", ".join(periods) if periods else None

    @staticmethod
    def _evidence_metric(fact: FinancialFact, alignment: FinancialAlignment) -> EvidenceMetric:
        relation = "supports" if alignment == FinancialAlignment.SUPPORTED else "weighs_against" if alignment == FinancialAlignment.CONTRADICTED else "context_only"
        return EvidenceMetric(fact_id=fact.fact_id, metric=fact.metric, value=fact.value, unit=fact.unit, period_label=fact.period_label, relationship=relation, source=fact.source)
