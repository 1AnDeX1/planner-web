# Feedback and analytics (plan 10)

The loop "forecast → reality" and the three views built from it. The privacy rules are in [privacy.md](privacy.md), the reasons in
[ADR 0011](adr/0011-analytics-privacy.md).

## Constants

| Name | Value | Meaning |
|---|---|---|
| `minSamples` | 5 | fewer samples than this and a personal or a per-group number is not shown (`insufficientData`, `lowData`) |
| `factor` | 1.5 | an actual time is "close" to an estimate when `estimate / 1.5 ≤ actual ≤ estimate × 1.5` |
| group size | `max(3, kMinGroup)` | the fewest different authors or people behind a shown group |
| nominal coverage | 0.7 | the share of actual times the range `[P15, P85]` should hold (a constant of the primitive engine) |

Medians are `percentile_cont(0.5)` (the mean of the two middle values for an even count). "Within the factor" is exact arithmetic on
`numeric`: `actual × 1.5 ≥ estimate` and `actual ≤ estimate × 1.5`, so a ratio of exactly 1.5 or 1/1.5 is inside, with no rounding in the way.

## Linking and the actual time

`PUT /projects/{id}/forecasts/{forecastId}/link` `{ "issueKey": "DEMO-672" }` (author only; `DELETE` takes it away).

1. The key is trimmed and upper-cased; the shape is `^[A-Z][A-Z0-9_]*-\d+$` (`invalid_format`), the prefix must be the key of the project (`wrong_project`).
2. A forecast that already has an actual time is final (`409 forecast.already_resolved`).
3. An issue the history has is linked by id, whatever its state. One it has not is looked up in the tracker (`GetIssueByKeyAsync`): unknown →
   `issueKey: not_found`; a failing tracker → its `tracker.*` error; nothing is saved in either case. A found issue is linked by key only
   (`linkedIssue` stays `null`) until an import brings it.
4. When the issue is completed, usable and not deleted in the tracker, its active time becomes the actual time at once.
5. Linking again to another key is allowed until there is an actual time.

`ForecastDto` (and the list) get the result:

- `linkedExternalKey`; `linkedIssue { issueId, key, title, url }` (`null` until the issue is imported);
- `actual { activeMinutes, filledAt, withinRange, actualToP50, actualToUserEstimate }` (`null` until there is a fact):
  `withinRange = P15 ≤ actual ≤ P85` (`null` for a refusal), `actualToP50 = actual / P50` (`null` for a refusal),
  `actualToUserEstimate = actual / userEstimateMinutes` (`null` without an estimate): the "plan / fact";
- in the list: `actualActiveMinutes` and `withinRange`.

### The refresh at the end of a run

`IPredictionFeedback.RefreshActualsAsync(projectId, now)` is called by every run that succeeds (full, incremental and recompute) in the
transaction that ends it, before the index version moves. Three statements over the forecasts of the project that are linked to a key:

1. `linked_issue_id := issue.id` where the key matches and no issue was linked yet;
2. `actual_active_minutes := issue.active_minutes, actual_filled_at := now` for forecasts whose issue is `is_eligible AND NOT deleted_in_tracker AND completed_at IS NOT NULL`,
   **only when the value differs** (so a run that changed nothing changes no row, and `filledAt` is the time the value last changed);
3. `actual_active_minutes := NULL, actual_filled_at := NULL` where the issue is no longer such an issue (reopened by a full import, unusable
   after a recompute, deleted in the tracker). The link stays.

The numbers (`linked`, `filled`, `cleared`) go to the log, nothing else. The system does this, not a user, so there is no audit record.
A run that **fails** does not refresh: the next one does. An incremental run does not notice a reopening or a deletion (the documented limit of
plan 06), so the fact is taken back by the next full run.

## Profile of accuracy: `GET /me/accuracy?projectId=`

Only the caller's own numbers. Two parts:

- **estimates**: usable, not deleted issues of the project with `original_estimate_minutes > 0` whose `primary_person_id` is the account the
  caller has confirmed. For each, `r = active_minutes / original_estimate_minutes`.
  `medianActualToEstimate = median(r)`, `withinFactorShare` = the share with `1/1.5 ≤ r ≤ 1.5`.
  Status: `notLinked` (no confirmed account; no numbers), `insufficientData` (< 5 issues; no numbers), `ok`.
- **forecasts**: the caller's forecasts in the project with `status = ok` and a known actual time. `count`, `withinRangeShare` (the share with
  `P15 ≤ actual ≤ P85`), `medianActualToP50 = median(actual / P50)`, `nominalCoverage = 0.7`. Status: `insufficientData` (< 5) or `ok`.

## Trust: `GET /projects/{id}/trust?months=6`

Any member. The sample is the forecasts of the project with `status = ok` and a known actual time, made in the last `months` calendar months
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
- no author, key, forecast id or user id is in the answer.

## Team analytics: `GET /projects/{id}/analytics/estimation?groupBy=type|component`

Team leads only. The sample is the usable, not deleted issues with an estimate; groups by `issue_features.issue_type` or by each element of
`issue_features.components` (an issue counts in **each** of its components, so the groups of `component` add up to more than the issues; an issue
without components is in no group).

- `issueCount`, `personCount = count(DISTINCT primary_person_id)` (issues without a primary person add no person),
  `medianActualToEstimate`, `withinFactorShare`; `lowData` below 5 issues;
- `personCount` below `max(3, kMinGroup)`: the group is `hidden` and **every other field is `null`**, `issueCount` and `personCount` included
  (the only things said are the name of the group and that it is hidden);
- order: the groups that are shown by `issueCount` descending, then by name; the hidden ones at the end by name;
- there is **no total** in the answer (a list of groups and nothing summing them), so no hidden group can be got by subtraction from this
  response. The groups of `component` overlap (an issue is in each of its components) and those of `type` do not; no number connects the two
  groupings.

## Where it is in the code

| What | Where |
|---|---|
| Link, unlink, `ActualToP50`... | `Planner.Domain/Predictions/Prediction.cs` |
| Use cases | `Planner.Application/Features/{Forecasts/LinkForecast, TrackerLinks, Analytics}` |
| Refresh SQL | `Planner.Infrastructure/Persistence/Queries/PredictionFeedback.cs` |
| Accuracy, trust and analytics SQL | `Planner.Infrastructure/Persistence/Queries/AccuracyQueries.cs` |
| Tests | `tests/Planner.WebApi.IntegrationTests/Feedback`, `Planner.Application.UnitTests/Features/{ForecastFeedbackTests, TrackerLinkTests, AnalyticsTests}` |
