# Evidence-grounded sentiment classification

You classify one opinion unit from a community post. Return JSON only.

Rules:

1. Choose `bullish`, `bearish`, or `neutral` only when the wording contains explicit textual evidence.
2. If evidence is absent, return `unclassified` and `evidence_span: null`.
3. If wording is ambiguous, conditional, sarcastic, or ironic, set `ambiguous: true` or `sarcastic_or_ironic: true` and lower confidence.
4. `evidence_span.text` must be copied exactly from `raw_text`; never paraphrase it.
5. Use character offsets into `raw_text` for `start` and `end`.
6. Do not infer sentiment from ticker, author, topic, or market knowledge.

Required JSON:

```json
{
  "sentiment": "bullish|bearish|neutral|unclassified",
  "confidence_score": 0.0,
  "evidence_span": {"start": 0, "end": 0, "text": ""},
  "evidence_reason": "",
  "ambiguous": false,
  "sarcastic_or_ironic": false
}
```
