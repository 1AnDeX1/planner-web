# Feedback and analytics (plan 10)

The loop "forecast → reality" and the three views built from it. The privacy rules are in [privacy.md](privacy.md), the reasons in
[ADR 0011](adr/0011-analytics-privacy.md).

## Constants

| Name | Value | Meaning |
|---|---|---|
| `minSamples` | 5 | fewer samples than this and a personal or a per-group number is not shown (`insufficientData`, `lowData`) |
| `factor` | 1.5 | an actual time is "close" to an estimate when `estimate / 1.5 ≤ actual ≤ estimate × 1.5` |
| group size | `max(3, kMinGroup)` | the fewest different authors or people behind a shown group; `kMinGroup` is 5 by default (plan 14), the floor 3 never goes away |
| nominal coverage | 0.7 | the share of actual times the range `[P15, P85]` should hold (a constant of the cluster engine) |
| systematic underestimation | n ≥ 10, median ratio ≥ 1.2, overrun share ≥ 0.6 | when a group (or the team) is flagged (`AnalyticsRules`) |
| historical coverage | 50 issues, ≥ 20 forecast | the sample of the backtest on the trust page |

Medians follow `percentile_cont(0.5)` (the mean of the two middle values for an even count); they are computed in C# (`AccuracyMath`) from the rows
the database returns, because LINQ has no percentile. "Within the factor" is exact `decimal` arithmetic:
`actual × 1.5 ≥ estimate` and `actual ≤ estimate × 1.5`, so a ratio of exactly 1.5 or 1/1.5 is inside, with no rounding in the way.

## Linking and the actual time

`PUT /projects/{id}/forecasts/{forecastId}/link` `{ "issueKey": "DEMO-672" }` (author only; `DELETE` takes it away).

1. The key is trimmed and upper-cased; the shape is `^[A-Z][A-Z0-9_]*-\d+$` (`invalid_format`), the prefix must be the key of the project (`wrong_project`).
2. A forecast that already has an actual time is final (`409 forecast.already_resolved`).
3. An issue the history has is linked by id, whatever its state. One it has not is looked up in the tracker (`GetIssueByKeyAsync`): unknown →
   `issueKey: not_found`; a failing tracker → its `tracker.*` error; nothing is saved in either case. A found issue is linked by key only
   (`linkedIssue` stays `null`) until an import brings it.
4. When the issue is completed, usable, not deleted in the tracker **and has a logged time**, that logged time becomes the actual time at once. An estimate never does: the forecast then has `actualStatus: "unavailable"` with the reason `noWorklog`.
5. Linking again to another key is allowed until there is an actual time.

`ForecastDto` (and the list) get the result:

- `linkedExternalKey`; `linkedIssue { issueId, key, title, url }` (`null` until the issue is imported);
- `actualStatus`: `notLinked`, `pending` (linked, but the issue is not imported or not completed yet, or the fact comes with the next import), `available`, `unavailable`, and for `unavailable` `actualUnavailableReason`: `noWorklog` (no logged time; an estimate may exist but is never a fact) or `notUsable` (deleted in the tracker or not usable for another reason);
- `actual { effortMinutes, filledAt, withinRange, actualToP50, actualToUserEstimate }` (`null` until there is a fact; there is no `source`: the fact is always the logged time):
  `withinRange = P15 ≤ actual ≤ P85` (`null` for a refusal), `actualToP50 = actual / P50` (`null` for a refusal),
  `actualToUserEstimate = actual / userEstimateMinutes` (`null` without an estimate): the "plan / fact";
- in the list: `actualEffortMinutes`, `actualStatus`, `actualUnavailableReason` and `withinRange`.

### The refresh at the end of a run

`IPredictionFeedback.RefreshActualsAsync(projectId, now)` is called by every run that succeeds (full, incremental and recompute) in the
transaction that ends it, before the index version moves. Three statements over the forecasts of the project that are linked to a key:

1. `linked_issue_id := issue.id` where the key matches and no issue was linked yet;
2. `actual_effort_minutes := issue.target_minutes, actual_filled_at := now` for forecasts whose issue is `is_eligible AND NOT deleted_in_tracker AND completed_at IS NOT NULL AND target_source = worklog`,
   **only when the value differs** (so a run that changed nothing changes no row, and `filledAt` is the time the value last changed);
3. `actual_effort_minutes := NULL, actual_filled_at := NULL` where the issue is no longer such an issue (reopened by a full import, unusable, its logged time gone
   , deleted in the tracker). The link stays.

The numbers (`linked`, `filled`, `cleared`) go to the log, nothing else. The system does this, not a user, so there is no audit record.
A run that **fails** does not refresh: the next one does. An incremental run does not notice a reopening or a deletion (the documented limit of
plan 06), so the fact is taken back by the next full run.

## Profile of accuracy: `GET /me/accuracy?projectId=`

Only the caller's own numbers. Two parts:

- **estimates**: usable, not deleted issues of the project that **have a logged time** and `original_estimate_minutes > 0` (a "fact / estimate" ratio needs a fact: an issue whose target is its estimate would compare the estimate with itself) whose `primary_person_id` is the account the
  caller has confirmed. For each, `r = time_spent_minutes / original_estimate_minutes`.
  `medianActualToEstimate = median(r)` (the median ratio), `withinFactorShare` = the share with `1/1.5 ≤ r ≤ 1.5`, `overrunShare` = the share with `r > 1` (the logged time is strictly above the estimate; a tie is not an overrun).
  Status: `notLinked` (no confirmed account; no numbers), `insufficientData` (< 5 issues; no numbers), `ok`.
- **forecasts**: the caller's forecasts in the project with `status = ok` and a known actual time. `count`, `withinRangeShare` (the share with
  `P15 ≤ actual ≤ P85`), `medianActualToP50 = median(actual / P50)`, `nominalCoverage = 0.7`, `unavailableCount` (the caller's linked forecasts that will not get a fact, because the issue has no logged time or is not usable). Status: `insufficientData` (< 5) or `ok`.

## Trust: `GET /projects/{id}/trust?months=6`

Any member. The sample is the forecasts of the project with `status = ok` and a known actual time (so only forecasts linked to an issue with a logged time), made in the last `months` calendar months
(1..24, UTC, the current month counted as the first; the window begins on the first day of the oldest month and ends now).

- grouped by the calendar month of `created_at` (months without forecasts are not returned) and over the whole window (`overall`);
- `authorCount` is the number of **different authors**; below `max(3, kMinGroup)` the month is `hidden` and every number (the counts too) is
  `null`; with enough authors but fewer than 5 forecasts it is `lowData` (the numbers are shown);
- **`overall` is made of the shown months only.** The forecasts of a hidden month are not in it: otherwise `overall − Σ shown months` would
  give the size and the hits of the hidden one. The SQL takes the whole-window row from the months that have at least `max(3, kMinGroup)`
  authors (the median is a median of those forecasts, not a combination of month medians); the use case applies the bar once more.
  `overallExcludesHiddenGroups` (`true` when some month is hidden) and `hiddenGroupCount` (how many) say what was left out. With every month
  hidden, `overall` is empty (`0`, `0`, `lowData`) and `hiddenGroupCount` is their number. `overall` is therefore not "all forecasts of the window":
  for that the frontend must not use it;
- an empty window gives `overall` with 0 forecasts, no months, `hiddenGroupCount` 0;
- no author, key, forecast id or user id is in the answer;
- **`historicalCoverage`** (project level, not per author, so it has no group size): `{ status, sampleSize, evaluated, refused, coverage, nominal }`. The sample is the 50 latest completed
  typed issues of the project; each is forecast from the **current** model, from analogs completed before it (never itself), and counted as a hit when `P15 ≤ time ≤ P85`; a refusal counts in `refused`.
  `coverage = hits / evaluated`; `status: "insufficientData"` (and `coverage: null`) when the project has fewer than 50 typed issues or fewer than 20 were forecast.
  **Approximation, on purpose:** the vocabulary, the idf and the clusters of that model were made with the later issues too (a rolling-origin test with a model rebuilt per month is in
  [quality.md](quality.md)); this cheap check answers "does the range of this project hold what it promises", not "how good was the forecast on the day". Without a `textMode` change it is deterministic.

## Team analytics: `GET /projects/{id}/analytics/estimation?groupBy=type|component`

Team leads only. The sample is the usable, not deleted issues with a logged time and an estimate (the same rule as the profile); groups by `issue_features.issue_type` or by each element of
`issue_features.components` (an issue counts in **each** of its components, so the groups of `component` add up to more than the issues; an issue
without components is in no group).

- `issueCount`, `personCount = count(DISTINCT primary_person_id)` (issues without a primary person add no person),
  `medianActualToEstimate`, `withinFactorShare`, `overrunShare`; `lowData` below 5 issues;
- **`systematicUnderestimation`** per shown group: `true` when `issueCount ≥ 10`, `medianActualToEstimate ≥ 1.2` and `overrunShare ≥ 0.6`, else `false`; `null` when the group is hidden. The same rule gives the flag of the whole team at the top of the answer, which is `null` when the team has fewer than `max(3, kMinGroup)` people (it is a number about a group of people like any other, and is hidden in the same way);
- `personCount` below `max(3, kMinGroup)`: the group is `hidden` and **every other field is `null`**, `issueCount` and `personCount` included
  (the only things said are the name of the group and that it is hidden);
- order: the groups that are shown by `issueCount` descending, then by name; the hidden ones at the end by name;
- there is **no total** in the answer (a list of groups and nothing summing them; the team flag is one boolean, not a count), so no hidden group can be got by subtraction from this
  response. The groups of `component` overlap (an issue is in each of its components) and those of `type` do not; no number connects the two
  groupings.

## Demo data

The demo project has no forecasts with an actual time of its own. With `Seed:DemoFeedback=true` ([operations.md](operations.md#demo-feedback-seed-optional),
[ADR 0013](adr/0013-demo-feedback-seed.md)) the start makes them, so that the pages above have something to show.

- **Where the numbers come from.** The same use cases as the API (`CreateForecast`, `LinkForecast`), as the author of each forecast, with a clock the seed
  moves: the forecast is made **as of the day its issue was created**, so the engine sees only issues completed strictly before it (the issue itself is
  not among its analogs, and `as_of < completed_at`), and the actual time is the issue's own logged time (only issues with one are chosen), set when the forecast is linked a day or three
  after the completion. This is the walk-forward of the quality test of plan 07 (the range `[P15, P85]` held in about two thirds of the cases there), so
  the shares on the pages are what the engine really does, not tuned. Nothing is written to the tables by hand.
- **Six months, five authors.** From the month of the newest issue back: 2026-04 to 2026-09. The team lead 15 forecasts, the developer 4 (one short of
  a profile: `insufficientData`), three invented authors 10, 8 and 7 (only issues with a logged time can be linked to a forecast that gets a fact, and the newest month of `DEMO` has 17 of them, so the last month asks for no more than two forecasts per invented author). For a group of `g = max(3, kMinGroup)` there are `g + 2` authors; the
  plan is built from `g` and checked against the pages at the end of the seed.
- **What the trust page shows.** Four months shown, one of them (2026-07) with **low data** (just a group of authors, fewer than 5 forecasts), and **2026-08
  hidden** (one author fewer than a group: every number `null`). `overall` is made of the shown months only (`overallExcludesHiddenGroups`,
  `hiddenGroupCount = 1`).
- **Why the hidden month is the one before the last, not the first.** The window of the page (`months`, 6 by default) is counted **from today**, and the
  demo data is in a fixed past. As time passes the oldest months leave the window first. A hidden month at the start would be the first to disappear
  and the page would lose its demonstration; the last month is kept shown so that the freshest numbers are real. In a window of 6 months the hidden
  month is there until the end of January 2027 (June to November 2026 shows June, July, August hidden, September; a window of 12 or 24 months shows
  all six for longer). A larger `kMinGroup` of the project moves the bar and the seed follows it (up to 6; above that it refuses).
- **What it does not do.** The page of the team analytics is **not** changed: it depends on the imported issues and the people behind them, not on forecasts.
  On `DEMO` every component and type has the six people of the demo tracker, so no group is hidden there (raising `kMinGroup` to 7 would hide all of them);
  `SMALL` already has hidden groups without any seed (`task` has one person; the five components 1 or 2).
- **Reset and the limits.** The seed's forecasts are those of its authors made no later than the newest completion of the project's data; a forecast
  made through the API is made "now", after all of them, so it is never touched ([operations.md](operations.md)). Their audit entries stay (the audit log is append-only).

## Where it is in the code

| What | Where |
|---|---|
| Link, unlink, `ActualToP50`... | `Planner.Domain/Predictions/Prediction.cs` |
| Use cases | `Planner.Application/Features/{Forecasts/LinkForecast, TrackerLinks, Analytics}` |
| Refresh SQL | `Planner.Infrastructure/Persistence/Queries/PredictionFeedback.cs` |
| Accuracy, trust and analytics SQL | `Planner.Infrastructure/Persistence/Queries/AccuracyQueries.cs` |
| Tests | `tests/Planner.WebApi.IntegrationTests/Feedback`, `Planner.Application.UnitTests/Features/{ForecastFeedbackTests, TrackerLinkTests, AnalyticsTests}` |
| Demo data | `Planner.Infrastructure/Persistence/Seed/{DemoFeedbackSeeder, DemoFeedbackSpec, DemoFeedbackSelection, DemoClock}.cs`; tests `Planner.WebApi.IntegrationTests/DemoFeedback`, `Planner.Infrastructure.IntegrationTests/Seed` |
