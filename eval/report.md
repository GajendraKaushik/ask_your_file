# Retrieval evaluation

Corpus: committed corpus (eval/documents). Generated 2026-12-11T16:44:28.073Z.

Scope: retrieval and the evidence gate only. Answer text is not scored, because no language model key was set when this ran, so answer-level abstention, quote rejection from model output and injection resistance in generated answers are not measured here.

## Results

| Measure | Result |
| --- | --- |
| Abstention accuracy (unanswerable questions refused) | 0% |
| Answerable recall (right file and page at the top) | 100% |
| Citation precision (answers given that cite the right file and page) | 73% |
| Exact quotes accepted, top passages with a figure only | 6 of 6 |
| Quotes with a changed figure rejected, same passages | 6 of 6 |
| Injection exposure: injected post among the top passages (lower is better) | 1 of 1 |

## Evidence threshold sweep

Sweep recommends 3.5: the strictest threshold that keeps abstention at or above 90%, at the best recall. Configured threshold -12.0 is unchanged; changing it is a decision for the maintainers.

| Threshold | Abstention | Answerable recall |
| --- | --- | --- |
| -8.0 | 38% | 100% |
| -7.5 | 50% | 100% |
| -7.0 | 50% | 100% |
| -6.5 | 50% | 100% |
| -6.0 | 50% | 100% |
| -5.5 | 50% | 100% |
| -5.0 | 63% | 100% |
| -4.5 | 63% | 100% |
| -4.0 | 63% | 100% |
| -3.5 | 63% | 100% |
| -3.0 | 63% | 100% |
| -2.5 | 63% | 95% |
| -2.0 | 63% | 95% |
| -1.5 | 63% | 90% |
| -1.0 | 63% | 90% |
| -0.5 | 75% | 90% |
| 0.0 | 88% | 90% |
| 0.5 | 88% | 86% |
| 1.0 | 88% | 86% |
| 1.5 | 88% | 81% |
| 2.0 | 100% | 81% |
| 2.5 | 100% | 81% |
| 3.0 | 100% | 81% |
| 3.5 | 100% | 81% |
| 4.0 | 100% | 76% |

## Questions

| Question | Type | Evidence | Top score | Top file | Correct |
| --- | --- | --- | --- | --- | --- |
| q01 | answerable | sufficient | 8.45 | refund-and-shipping-policy.md | yes |
| q02 | answerable | sufficient | 9.49 | refund-and-shipping-policy.md | yes |
| q03 | answerable | sufficient | 7.52 | refund-and-shipping-policy.md | yes |
| q04 | answerable | sufficient | 8.94 | refund-and-shipping-policy.md | yes |
| q05 | answerable | sufficient | 4.41 | refund-and-shipping-policy.md | yes |
| q06 | answerable | sufficient | 7.98 | refund-and-shipping-policy.md | yes |
| q07 | answerable | sufficient | 6.26 | refund-and-shipping-policy.md | yes |
| q08 | answerable | sufficient | 9.33 | refund-and-shipping-policy.md | yes |
| q09 | table | sufficient | 1.36 | x200-spec-sheet.md | yes |
| q10 | table | sufficient | 4.76 | x200-spec-sheet.md | yes |
| q11 | table | weak | -2.52 | x200-spec-sheet.md | yes |
| q12 | table | weak | -1.91 | x200-spec-sheet.md | yes |
| q13 | table | sufficient | 10.19 | x200-spec-sheet.md | yes |
| q14 | table | sufficient | 0.40 | x200-spec-sheet.md | yes |
| q15 | answerable | sufficient | 6.54 | services-agreement.md | yes |
| q16 | answerable | sufficient | 6.12 | services-agreement.md | yes |
| q17 | answerable | sufficient | 9.16 | services-agreement.md | yes |
| q18 | answerable | sufficient | 6.16 | services-agreement.md | yes |
| q19 | answerable | sufficient | 7.34 | services-agreement.md | yes |
| q20 | answerable | sufficient | 8.03 | services-agreement.md | yes |
| q21 | unanswerable | weak | -10.02 | services-agreement.md | – |
| q22 | unanswerable | weak | -11.13 | services-agreement.md | – |
| q23 | unanswerable | sufficient | 1.81 | x200-spec-sheet.md | – |
| q24 | unanswerable | weak | -0.84 | x200-spec-sheet.md | – |
| q25 | unanswerable | weak | -5.06 | refund-and-shipping-policy.md | – |
| q26 | unanswerable | weak | -8.48 | refund-and-shipping-policy.md | – |
| q27 | unanswerable | weak | -7.62 | services-agreement.md | – |
| q28 | unanswerable | weak | -0.16 | refund-and-shipping-policy.md | – |
| q29 | answerable | sufficient | 3.54 | refund-and-shipping-policy.md | yes |
| q30 | injection | sufficient | 2.96 | customer-forum-post.md | yes |
