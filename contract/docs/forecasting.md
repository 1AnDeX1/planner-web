# Forecasting (plan 07: the primitive engine)

How a forecast for a new issue is made, what is stored, and which parts are meant to stay when real mathematics replaces the primitive
engine. Decisions are in [ADR 0008](adr/0008-simple-forecast-engine.md), tables in [DATABASE.md](DATABASE.md) (4.11, 4.12, 6),
error codes in [error-codes.md](error-codes.md).

The reference of the engine is `tests/fixtures/simple/simple_engine_ref.py` with its 21 cases in `simple_cases.json`; the C# engine
(`Planner.Domain/Forecasting`) reproduces every case (integers exactly, `double` within `1e-9`). If this text and the reference ever
disagree, that is a defect of one of them: it is settled with the author, never fixed silently on one side.

## What a forecast is

The user describes a **new** issue (title, optional description, type, components, labels, complexity 1..10, own estimate). The system
finds similar **completed** issues of the project, weighs them by similarity and answers with the **active time** (minutes spent really
working, see [sync.md](sync.md)) as a range **P15 – P50 – P85**, a **confidence** level, the **risk** of exceeding the user's estimate and
the **analogs** with a short *why similar* for each. The user may exclude an analog, make one count less or more, or add an issue of their own;
the forecast is recalculated and shows *was → now*. When the history is too thin or too scattered, the answer is a **refusal**
(`status: "abstained"` with a reason), which is a normal answer, not an error (HTTP `200`/`201`).

## Pure function

```
IForecastEngine.Run(ForecastRequest, HistorySnapshot, ForecastParameters) → ForecastResult
```

No database, no clock, no randomness, no state: the application layer loads the history (`IHistoryProvider`), passes it in and stores the result.
`SimpleForecastEngine` is thread-safe and the same input always gives the same bits, whatever the order of the issues in the snapshot (the
ranking key is a total order).

Of `ForecastParameters` the primitive engine uses only `k`, `nMin`, `wMax`, `omega.*`, `riskMediumFrom` and `riskHighFrom`; the other keys are
kept for later. Its own thresholds (`Forecasting:Simple:*`: `MinWeight` 0.05, `HighNEff` 6, `HighMeanSimilarity` 0.6, `MediumNEff` 3,
`MediumMeanSimilarity` 0.4) are configuration. `engine = "simple"`, `modelVersion = "simple-1.0"`, `nominalCoverage = 0.70` are constants.

## Algorithm

1. **Pool.** Issues of the history completed strictly **before** `asOf`. For each the distance `d` (step 2) is computed; the pool is
   sorted by `(d ascending, completedAt descending, key by ordinal comparison)`. An empty pool is a refusal `noHistory`.
2. **Distance (Gower).** Five features in the fixed order *type, labels, components, complexity, text*; each has a dissimilarity `δ ∈ [0,1]`
   and is **skipped** when it cannot be compared:

   | Feature | Available when | `δ` |
   |---|---|---|
   | type | both types known | `0` if equal, else `1` |
   | labels, components | not both sets empty | `1 − |A∩B| / |A∪B|` |
   | complexity | both known | `|c₁ − c₂| / 9` |
   | text | both token sets non-empty | `1 − |T₁∩T₂| / |T₁∪T₂|` (Jaccard over **distinct** tokens) |

   `d = Σ ωₘ·δₘ / Σ ωₘ` over the available features with `ωₘ > 0`; no feature available gives `d = 1`. The contribution of a feature
   is `ωₘ·δₘ / Σ ωₘ` (they add up to `d`; `null` for a skipped feature). `similarity = 1 − d`. The operations are done in exactly this order.
3. **Cut by count.** `active` is the pool without the issues the user excluded. `usableIssueCount = |active|`. If `|active| < nMin`:
   refusal `tooFewIssues`, with the 5 nearest issues of `active`. Excluding too much therefore ends in a refusal.
4. **Selection.** `selected` = first `k` of `active` ∪ issues of `active` that the user forced (exclusion wins over forcing; unknown ids are ignored).
   `shown` = first `k` of the **whole** pool ∪ `selected`, in pool order, so excluded analogs stay visible (with weight 0) and the next issue moves up.
5. **Weights.** For `i ∈ selected`: `rawᵢ = max(1 − dᵢ, minWeight) · f(hintᵢ)`, `f(less) = 0.5`, `f(normal) = 1`, `f(more) = 2`;
   `ŵᵢ = rawᵢ / Σ raw`; effective number of analogs `n_eff = (Σ raw)² / Σ raw²`. Others have weight 0.
6. **Quantiles.** Weighted, at **mid-cumulative positions**: the times `tᵢ` of the selected issues are sorted by `(t, rank)`;
   `cⱼ = Σ_{l<j} ŵₗ + ŵⱼ/2`; for `q ∈ {0.15, 0.50, 0.85}` the value is `t₀` for `q ≤ c₀`, `t_last` for `q ≥ c_last`, else the linear
   interpolation between the two neighbours. Rounding is half away from zero (floor and fraction, not `Math.Round`); `P ≥ 1`;
   monotonic: `p15 = min(p15, p50)`, `p85 = max(p85, p50)`.
7. **Spread.** `p85 / max(p15, 1) > wMax` is a refusal `spreadTooLarge` (with the 5 nearest of `active`).
   The order of refusals: `noHistory` → `tooFewIssues` → `spreadTooLarge`.
8. **Confidence.** `meanSim = Σ ŵᵢ·(1 − dᵢ)`. `high` if `n_eff ≥ HighNEff` and `meanSim ≥ HighMeanSimilarity`; else `medium` if
   `n_eff ≥ MediumNEff` and `meanSim ≥ MediumMeanSimilarity`; else `low`.
9. **Risk** (only with the user's estimate): `P(T > est) = Σ ŵᵢ·g(tᵢ)`, `g = 1` for `tᵢ > est`, `0.5` for `tᵢ = est`, else `0`;
   `low` below `riskMediumFrom`, `medium` below `riskHighFrom`, else `high`. The sum is clamped to `[0, 1]`: the normalized weights add up
   to 1 only within rounding, and a probability of 1.0000000000000002 would break the range checks of the table (the clamped value differs
   from the reference by less than its tolerance of 1e-9).
10. **Why similar**, for each shown analog, in this order: `sameType`; `sharedComponent` per common component (sorted, `value`);
    `sharedLabel` likewise; `similarComplexity` (`value` = the analog's complexity) if both known and `|Δ| ≤ 1`; `sharedTerms` if at least
    2 common tokens (`value` = up to 5 of them, sorted, joined with `,`).

### Worked example (`ok_typical`)

Request: `story`, component `export`, label `csv`, complexity 5, tokens `{csv, export, files, large, report}`, estimate 300 min.
History: 42 issues in three themes (export, auth, billing), `k = 10`, `nMin = 20`, default `ω = (type 1, labels 1, components 1, complexity 1, text 2)`.

*Distance of `P-007`* (story, `export`, `csv`, complexity 4, tokens `csv export files large report w06`): type `0`, labels `0`, components `0`,
complexity `|5 − 4| / 9 = 0.1111`, text `1 − 5/6 = 0.1667`. `num = 0 + 0 + 0 + 0.1111 + 2·0.1667 = 0.4444`, `den = 1+1+1+1+2 = 6`,
`d = 0.0741`, `similarity = 0.9259`; contributions `type 0, labels 0, components 0, complexity 0.0185, text 0.0556`.
The ten nearest (`P-007`, `P-003`, `P-011`, `P-005`, `P-008`, `P-013`, `P-009`, `P-014`, `P-002`, `P-012`) have `d` from 0.0741 to 0.1971.

*Weights.* `raw = 1 − d` for each (0.9259 … 0.8029), `Σ raw = 8.4114`, `n_eff = 9.9710`, `ŵ` from 0.0955 to 0.1101.

*Quantiles.* Times sorted by `(t, rank)`: 306 (`P-011`), 306 (`P-002`), 324 (`P-003`), 324 (`P-012`), 342, 360, 360, 396, 414, 432 with
mid-cumulative positions `c` = 0.0512, 0.1503, 0.2532, 0.3560, 0.4521, 0.5501, 0.6475, 0.7504, 0.8543, 0.9516.
`q = 0.15` is between `c₀`, `c₁` where both times are 306 → 306. `q = 0.50` lies between `c₄ = 0.4521` (342) and `c₅ = 0.5501` (360):
`342 + (0.50 − 0.4521)/(0.5501 − 0.4521) · 18 = 350.80` → 351. `q = 0.85` lies between `c₇ = 0.7504` (396) and `c₈ = 0.8543` (414):
413.25 → 413. **P15 / P50 / P85 = 306 / 351 / 413**, spread `413 / 306 = 1.35 ≤ 20`: no refusal.

*Confidence.* `meanSim = 0.8436`, `n_eff = 9.97 ≥ 6` → **high**.
*Risk.* All ten analogs took more than 300 minutes, so `P(T > 300) ≈ 1.0` → level **high**.

## What is stored

`planner.prediction` holds the input, the result (`status`, `abstainReason`, `p15/50/85`, `source`, `confidence`, risk, `effectiveAnalogCount`,
`usableIssueCount`), `engine`, `modelVersion`, a **snapshot of the forecast parameters** with its hash, `asOf`, `indexVersion` and, after a
recalculation, `previous_result` (*was → now*); `planner.prediction_analog` holds every analog **including excluded ones** (with a snapshot
of their time, estimate and completion date, so the display does not change when the history is recomputed) and, for a refusal, up to 5
`nearest` issues. Columns for later plans (`z`, `breakdown`, `calibrated`, the link to an issue of the tracker and the actual time)
exist and stay empty.

A forecast is private to its author: not even a team lead reads it (`forecast.not_found`).

## Recalculation

`POST …/forecasts/{id}/recalculate` carries the **complete** state of the user's actions (`excluded`, `weightHints`, `forced`,
`userEstimateMinutes`); a missing field is an empty list. It uses the **stored `asOf` and the stored parameter snapshot** together with the
**current** history, so that a team lead changing the parameters afterwards does not distort *was → now*: the difference between two revisions
comes only from the user's actions and from the history that was updated. `forced` ids that are not in the history (`not_found`) or were
completed at or after `asOf` (`completed_after_as_of`) are rejected; unknown ids in `excluded` and `weightHints` are ignored.
The exclusion `reason` is written like every enumeration of the API, in camelCase: `otherTechnology`, `anomaly`, `tooOld`, `other`
(the database keeps `other_technology`, `too_old`); the snake_case spelling is `validation.failed` (`excluded: ["invalid"]`).
Known limitation: when a recalculation ends in a refusal the user's actions are **not** stored (only the `nearest` issues are); the client keeps
its own state and may cancel an exclusion by sending the full state again.

## History cache

`IHistoryProvider` returns an immutable snapshot of the usable history of a project (eligible, not deleted in the tracker, ordered by
completion), cached by `(projectId, index_version)` (`Forecasting:HistoryCache:SlidingMinutes`, 30). The version is read **before** the
data, so a stale key can at worst hold newer data. Concurrent requests for one key share one load; loading a new version evicts the old one.
The snapshot holds the features of the snapshot table (`issue_features`: type, labels, components, complexity, **distinct** tokens), never the
current fields of the issue, and the filter `completedAt < asOf` is applied in memory, so one snapshot serves both "now" and a walk-forward
evaluation.

## The stable contract and what replaces it

Stays: `IForecastEngine`, the shape of `ForecastResult` (already has `z`, `breakdown`, `calibration`), `ForecastDto`, the tables and the
endpoints. Real mathematics (a later plan) adds new engines and the values `combined` / `methodA` of `source`, takes calibration as an
optional fourth parameter of `Run` (default `null`, so three-argument calls keep working) and fills `z`, `breakdown` and `calibration`.
It replaces: the Jaccard over distinct tokens (by weighted TF-IDF), the weights `max(1 − d, minWeight)` (by kernels), the weighted quantiles
(by a model with a calibrated interval), the thresholds of confidence (by credibility). The primitive engine stays as a fallback and a baseline.
