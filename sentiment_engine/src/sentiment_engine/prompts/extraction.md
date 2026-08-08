# Opinion unit and topic extraction

Split the post into independent opinion units. Preserve the exact text of each
unit. Extract a topic and aspect only when explicitly supported by the text.
Do not classify sentiment in this step. Return JSON only:

```json
{
  "opinion_units": [
    {"text": "exact substring", "topic": "earnings|null", "aspect": "guidance|null"}
  ]
}
```
