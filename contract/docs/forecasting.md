# Forecasting (plan 14: clusters of similar tasks)

How a forecast for a new issue is made, what is stored, and what makes it reproducible. The decision and the alternatives are in
[ADR 0015](adr/0015-cluster-forecast-engine.md) (it replaces [ADR 0008](adr/0008-simple-forecast-engine.md)), the tables in
[DATABASE.md](DATABASE.md) (4.3.1, 4.7, 4.11, 4.12), the error codes in [error-codes.md](error-codes.md), what leaves the system in
[privacy.md](privacy.md).

The reference of the method is `tests/fixtures/cluster/cluster_ref.py`, an independent Python implementation (same method, same random
generator, no shared code) that writes the 25 scenarios of `cluster_cases.json`; the C# engine reproduces every one (integers exactly,
`double` within `1e-9`: `ClusterEngineGoldenTests`). If this text and the reference ever disagree, that is a defect of one of them: it is
settled with the author, never fixed silently on one side. The formulas of chapter 6 of the thesis, (6.1) to (6.25), are collected
[below](#the-formulas-of-chapter-6).

## The formulas of chapter 6

The 25 numbered formulas of the thesis, (6.1) to (6.25), with the notation of this document and the names of the thesis. They are written from the
code: (6.1)–(6.13) are the forecast, (6.14)–(6.17) the quality measures ([quality.md](quality.md); only the tests compute (6.15)–(6.17)),
(6.18)–(6.21) the analytics ([analytics.md](analytics.md)) and (6.22)–(6.25) the sum of a sprint. The rules around them (refusals, confidence,
rounding, seeds) are in the sections below and have no number of their own.

| Letters | Meaning |
|---|---|
| `i`, `j` | issues; in (6.22)–(6.25) `j` is a task of a plan; `0` is the new issue |
| `y_i` | the target time of an issue, minutes |
| `τ_i`, `e_i` | the actual (logged) time of an issue; an estimate of a person |
| `t0`, `t_i` | the moment of the forecast; the moment of completion |
| `θ`, `N`, `N_θ` | a type; the issues of the history; those of the type with a non-zero vector |
| `x_i`, `v_i` | a block of the vector of an issue (text, labels, area); the composed vector |
| `α_b` | the weight of block `b` (`alphaText`, `alphaLabels`, `alphaArea`) |
| `C_k`, `μ_k`, `K` | a cluster, its centre, the number of clusters |
| `A0` | the analogs the clustering gives, before the user's actions |
| `X`, `H` | the issues the user excluded; those the user added by hand |
| `A`, `n` | the final set of analogs of the new issue and its size |
| `l_i`, `u_i` | the ends of the range of issue `i`, `P15` and `P85` |
| `u`, `R_u` | a user (or a group of the analytics) and their issues with a ratio |
| `C`, `γ`, `T`, `m`, `B`, `b` | capacity and wanted confidence of a sprint; its tasks that take part; a prefix; iterations and one of them |

`[·]` is 1 when the condition holds and 0 otherwise; `#` counts.

### (6.1) Target time `y_i` and its source

Seconds of the tracker become minutes, rounded half away from zero. The source is kept with the time (`targetSource`).

```
y_i = logged time of the issue (source: worklog)     if it is > 0
    = original estimate        (source: estimate)    else, if it is > 0
    = undefined                                      else
the issue is usable only if y_i >= minTargetMinutes (10)
```

### (6.2) The history `D(t0)`

```
D(t0) = { i : issue i is usable, not deleted in the tracker, its resolution is not excluded, and t_i < t0 }
N = |D(t0)|
```

The forecast uses only the issues of `D(t0)` of the type of the new one.

### (6.3) TF-IDF weight and its normalization

`f` is the frequency of a word in the issue, `df` the number of issues of `D(t0)` (all types) with it; a word the model has not seen is dropped.

```
w     = (1 + ln f) * (ln((N + 1) / (df + 1)) + 1)
x_text = w / ||w||                                   (the zero vector when no word is left)
```

### (6.4) Cosine of sets (labels, area)

The blocks of labels and of area prefixes are binary vectors of unit length. For two sets `Z`, `Z'` (items the model has not seen are dropped
first):

```
cos(Z, Z') = |Z ∩ Z'| / sqrt(|Z| * |Z'|)             (0 when either set is empty)
```

### (6.5) The composed vector `v_i`

```
v_i = (sqrt(α_text) x_text, sqrt(α_labels) x_labels, sqrt(α_area) x_area) / ||...||
```

### (6.6) Similarity `s_ij`

`cos_b` is the cosine of block `b` (0 when it is empty on either side), `W_i` the sum of the weights of the blocks of issue `i` that are not empty:

```
s_ij = v_i · v_j = Σ_b α_b cos_b(i, j) / sqrt(W_i * W_j)
     = α_text cos_text + α_labels cos_labels + α_area cos_area     when every block is present on both sides (weights add up to 1)
```

### (6.7) The objective of k-means `J` and the update of the centres

For the issues of one type, `k(i)` the cluster of issue `i`:

```
J   = Σ_i (1 − v_i · μ_k(i))
k(i) = argmax_k v_i · μ_k                            (ties: the smaller k)
μ_k = Σ_{i in C_k} v_i / ||Σ_{i in C_k} v_i||
```

### (6.8) Silhouette

On the distance `d_ij = 1 − s_ij`, over the `M` issues of the sample: `a_i` is the mean distance to the others of the own cluster, `b_i` the
smallest mean distance to another cluster.

```
σ_i  = (b_i − a_i) / max(a_i, b_i)                   (0 for an issue alone in its cluster, or when a_i = b_i = 0)
σ(K) = (1/M) Σ_i σ_i
```

### (6.9) The choice of `K*` and `K_max`

```
K_max = floor(sqrt(N_θ / 2))
K*    = argmax σ(K),   2 <= K <= K_max               (ties: the smaller K)
one cluster (no choice) when N_θ < nCl or K_max < 2
```

### (6.10) The nearest cluster `k1`, `s1`, `s2`

```
k1 = argmax_k v_0 · μ_k                              (ties: the smaller k)
s1 = v_0 · μ_k1
s2 = the second largest v_0 · μ_k                    (of the cluster k2; only when there are two or more clusters)
refusal noSimilar when s1 < sMin
```

### (6.11) The set of analogs `A0`

`A0` is the set of analogs of the cluster, **before the user's actions**:

```
A0 = C_k1               if s1 − s2 >= epsBorder, or there is one cluster
   = C_k1 ∪ C_k2        if s1 − s2 <  epsBorder       (merged)
```

The final set `A` takes the user's actions: `X` the excluded issues, `H` those added by hand (of the same type, in `D(t0)`). **Exclusion wins over
addition**: an issue that is both excluded and added is not in `A`.

```
A = (A0 \ X) ∪ (H \ X),     n = |A|
refusal tooFewIssues when n < nMin
```

### (6.12) Percentiles `P_q` (Hyndman and Fan, type 7)

`y_(1) <= ... <= y_(n)` are the times of `A`; `q` = 0.15, 0.50, 0.85:

```
h   = (n − 1) q + 1
P_q = y_(floor h) + (h − floor h) * (y_(floor h + 1) − y_(floor h))
```

### (6.13) Risk of exceeding the estimate `ρ_e`

```
ρ_e = #{ i in A : y_i > e } / n                      (strictly greater: a tie is not an overrun)
```

### (6.14) Coverage `Cov`

Over the `n_f` forecasts that have a range and an actual time (nominal 0.70; on the trust page the actual time is the logged one, `τ_i`):

```
Cov = #{ i : l_i <= y_i <= u_i } / n_f
```

### (6.15) MALE

The mean absolute log error of the median:

```
MALE = (1/n_f) Σ_i | ln max(P50_i, 1) − ln y_i |
```

### (6.16) Pinball loss

Of the forecast `P_q` of the quantile `q`:

```
L_q(y, P_q) = q (y − P_q)              if y >= P_q
            = (1 − q) (P_q − y)        else
```

### (6.17) Interval score

Of the range `[l, u]`, `α = 0.30`:

```
IS = (u − l) + (2/α)(l − y)[y < l] + (2/α)(y − u)[y > u]
```

### (6.18) The ratio `r_i`

Only for issues with a logged time and an original estimate above zero:

```
r_i = τ_i / e_i
```

### (6.19) The median `f_u` and the share of underestimates `π_u`

```
f_u = median { r_i : i in R_u }                      (of an even number: the mean of the two middle values)
π_u = #{ i in R_u : r_i > 1 } / |R_u|                (a tie is not an underestimate)
```

### (6.20) The share within a factor of 1.5, `ψ_u`

```
ψ_u = #{ i in R_u : 1/1.5 <= r_i <= 1.5 } / |R_u|    (both ends inside)
```

### (6.21) k-anonymity

The numbers of a group are given only when enough different people stand behind it (authors of forecasts or primary persons of issues, as the
page says); `kMin` is the parameter `kMinGroup` of the project:

```
shown  <=>  #(different people of the group) >= max(3, kMin)
```

### (6.22) The sum of a sprint `S`

`y_jb` is drawn in iteration `b` from the sample `Y_j` of task `j` (the times of the set `A` of its forecast), every element with the chance
`1/n_j`, `n_j = |Y_j|`; the percentiles of `S_1 ... S_B` follow (6.12):

```
S_b(m) = y_1b + ... + y_mb                           (the first m tasks in the order of priority)
S_b    = S_b(T)
```

### (6.23) The chance to fit `pFit(m)`

```
pFit(m) = #{ b : S_b(m) <= C } / B;                  pFit = pFit(T)
```

### (6.24) The recommended number of tasks `m*`

```
m* = max { m : pFit(m) >= γ },      0 when no m satisfies it
```

### (6.25) The contribution `c_j` of a task

Its share of the variance of the sum (independent tasks):

```
Var_j = (1/n_j) Σ_{y in Y_j} (y − mean_j)^2
c_j   = Var_j / (Var_1 + ... + Var_T)                (every c_j is 0 when no sample varies)
```

## What a forecast is

The user describes a **new** issue: title, optional description, **type (required)**, components, labels, own estimate, and says whether they are
**confident in the task** (`confidentInTask`, plan 20; `false` by default), which chooses the features of the history it is compared with
([below](#the-data), [ADR 0017](adr/0017-feature-variants.md)). The system finds the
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
a fixed order first: by key). The keys are therefore part of the input: the same issues under other keys can give other clusters and another
range (seen on 120 issues, plan 22; [open-questions.md](open-questions.md), row 73).

## The data

An issue takes part when it is usable (`is_eligible`, not deleted in the tracker, target time at least `minTargetMinutes`, a resolution that
is not excluded) and was completed **strictly before `as_of`** (rule 9). The excluded resolutions of a new project are `Won't Fix`, `Duplicate`,
`Cannot Reproduce` and `Won't Do` (the name Jira Cloud gives the first one); a resolution is compared without regard to case, surrounding blanks
and the kind of apostrophe (`'` or `’`). The list is stored with the project when it is created, so a project made before `Won't Do` was added
still has three ([open-questions.md](open-questions.md), row 69). Which issues take part and their times do not depend on anything below; only **their features** do. A feature set
is: type, labels, **area** (the components; for Azure DevOps later, the Area Path in the same field), the words of the summary and the description
(`Tokenizer`, repeats kept) and, in the mode `claude`, its concepts. There are two variants (plan 20), and the forecast uses exactly one:

| Variant | Chosen by | Features come from | The comparison is |
|---|---|---|---|
| `creation` | `confidentInTask: false` (default) | the snapshot `issue_features`, the issue as it was **at creation**, never its current fields | a new, still raw description against descriptions as raw as it is: nothing learned during the work takes part |
| `final` | `confidentInTask: true` | `issue_features_final`, the issue **as it is now** in the tracker (the current type, components, labels, summary and description) | a complete description, by someone who understands the task, against descriptions as complete as it is |

Both keep to **like with like**: the new text is compared with texts of the same maturity. The switch is about the forecast as a whole, not about the
description field, and no length of text is required: the choice is the user's.

- The final features are rebuilt from the stored fields of the issue at every import that creates or updates it; the features at creation are not
  changed by that ([sync.md](sync.md)). Both are built by the same tokenizer and carry the same `feature_version`.
- **The final history is never partial.** Before it is read, every usable issue without final features of the current version gets them from its stored
  fields (`FinalFeaturesBackfill`, no tracker): this is what happens after the upgrade, to a database written before plan 20.
- The type is the type of the variant: an issue whose type was changed counts under its old type in `creation` and under its new one in `final`.
- The **names** of the analogs shown are those of the issue now, in both variants (as before).
- **Limit of `final`.** The final text of a completed issue holds knowledge obtained only by doing the work. That is accepted for a forecast of a text
  that is itself final; a **backtest** in that variant is **optimistic**, because the target is given the text it got after the work.

## The vector of an issue (formulas 6.3–6.6)

Three blocks, each of unit length (an empty block is the zero vector):

1. **Text.** For the mode `words`, the weight of a word is `(1 + ln f) · (ln((N + 1) / (df + 1)) + 1)`, `f` the frequency in the issue, `N` the
   number of usable issues of the model (all types), `df` the number of them with the word; words the model has not seen are dropped.
2. **Labels:** binary presence.
3. **Area:** binary presence of the **path prefixes**: `A\B\C` gives {`A`, `A\B`, `A\B\C`}; a flat Jira component has one prefix. So the cosine of
   `Planner\Backend\API` and `Planner\Backend\БД` is 2/3 and that of `Planner\Frontend\Звіти` and the first is 1/3.

`v = (√αT·x₁, √αL·x₂, √αA·x₃) / ‖…‖` (6.5). With three blocks present on both sides and weights that add up to 1 the dot product of two such vectors is
`αT·cos₁ + αL·cos₂ + αA·cos₃` (6.6); an empty block takes no part and the others are rescaled. Vocabularies are sorted (ordinal), vectors sparse.

## Clusters (formulas 6.7–6.9), for every type separately

Let `N_θ` be the number of issues of the type with a non-zero vector (issues with a zero vector are in the model but in no cluster).

- `N_θ < nCl`, or `⌊√(N_θ/2)⌋ < 2`: one cluster.
- Otherwise **spherical k-means** (the centre is the normalized sum of the cluster, an issue goes to the centre with the largest `v·μ`, ties to the
  smaller index, `J = Σ(1 − v·μ)`, formula 6.7), seeded by **k-means++ in its cosine form**; an empty cluster takes the issue farthest from its own centre;
  at most 50 iterations, stop when the partition does not change. `J` never grows between iterations (a test hook: `ObjectiveTrace`).
- The number of clusters is `K* = argmax` of the **mean silhouette** (distance `1 − s`, formula 6.8) over `2 ≤ K ≤ ⌊√(N_θ/2)⌋` (6.9), chosen on a deterministic sample of
  at most 1 000 issues of the type (ties to the smaller K); the final clustering with `K*` runs on all the issues of the type.

Every use of randomness has its own seed derived from the project's `seed`, the type and the purpose, so that the model of one type does not
depend on the others.

## The forecast (formulas 6.10–6.13)

1. **The type is a hard filter.** No usable completed issue of the type → refusal `noHistory`.
2. The vector `v₀` of the new issue (the idf comes from the model). Zero vector, or no cluster → `noSimilar`.
3. The nearest cluster, `s₁ = max v₀·μ`, the second value `s₂` (6.10). `s₁ < sMin` → `noSimilar`. `s₁ − s₂ < epsBorder` → the analogs come from the union of
   the two clusters (`merged`).
4. `A0` = that cluster (or the two). The final set `A` = `A0` **minus the excluded, plus the added by hand** (6.11; an added issue must be of the same
   type and completed before `as_of`; **exclusion wins**: an issue both added and excluded is left out). `n = |A|`; `n < nMin` → `tooFewIssues`, with
   the five nearest issues of the type.
5. Percentiles of the sorted times by linear interpolation (`h = (n − 1)·q + 1`, formula 6.12), `q ∈ {0.15, 0.5, 0.85}`; rounded half away from zero, at
   least 1 minute, `P15 ≤ P50 ≤ P85`.
6. `P85 / P15 > wMax` → `spreadTooLarge`.
7. **Confidence:** `High` for `n ≥ trustHighN` and `P85/P15 ≤ trustHighRatio`; `Medium` for `n ≥ trustMediumN` and `P85/P15 ≤ trustMediumRatio`; else `Low`.
8. **Risk** of exceeding the user's estimate `e`: `ρ_e = |{y > e}| / n` (6.13; strictly greater, a tie is not an overrun), `Low` below `riskMediumFrom`,
   `Medium` below `riskHighFrom`, else `High`.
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
  `issue_features.concepts` and, as a set of its own, in `issue_features_final.concepts`. A final text equal to the text at creation (summary and
  description) gets a **copy** of its concepts with no request; only changed texts are sent. The model is built from concepts only when **at least 95 %** of
  the usable issues have them **in the variant of the forecast**; otherwise the whole forecast falls back to words (`textMode.fallbackReason: indexIncomplete`).
  The `textIndex` of `GET forecast-parameters` counts the variant `creation`.
- A new issue gets its concepts from one synchronous request; they are stored with the forecast (`prediction.concepts`) and a recalculation uses them
  without asking again. When the request fails the forecast is made by words with the reason (`noKey`, `apiUnavailable`, `invalidResponse`).
- **The spaces are never mixed**: the vector of the new issue and the model are in the same one, and the engine refuses a request that is not.

## The model is cached

The model is built **in the background** (see below) or, when the job has not got there first, **lazily** by the first forecast after a change of `project.index_version`, and kept (`CachedForecastModelProvider`), keyed by
`(project, index version, variant of the features, the parameters the model depends on, text mode)`; concurrent forecasts wait for one build; a newer version evicts the
older models of its project. **Each variant has a model of its own** (its vocabulary, idf and clusters, for every type), built from a history of its own
(`CachedHistoryProvider`, keyed by `(project, index version, variant)`). There is one `index_version` for both: an import and a write of concepts change both. A cached model holds the whole history, so it serves only moments **after** the newest completed issue; a
recalculation of an old forecast builds a model of its own (that is how it keeps its moment). The log has the time of a build, the number of issues
and the number of clusters per type (never the content of an issue).

### The background build

`BuildForecastModelJob` (Hangfire, no retries) builds the models of **both variants** for the project's **current** parameters and leaves them in the cache, so that the first forecast after a change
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

## What the user did: state of the forecast (plan 17a)

A user has three actions on a forecast: **exclude** an analog (with a reason and a note), **add** an issue of their own (`forced`) and give **"my
estimate"**. They belong to the **forecast**, not to a request ([ADR 0019](adr/0019-user-actions-are-forecast-state.md)): they are stored with it
(`prediction.user_actions`, the estimate in `user_estimate_minutes`), written with every revision **whatever its result** (a refusal keeps them), and
every answer gives them in full (`userActions`, `input.userEstimateMinutes`). A new forecast has no actions.

`recalculate` changes the state, member by member of its body:

| Sent | Effect |
|---|---|
| member left out | the stored value stays |
| a list | replaces the stored list as a whole |
| `[]` or `null` for a list | clears it |
| `userEstimateMinutes`: a number / `null` | replaces / removes the estimate |
| `{}` | recalculate with the stored state |

- **Note of an exclusion** that is stored already: left out or `null` keeps it, a text replaces it, `""` removes it. The `reason` is taken as sent.
- **Ids in `excluded`** that are not in the pool (not in the usable history, or completed at or after `asOf`) are ignored, unless they are excluded
  already: a stored exclusion is not lost when its issue leaves the history (it just has nothing to exclude).
- **`forced` that is sent** must be in the usable history (`not_found`) and completed before `asOf` (`completed_after_as_of`). **A stored `forced`** that
  no longer is, in a request without `forced`, is dropped without an error and listed in the audit record (`skippedForcedIssueIds`).
- An added issue of **another type** is accepted and kept in the state, and the engine does not count it (the type is a hard filter).
- The flags of the stored analogs (`excluded`, `exclusionReason`, `exclusionNote`, `addedManually`) are **derived** from the state and the result for
  showing. They cover the shown analogs only: an excluded analog below the shown cut has no row (step 9 of [the forecast](#the-forecast-formulas-610613)),
  and a refusal has none at all. The state is read from `userActions`.
- Two recalculations of one forecast at once: the second loses (`forecast.concurrent_update`), its actions are not stored.

## What is stored

The forecast stores its input, its result, the **state of the user's actions** (above), the **parameter snapshot with its hash**, the **variant of the features** (`prediction.feature_variant`;
it is part of `params_hash`: for `final` the canonical JSON ends with `"featureVariant":"final"`, for `creation` it is as it was before plan 20), the model
version, the index version, the text mode used (and why not the requested one), the concepts of the new issue, the cluster (`size`, `similarity`, `merged`) and the analogs with their times, sources and
cosines (the **shown** ones: the `analogsShown` closest active, the closest with the excluded ones and the added ones). Since plan 16 it also stores the
**sample** (`sample_minutes`): the times of **all** analogs the percentiles were made of, which is what a [sprint plan](#sum-of-several-forecasts-plan-16)
draws from. A recalculation uses the stored variant, as it uses the stored moment and parameters; its body has no such field. The cluster model itself is **not**
stored: it is a deterministic function of what is stored, so it can be rebuilt. Forecasts of the earlier
engine (`engine = simple`) stay readable, with the new fields empty.

## Sum of several forecasts (plan 16)

A **sprint plan** is a list of the user's own forecasts in the order of priority, a capacity `C` and a confidence `γ`. Its answer is about the **sum**
of the times of the tasks. Percentiles are never added (the percentile of a sum is not the sum of percentiles); the sum is simulated
(`SprintSumSimulator`, [ADR 0018](adr/0018-sprint-sum-bootstrap.md)).

**The input of a task** is the sample `Y_j` its forecast kept (`prediction.sample_minutes`): the `n_j` times of the set `A` the percentiles were made
of (the whole of it, not only the shown analogs). A task that is a refusal (`refused`) or was saved without a sample (`sampleUnavailable`, a forecast
from before plan 16: calculate it again) is listed in `excluded` and takes no part; if no task is left the request is refused
(`sprint_plan.no_forecastable_items`).

**The simulation** (formula 6.22). With `B` iterations (10 000 by default, 2 000 to 50 000), `j` the number of the task among the `T` that take part:

1. For every task a generator of its own is seeded from `(seed, forecast id, SHA-256 of Y_j, B)` (`DeterministicRandom`, SplitMix64).
2. In iteration `b` one value `y_jb` is drawn from `Y_j`, every element with the chance `1/n_j` (a bootstrap).
3. The running sum after `m` tasks is `S_b(m) = y_1b + … + y_mb`; the sum of the plan is `S_b = S_b(T)`.

**The answer.**

- **P15, P50, P85** of the sums `S_1 … S_B` by **the same rule as a forecast** (`SamplePercentiles`: `h = (B − 1)·q + 1`, rounded half away from zero, at
  least 1 minute, `P15 ≤ P50 ≤ P85`), the **mean** of the sums, `pFit = |{b : S_b ≤ C}| / B` (formula 6.23).
- **The curve of prefixes** `pFitPrefix[m] = |{b : S_b(m) ≤ C}| / B` for `m = 1 … T`, on the same iterations; it never rises. **`recommendedCount`** (`m*`,
  formula 6.24) is the largest `m` with `pFitPrefix[m] ≥ γ`, 0 when even the first task does not reach it.
- **Each task on its own**, computed from its sample, not simulated: P15/P50/P85, the mean, its **share of the variance** `Var_j / Σ Var` with
  `Var_j = (1/n_j)·Σ(y − mean_j)²` (the contribution `c_j`, formula 6.25; all shares 0 when no sample varies), the size of the sample and the confidence of the forecast. For independent tasks
  the variance of the sum is the sum of the variances, so a share says how much of the uncertainty a task brings.
- **My estimates:** their sum over the tasks of the sum that have one (`null` when none has) and how many have.
- **The distribution:** up to 100 points `(x, share of sums ≤ x)`, evenly spaced from the smallest to the largest sum (every whole minute when there are
  fewer).

**One task.** When only one task takes part nothing is simulated: the percentiles, the mean, `pFit` (the share of the sample within `C`) and the
distribution come from the sample itself, so **its range is exactly the range of its forecast**.

**Determinism.** The same forecasts, samples and `B` give the same numbers. The draws of a task do not depend on the other tasks, on their order or
on the capacity: adding or removing a task leaves the draws of the rest, so a prefix of a longer plan is, outcome by outcome, the plan of those tasks —
**except a prefix of one task**: a plan of one task is not simulated (its numbers are exact, from the sample), while the first prefix of a longer plan is a
share of iterations, so the two may differ by the noise of the simulation ([ADR 0018](adr/0018-sprint-sum-bootstrap.md)).
The seed is a constant (42) kept with the plan. Two forecasts with equal samples (two tasks of one cluster) still draw independently, because the forecast
id is part of the seed of a stream.

**A saved plan** keeps its result and a hash of what it came from: for every task the hash of its sample (or why it has none) and "my estimate". When
the forecasts give another hash (an analog was excluded or added, the estimate changed, a task got a sample or became a refusal) the plan is **stale**
(`isStale`) until it is calculated again.

**Assumptions and limits.**

- **The tasks are independent.** Tasks of one sprint usually are not (the same people, the same unknowns): the range of the sum is then **too narrow**
  and `pFit` too sure.
- A bootstrap cannot exceed what was seen: the sum is never above the sum of the maxima of the samples; small samples give a coarse distribution.
- The reliability of the sum is measured on the synthetic history only, where the noise of the tasks is independent by construction
  ([quality.md](quality.md), plan 19); on real work it is not measured.
- The history behind each forecast is that of its moment; a plan does not recalculate forecasts.

## Known limits

- The models of both variants are rebuilt for the whole history after every import (a few seconds at most for ten thousand issues, [perf.md](perf.md)).
- A backtest of the variant `final` is optimistic (see [the data](#the-data)); the figures of [quality.md](quality.md) are of `creation` (on the demo data the two
  variants do not differ, so it cannot compare them).
- Clusters are hard: an issue on the border is handled by the merge rule, not by soft membership.
- An issue of a type with fewer than `nMin` usable issues never gets a forecast; types are never merged.
- The seed makes a model reproducible; a different seed may cluster a type differently when its groups are not well separated.
