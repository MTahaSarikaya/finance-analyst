from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Sentiment(StrEnum):
    BULLISH = "bullish"
    BEARISH = "bearish"
    NEUTRAL = "neutral"
    UNCLASSIFIED = "unclassified"


class ClassificationStatus(StrEnum):
    SUPPORTED = "supported"
    LOW_CONFIDENCE = "low_confidence"
    UNCLASSIFIED = "unclassified"
    INVALID = "invalid"


class TimeBucket(StrEnum):
    DAY = "1D"
    WEEK = "1W"
    MONTH = "1M"


class RawPost(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    asset_symbol: str
    source: str
    author: str | None = None
    created_at: datetime | None = None
    text: str


class EvidenceSpan(BaseModel):
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    text: str = Field(min_length=1)


class ClassificationCandidate(BaseModel):
    sentiment: Sentiment
    confidence_score: float = Field(ge=0, le=1)
    evidence_span: EvidenceSpan | None = None
    evidence_reason: str | None = None
    ambiguous: bool = False
    sarcastic_or_ironic: bool = False


class ProcessedOpinionUnit(BaseModel):
    id: str
    post_id: str
    raw_text: str
    opinion_unit_text: str
    topic: str | None = None
    aspect: str | None = None
    sentiment: Sentiment = Sentiment.UNCLASSIFIED
    confidence_score: float = Field(default=0, ge=0, le=1)
    evidence_span: EvidenceSpan | None = None
    evidence_reason: str | None = None
    classification_status: ClassificationStatus = ClassificationStatus.UNCLASSIFIED
    low_confidence_flag: bool = True
    time_bucket: TimeBucket | None = None
    engagement_score: float | None = Field(default=None, ge=0)


class ProcessedPost(BaseModel):
    id: str
    asset_symbol: str
    source: str
    author: str | None = None
    created_at: datetime | None = None
    raw_text: str
    opinion_units: list[ProcessedOpinionUnit]
    processing_version: str = "sentiment-engine-v1"


class ProcessPostsRequest(BaseModel):
    posts: list[RawPost] = Field(min_length=1)


class ProcessPostsResponse(BaseModel):
    posts: list[ProcessedPost]
    summary: dict[str, int]


class ClusterFilters(BaseModel):
    topic: str | None = None
    sentiment: Sentiment | None = None
    time_bucket: TimeBucket | None = None
    include_unclassified: bool = False


class TopicCluster(BaseModel):
    topic: str
    post_count: int
    opinion_unit_count: int
    sentiment_breakdown: dict[Sentiment, int]
    representative_opinion_unit_ids: list[str]

