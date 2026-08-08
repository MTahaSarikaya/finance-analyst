from __future__ import annotations

from fastapi import APIRouter, HTTPException

from .analysis import FinancialClaimAnalyzer
from .models import AnalyzeClusterRequest, EnrichedClusterSummary, FinancialClaimAnalysis, FinancialContext, FinancialIngestRequest
from .repository import InMemoryFinancialContextRepository

router = APIRouter(prefix="/v1")
repository = InMemoryFinancialContextRepository()
analyzer = FinancialClaimAnalyzer()
_analyses: list[FinancialClaimAnalysis] = []


@router.post("/financial-context/{symbol}/ingest", response_model=FinancialContext)
def ingest_financial_context(symbol: str, request: FinancialIngestRequest) -> FinancialContext:
    if request.context.asset_symbol.upper() != symbol.upper():
        raise HTTPException(status_code=400, detail="asset symbol in path and payload must match")
    return repository.save(request.context)


@router.get("/assets/{symbol}/financial-context", response_model=FinancialContext)
def get_financial_context(symbol: str) -> FinancialContext:
    context = repository.get(symbol)
    if context is None:
        raise HTTPException(status_code=404, detail="financial context not found")
    return context


@router.post("/assets/{symbol}/topic-clusters/{topic}/financial-alignment", response_model=list[FinancialClaimAnalysis])
def analyze_topic_cluster(symbol: str, topic: str, request: AnalyzeClusterRequest) -> list[FinancialClaimAnalysis]:
    context = repository.get(symbol)
    results = [analyzer.analyze(post_id=post.post_id, asset_symbol=symbol, text=post.text, context=context) for post in request.posts if post.topic == topic or topic == "all"]
    _analyses.extend(results)
    return results


@router.get("/assets/{symbol}/enriched-cluster-summaries", response_model=list[EnrichedClusterSummary])
def get_enriched_cluster_summaries(symbol: str) -> list[EnrichedClusterSummary]:
    asset_analyses = [analysis for analysis in _analyses if analysis.asset_symbol == symbol.upper() and analysis.claim_detected]
    grouped: dict[str, list[FinancialClaimAnalysis]] = {}
    for analysis in asset_analyses:
        topic = analysis.claim_category.value if analysis.claim_category else "other"
        grouped.setdefault(topic, []).append(analysis)
    return [EnrichedClusterSummary(asset_symbol=symbol.upper(), topic=topic, post_count=len({analysis.post_id for analysis in analyses}), claim_count=len(analyses), alignment_breakdown={alignment: sum(analysis.financial_alignment == alignment for analysis in analyses) for alignment in ("supported_by_financials", "contradicted_by_financials", "insufficient_financial_evidence")}, representative_claims=analyses[:3]) for topic, analyses in grouped.items()]
