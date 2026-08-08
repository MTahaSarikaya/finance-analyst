from __future__ import annotations

from datetime import datetime, timezone

from ..models import ProcessedPost, ProcessPostsResponse, RawPost
from .classifier import SentimentClassifier, UnclassifiedClassifier
from .extractors import HeuristicOpinionExtractor, OpinionExtractor
from .normalization import normalize_text
from .validation import build_processed_unit


class SentimentPipeline:
    def __init__(self, *, extractor: OpinionExtractor | None = None, classifier: SentimentClassifier | None = None) -> None:
        self.extractor = extractor or HeuristicOpinionExtractor()
        self.classifier = classifier or UnclassifiedClassifier()

    def process_post(self, post: RawPost) -> ProcessedPost:
        normalized = normalize_text(post.text)
        extracted_units = self.extractor.extract(normalized)
        processed_units = []
        for index, extracted in enumerate(extracted_units):
            candidate = self.classifier.classify(raw_text=post.text, opinion_unit_text=extracted.text, topic=extracted.topic, aspect=extracted.aspect)
            processed_units.append(build_processed_unit(unit_id=f"{post.id}:unit:{index}", post_id=post.id, raw_text=post.text, opinion_text=extracted.text, topic=extracted.topic, aspect=extracted.aspect, candidate=candidate, time_bucket=None, engagement_score=None))
        return ProcessedPost(id=post.id, asset_symbol=post.asset_symbol.upper(), source=post.source, author=post.author, created_at=post.created_at, raw_text=post.text, opinion_units=processed_units)

    def process(self, posts: list[RawPost]) -> ProcessPostsResponse:
        processed = [self.process_post(post) for post in posts]
        summary = {"posts": len(processed), "opinion_units": sum(len(post.opinion_units) for post in processed), "supported": sum(unit.classification_status == "supported" for post in processed for unit in post.opinion_units), "low_confidence": sum(unit.classification_status == "low_confidence" for post in processed for unit in post.opinion_units), "unclassified": sum(unit.classification_status == "unclassified" for post in processed for unit in post.opinion_units)}
        return ProcessPostsResponse(posts=processed, summary=summary)
