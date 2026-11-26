# Forecasting (plan 14: clusters of similar tasks)

How a forecast for a new issue is made, what is stored, and what makes it reproducible. The decision and the alternatives are in
[ADR 0015](adr/0015-cluster-forecast-engine.md) (it replaces [ADR 0008](adr/0008-simple-forecast-engine.md)), the tables in
[DATABASE.md](DATABASE.md) (4.3.1, 4.7, 4.11, 4.12), the error codes in [error-codes.md](error-codes.md), what leaves the system in
[privacy.md](privacy.md).

The reference of the method is `tests/fixtures/cluster/cluster_ref.py`, an independent Python implementation (same method, same random
generator, no shared code) that writes the 25 scenarios of `cluster_cases.json`; the C# engine reproduces every one (integers exactly,
`double` within `1e-9`: `ClusterEngineGoldenTests`). If this text and the reference ever disagree, that is a defect of one of them: it is
settled with the author, never fixed silently on one side. The formulas are numbered as in chapter 6 of the thesis.

## What a forecast is

The user describes a **new** issue: title, optional description, **type (required)**, components, labels, own estimate. The system finds the
**completed issues of the same type**, groups them into **clusters of similar tasks**, places the new issue in the nearest cluster and answers
with the **percentiles P15 – P50 – P85 of the target times of that cluster**, a **confidence** level, the **risk** of exceeding the user's
estimate and the **analogs** with the cosines that make them similar. The user may exclude an analog or add an issue of their own; the forecast
is recalculated and shows *was → now*. When the history is too thin, too far or too scattered, the answer is a **refusal**
(`status: "abstained"` with a reason): a normal answer, not an error (HTTP `200`/`201`).

The **target time** of an issue is its logged time, else its original estimate ([ADR 0014](adr/0014-target-time-from-worklog.md),
[sync.md](sync.md)); the method does not know where a number comes from and **does not weight by source**: every analog carries
`targetSource`, and the answer says how many of its analogs rest on a logged time and how many on an estimate. Story points and the complexity
mapping are **not used** by the forecast.

## Pure function

```
ClusterModelBuilder.Build(HistorySnapshot, ForecastParameters, asOf, requestedTextMode) → ClusterModel
IForecastEngine.Run(ForecastRequest, ClusterModel, ForecastParameters)                  → ForecastResult
```

Both are pure and deterministic: no database, no clock, no `System.Random`, no state, no packages (the architecture tests check it). The only
randomness is `DeterministicRandom` (SplitMix64), which takes its seed as a constructor argument. The result is a function of the history
**as of the moment of the forecast**, the parameters and the seed; the order of the issues in the snapshot does not matter (they are put in
a fixed order first).

## The data

An issue takes part when it is usable (`is_eligible`, not deleted in the tracker, target time at least `minTargetMinutes`) and was completed
**strictly before `as_of`** (rule 9). Its features come from the snapshot `issue_features` (as it was at creation), never from the current
fields: type, labels, **area** (the components; for Azure DevOps later, the Area Path in the same field), the words of the summary and the
description (`Tokenizer`, repeats kept) and, in the mode `claude`, its concepts.

## The vector of an issue (formulas 6.1–6.4)

Three blocks, each of unit length (an empty block is the zero vector):

1. **Text.** For the mode `words`, the weight of a word is `(1 + ln f) · (ln((N + 1) / (df + 1)) + 1)`, `f` the frequency in the issue, `N` the
   number of usable issues of the model (all types), `df` the number of them with the word; words the model has not seen are dropped.
2. **Labels:** binary presence.
3. **Area:** binary presence of the **path prefixes**: `A\B\C` gives {`A`, `A\B`, `A\B\C`}; a flat Jira component has one prefix. So the cosine of
   `Planner\Backend\API` and `Planner\Backend\БД` is 2/3 and that of `Planner\Frontend\Звіти` and the first is 1/3.

`z = (√αT·x₁, √αL·x₂, √αA·x₃) / ‖…‖`. With three blocks present on both sides and weights that add up to 1 the dot product of two such vectors is
`αT·cos₁ + αL·cos₂ + αA·cos₃`; an empty block takes no part and the others are rescaled. Vocabularies are sorted (ordinal), vectors sparse.

## Clusters (formulas 6.5–6.8), for every type separately

Let `Nθ` be the number of issues of the type with a non-zero vector (issues with a zero vector are in the model but in no cluster).

- `Nθ < nCl`: one cluster.
- Otherwise **spherical k-means** (the centre is the normalized sum of the cluster, an issue goes to the centre with the largest `z·μ`, ties to the
  smaller index, `J = Σ(1 − z·μ)`), seeded by **k-means++ in its cosine form**; an empty cluster takes the issue farthest from its own centre;
  at most 50 iterations, stop when the partition does not change. `J` never grows between iterations (a test hook: `ObjectiveTrace`).
- The number of clusters is `K* = argmax` of the **mean silhouette** (distance `1 − s`) over `2 ≤ K ≤ ⌊√(Nθ/2)⌋`, chosen on a deterministic sample of
  at most 1 000 issues of the type (ties to the smaller K); the final clustering with `K*` runs on all the issues of the type.

Every use of randomness has its own seed derived from the project's `seed`, the type and the purpose, so that the model of one type does not
depend on the others.

## The forecast (formulas 6.9–6.14)

1. **The type is a hard filter.** No usable completed issue of the type → refusal `noHistory`.
2. The vector `z₀` of the new issue (the idf comes from the model). Zero vector, or no cluster → `noSimilar`.
3. The nearest cluster, `s₁ = max z₀·μ`, the second value `s₂`. `s₁ < sMin` → `noSimilar`. `s₁ − s₂ < epsBorder` → the analogs are the union of the two
   clusters (`merged`).
4. `A` = the cluster **minus the excluded plus the added by hand** (an added issue must be of the same type and completed before `as_of`). `n = |A|`;
   `n < nMin` → `tooFewIssues`, with the five nearest issues of the type.
5. Percentiles of the sorted times by linear interpolation (`h = (n − 1)·q + 1`), `q ∈ {0.15, 0.5, 0.85}`; rounded half away from zero, at least
   1 minute, `P15 ≤ P50 ≤ P85`.
6. `P85 / P15 > wMax` → `spreadTooLarge`.
7. **Confidence:** `High` for `n ≥ trustHighN` and `P85/P15 ≤ trustHighRatio`; `Medium` for `n ≥ trustMediumN` and `P85/P15 ≤ trustMediumRatio`; else `Low`.
8. **Risk** of exceeding the user's estimate `e`: `ρ = |{y > e}| / n` (strictly greater; a tie is not an overrun), `Low` below `riskMediumFrom`, `Medium` below
   `riskHighFrom`, else `High`.
9. **What is shown:** up to `analogsShown` issues of `A` by cosine (ties: newer, then key, then id); the excluded ones that would have been among them
   are shown with a flag; the added ones are always shown. Each has `similarity` (the cosine) and `whySimilar {text, labels, area}`.

`nominalCoverage` of the range is 0.70 (a property of the method, not a parameter). Engine `cluster`, version `cluster-1.0`.

## Parameters (docs/DATABASE.md 4.3.1)

| Key | Default | Bounds |
|---|---|---|
| `alphaText`, `alphaLabels`, `alphaArea` | 0.6; 0.2; 0.2 | [0, 1], sum 1 (±1e-6) |
| `nMin` | 5 | 3..500 |
| `sMin` | 0.2 | 0..1 |
| `wMax` | 10 | 2..1000 |
| `epsBorder` | 0.05 | 0..0.5 |
| `nCl` | 10 | 4..1000 |
| `analogsShown` | 10 | 1..50 |
| `riskMediumFrom`, `riskHighFrom` | 0.3; 0.6 | (0, 1), medium below high |
| `trustHighN`, `trustHighRatio` | 15; 3 | 1..1000; 1..100 |
| `trustMediumN`, `trustMediumRatio` | 8; 5 | the same |
| `textMode` | `words` | `words`, `claude` |
| `seed` | 42 | integer, `\|seed\| ≤ 2⁵³ − 1` |
| `kMinGroup` | 5 | 3..20 (the privacy threshold of the analytics, not a parameter of the method) |

## Two ways to compare text

`words` (the default) uses the words of the issue. `claude` asks a language model for up to eight normalized concepts per issue
(`authentication`, `payment`, `excel export`) and runs the same TF-IDF, cosine and clustering over the concepts. Claude has no embeddings API, so
the concepts are what it gives; the choice is made per project (`PATCH forecast-parameters`, `textMode`), is available only when the server has a
key, and sends the title and the description of the issues to a third party: [privacy.md](privacy.md).

- The concepts of the history are extracted in the background (`ExtractConceptsJob`, after a successful sync and when the mode is switched on) and kept in
  `issue_features.concepts`. The model is built from concepts only when **at least 95 %** of the usable issues have them; otherwise the whole forecast
  falls back to words (`textMode.fallbackReason: indexIncomplete`).
- A new issue gets its concepts from one synchronous request; they are stored with the forecast (`prediction.concepts`) and a recalculation uses them
  without asking again. When the request fails the forecast is made by words with the reason (`noKey`, `apiUnavailable`, `invalidResponse`).
- **The spaces are never mixed**: the vector of the new issue and the model are in the same one, and the engine refuses a request that is not.

## The model is cached

The model is built **in the background** (see below) or, when the job has not got there first, **lazily** by the first forecast after a change of `project.index_version`, and kept (`CachedForecastModelProvider`), keyed by
`(project, index version, the parameters the model depends on, text mode)`; concurrent forecasts wait for one build; a newer version evicts the
older models of its project. A cached model holds the whole history, so it serves only moments **after** the newest completed issue; a
recalculation of an old forecast builds a model of its own (that is how it keeps its moment). The log has the time of a build, the number of issues
and the number of clusters per type (never the content of an issue).

### The background build

`BuildForecastModelJob` (Hangfire, no retries) builds the model for the project's **current** parameters and leaves it in the cache, so that the first forecast after a change
does not wait for the build. It is queued (`IForecastModelWarmer`, after the commit) when a **sync run succeeds**, after the **extraction of concepts** has raised the index version,
and after **any change of the parameters** (every change raises the index version, so the cached model is no longer the one a forecast needs; a change of a parameter the model does
not read, such as `epsBorder`, still costs a build, because the key holds the version). It is idempotent (a model that is cached is a hit), it never blocks a sync (it is queued after
the run is committed and a failure to queue is only logged), and a failure is logged with the type of the exception, never with the content of an issue. In the mode `claude` it also
builds the model of words, which a forecast falls back to. **Single flight:** a forecast and the job that ask for the same model share one build (the provider keeps one task per key).
**The lazy build stays as the fallback:** a forecast that comes before the job is done, or after the job failed, builds the model itself, as it always could.

### What the build costs, and what was done about it

Measured by phases on synthetic histories ([perf.md](perf.md)): the vocabulary and idf, the vectors of every issue, the choice of K (k-means and a silhouette for every K on a sample of at
most 1000 issues of the type, up to `√(n/2)` values of K) and the final clustering of the whole type. The choice of K was the largest part. Optimisations that **change no number**
(the checksum of every cluster, centre and silhouette is the same bit by bit, and the golden scenarios of the Python reference pass): the runs for the different K are made in parallel (every K
has its own generator derived from the seed, the type and K, and the choice goes through the scores in the order of K); the vectors are made in parallel; the similarity matrix of the sample and
the k-means++ seeding lay the seed out densely once; the assignment step is split between threads for long lists and takes the centres one after the other over a block of points; the hot loops are
compiled optimized at once (`AggressiveOptimization`), which matters for a build that runs once in a fresh process. Parallelism uses the thread pool, so a build takes the cores of the machine for its
duration.

## What is stored

The forecast stores its input, its result, the **parameter snapshot with its hash**, the model version, the index version, the text mode used (and why
not the requested one), the concepts of the new issue, the cluster (`size`, `similarity`, `merged`) and the analogs with their times, sources and
cosines. The cluster model itself is **not** stored: it is a deterministic function of what is stored, so it can be rebuilt. Forecasts of the earlier
engine (`engine = simple`) stay readable, with the new fields empty.

## Known limits

- The model of the type is rebuilt for the whole history after every import (a few seconds at most for ten thousand issues, [perf.md](perf.md)).
- Clusters are hard: an issue on the border is handled by the merge rule, not by soft membership.
- An issue of a type with fewer than `nMin` usable issues never gets a forecast; types are never merged.
- The seed makes a model reproducible; a different seed may cluster a type differently when its groups are not well separated.
