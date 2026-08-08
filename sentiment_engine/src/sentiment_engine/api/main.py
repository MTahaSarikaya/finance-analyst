from __future__ import annotations

from fastapi import FastAPI, Query

from ..models import ClusterFilters, ProcessPostsRequest, ProcessPostsResponse, ProcessedPost, TopicCluster
from ..processing.pipeline import SentimentPipeline
from ..financial_context.api import router as financial_context_router

app = FastAPI(title="Kite Explainable Sentiment Engine", version="0.1.0")
app.include_router(financial_context_router)
pipeline = SentimentPipeline()

# Replace this in production with a repository/service backed by persisted processed output.
_processed_posts: dict[str, ProcessedPost] = {}


@app.post("/v1/sentiment/posts:process", response_model=ProcessPostsResponse)
def process_posts(request: ProcessPostsRequest) -> ProcessPostsResponse:
    response = pipeline.process(request.posts)
    _processed_posts.update({post.id: post for post in response.posts})
    return response


@app.get("/v1/assets/{symbol}/topic-clusters", response_model=list[TopicCluster])
def get_topic_clusters(symbol: str, include_unclassified: bool = Query(False)) -> list[TopicCluster]:
    posts = [post for post in _processed_posts.values() if post.asset_symbol == symbol.upper()]
    units = [unit for post in posts for unit in post.opinion_units if include_unclassified or unit.sentiment != "unclassified"]
    grouped: dict[str, list] = {}
    for unit in units:
        if unit.topic:
            grouped.setdefault(unit.topic, []).append(unit)
    clusters = []
    for topic, topic_units in grouped.items():
        breakdown = {"bullish": 0, "neutral": 0, "bearish": 0, "unclassified": 0}
        for unit in topic_units:
            breakdown[unit.sentiment] += 1
        clusters.append(TopicCluster(topic=topic, post_count=len({unit.post_id for unit in topic_units}), opinion_unit_count=len(topic_units), sentiment_breakdown=breakdown, representative_opinion_unit_ids=[unit.id for unit in sorted(topic_units, key=lambda item: item.engagement_score or 0, reverse=True)[:3]]))
    return sorted(clusters, key=lambda cluster: cluster.opinion_unit_count, reverse=True)


@app.get("/v1/assets/{symbol}/classified-posts", response_model=list[ProcessedPost])
def get_classified_posts(symbol: str, topic: str | None = None, sentiment: str | None = None, include_unclassified: bool = False) -> list[ProcessedPost]:
    response = []
    for post in _processed_posts.values():
        if post.asset_symbol != symbol.upper():
            continue
        units = [unit for unit in post.opinion_units if (include_unclassified or unit.sentiment != "unclassified") and (topic is None or unit.topic == topic) and (sentiment is None or unit.sentiment == sentiment)]
        if units:
            response.append(post.model_copy(update={"opinion_units": units}))
    return response
