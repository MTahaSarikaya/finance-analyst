from __future__ import annotations

from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field


class FinancialDimension(StrEnum):
    REVENUE = "revenue"
    PROFITABILITY = "profitability"
    MARGINS = "margins"
    CAPEX = "capex"
    RD = "r_and_d"
    STRATEGIC_INVESTMENT = "strategic_investment"
    CASH = "cash"
    LIQUIDITY = "liquidity"
    DEBT = "debt"
    DEBT_MATURITY = "debt_maturity"
    PRICING = "pricing"
    COST_PRESSURE = "cost_pressure"
    OUTLOOK = "outlook"
    RISK_DISCLOSURE = "risk_disclosure"


class ClaimCategory(StrEnum):
    BANKRUPTCY = "bankruptcy_or_liquidity"
    NO_INVESTMENT = "investment_or_capex"
    PRICING = "pricing_or_cost_pressure"
    SHRINKING_BUSINESS = "revenue_or_profitability_decline"
    OTHER_FINANCIAL = "other_financial"


class FinancialAlignment(StrEnum):
    SUPPORTED = "supported_by_financials"
    CONTRADICTED = "contradicted_by_financials"
    INSUFFICIENT = "insufficient_financial_evidence"


class PeriodType(StrEnum):
    QUARTER = "quarter"
    YEAR = "year"
    POINT_IN_TIME = "point_in_time"
    GUIDANCE = "guidance"


class SourceCitation(BaseModel):
    source_id: str
    source_type: str
    source_label: str
    source_url: str | None = None
    published_at: date | None = None
    page_or_section: str | None = None
    excerpt: str | None = None


class FinancialFact(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fact_id: str
    asset_symbol: str
    dimension: FinancialDimension
    metric: str
    value: float | None = None
    unit: str | None = None
    period_label: str
    period_type: PeriodType
    period_end: date | None = None
    prior_value: float | None = None
    change_percent: float | None = None
    source: SourceCitation
    extraction_confidence: float = Field(ge=0, le=1)


class IncomeStatementData(BaseModel):
    asset_symbol: str
    period_label: str
    revenue: FinancialFact | None = None
    gross_profit: FinancialFact | None = None
    operating_income: FinancialFact | None = None
    net_income: FinancialFact | None = None
    gross_margin: FinancialFact | None = None
    operating_margin: FinancialFact | None = None


class BalanceSheetData(BaseModel):
    asset_symbol: str
    period_label: str
    cash_and_equivalents: FinancialFact | None = None
    current_assets: FinancialFact | None = None
    current_liabilities: FinancialFact | None = None
    total_debt: FinancialFact | None = None
    net_debt: FinancialFact | None = None


class CashFlowData(BaseModel):
    asset_symbol: str
    period_label: str
    operating_cash_flow: FinancialFact | None = None
    free_cash_flow: FinancialFact | None = None
    capital_expenditures: FinancialFact | None = None


class InvestmentData(BaseModel):
    asset_symbol: str
    period_label: str
    capex: FinancialFact | None = None
    research_and_development: FinancialFact | None = None
    strategic_initiatives: list[SourceCitation] = Field(default_factory=list)


class DebtLiquidityData(BaseModel):
    asset_symbol: str
    period_label: str
    cash: FinancialFact | None = None
    total_debt: FinancialFact | None = None
    current_debt: FinancialFact | None = None
    debt_maturities: list[FinancialFact] = Field(default_factory=list)
    liquidity_facilities: list[FinancialFact] = Field(default_factory=list)


class CommentaryEvidence(BaseModel):
    asset_symbol: str
    topic: FinancialDimension
    text: str
    source: SourceCitation
    stance: str | None = None


class FinancialContext(BaseModel):
    asset_symbol: str
    as_of: datetime
    facts: list[FinancialFact] = Field(default_factory=list)
    commentary: list[CommentaryEvidence] = Field(default_factory=list)
    risk_disclosures: list[CommentaryEvidence] = Field(default_factory=list)


class FinancialIngestRequest(BaseModel):
    context: FinancialContext


class ClaimPostInput(BaseModel):
    post_id: str
    text: str
    topic: str | None = None


class AnalyzeClusterRequest(BaseModel):
    posts: list[ClaimPostInput]


class EvidenceMetric(BaseModel):
    fact_id: str
    metric: str
    value: float | None
    unit: str | None
    period_label: str
    relationship: str
    source: SourceCitation


class FinancialClaimAnalysis(BaseModel):
    post_id: str
    asset_symbol: str
    claim_detected: bool
    claim_text: str | None = None
    claim_category: ClaimCategory | None = None
    mapped_financial_dimensions: list[FinancialDimension] = Field(default_factory=list)
    financial_alignment: FinancialAlignment = FinancialAlignment.INSUFFICIENT
    evidence_metrics: list[EvidenceMetric] = Field(default_factory=list)
    evidence_explanation: str
    evidence_period: str | None = None
    evidence_source_ids: list[str] = Field(default_factory=list)
    analysis_confidence: float = Field(default=0, ge=0, le=1)
    evidence_explanation_source: str = "deterministic_rule"


class EnrichedClusterSummary(BaseModel):
    asset_symbol: str
    topic: str
    post_count: int
    claim_count: int
    alignment_breakdown: dict[FinancialAlignment, int]
    representative_claims: list[FinancialClaimAnalysis] = Field(default_factory=list)
