# Evidence-grounded sentiment engine

This package turns community posts into auditable opinion units. It deliberately
defaults to `unclassified` unless a classifier returns a sentiment with an
exact, non-empty evidence span found in the original text.

The package is split into deterministic processing, model-provider protocols,
validation, and API transport. A future LLM or NLP provider can implement the
protocols without changing the API contract or frontend models.

## Local run

```bash
pip install -e ".[dev]"
uvicorn sentiment_engine.api.main:app --reload
```
