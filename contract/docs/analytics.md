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
  **The variant is `creation`** (plan 20): the model and the features of every target are those at creation, whatever `confidentInTask` users choose. The
  calculator takes the variant as a parameter; a figure in the variant `final` would be optimistic (the final text of a target holds what was learned during
  the work) and is not shown anywhere.
  **Approximation, on purpose:** the vocabulary, the idf and the clusters of that model were made with the later issues too (a rolling-origin test with a model rebuilt per month is in
  [quality.md](quality.md)); this cheap check answers "does the range of this project hold what it promises", not "how good was the forecast on the day". Without a `textMode` change it is deterministic.

Forecasts of both variants (`confidentInTask` true and false) count together in the trust page and in the personal profile; neither is split by variant.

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

## The analytics of plan 18

Four pages under `/projects/{projectId}/analytics/`, and the points of one's own profile. An empty or a withheld page is an **answer** (`200`
with a `status`), never an error. `status`: `ok`, `noData` (nothing to count), `hidden` (`hiddenReason: "smallGroup"`), `insufficientData`
(only `system-vs-human`). The group size is the same `g = max(3, kMinGroup)` as everywhere. Nothing here names a person, an issue or a
forecast.

| Page | Who | Made of |
|---|---|---|
| `calibration` | any member | forecasts (status `ok`) with a known actual time, all of them, whenever made |
| `by-type` | any member | the same forecasts |
| `data-coverage` | team lead | usable issues, and every forecast of the project |
| `system-vs-human` | team lead | a backtest on completed issues |

### Calibration: `GET .../analytics/calibration`

How the actual times compare with the medians. Only the forecasts of the **calendar months (UTC) that at least `g` different authors made**
take part, which are exactly the months the trust page shows; `excludesHiddenGroups` and `hiddenMonthCount` say what was left out. With no
shown month the page is `hidden` (every number `null`, no buckets).

- `forecastCount`; `lowData` below 5;
- `withinRangeShare`: the share of them with `P15 ≤ actual ≤ P85`; `nominalCoverage` 0.7 is what it should be;
- `medianActualToP50`: the median of `actual / P50`; **above 1 the tasks took longer than forecast** (underestimation);
- `buckets`: the histogram of `actual / P50` on a logarithmic scale. Ten buckets, all always present: below 1/4, then steps of a factor of
  √2 (`2^(k/2)`, k = −4 … 4: 0.25, 0.354, 0.5, 0.707, 1, 1.414, 2, 2.828, 4), then 4 and above. A ratio on an edge belongs to the bucket that
  starts there (`from ≤ ratio < to`; a `null` bound is open).

### By type: `GET .../analytics/by-type`

For each issue type (as the forecast stored it, in lower case): `forecastCount`, `withinRangeShare`, `medianActualToP50`, `lowData` below 5,
over the same forecasts as the calibration. There is no total.

- a type made by fewer than `g` different authors is `hidden`, every number `null`;
- **secondary suppression:** the calibration gives the numbers of all those forecasts, so "calibration − shown types" must itself be a group
  of at least `g` authors, or nothing. While it is not, the smallest shown type (by count, then name) is hidden too. The reason is
  `smallGroup` for both kinds, so the answer does not say which type was the small one;
- order: shown types by count descending, then name; hidden ones by name. `status` is `hidden` when no type may be shown (with no shown month
  the list is empty).

### Data coverage: `GET .../analytics/data-coverage`

For a team lead: which types have enough history and how often their forecasts are refused. Types are those of the usable issues (from the
snapshot), plus a type that only forecasts have **when at least `g` authors made them** (a type typed by one person is not told). Order: by
`eligibleCount` descending, then name.

- `eligibleCount`: usable, not deleted issues of the type (the forecast form already shows it to every member);
- `time`: `medianMinutes`, `lowerQuartileMinutes`, `upperQuartileMinutes`, `interquartileRangeMinutes` (upper − lower) of their target time.
  Quartiles follow `percentile_cont`, rounded to whole minutes (half away from zero). Hidden when fewer than `g` different primary persons
  worked on the issues of the type; all `null` when it has no usable issue;
- `forecasts`: `forecastCount` (every forecast of the type, in its current state), `refusedShare` = refused / all, and `reasons[]`, the share
  of all forecasts refused for each reason (`noHistory`, `noSimilar`, `tooFewIssues`, `spreadTooLarge`; they add up to `refusedShare`).
  Hidden when fewer than `g` different authors made them; `forecastCount: 0` with no shares when there is none.

### The system against the estimate: `GET .../analytics/system-vs-human`

For a team lead, like the estimation analytics: it says how well the team estimates (a developer gets `403 project.team_lead_required`).

A backtest like the historical coverage of the trust page: the sample is the **latest 200** completed typed issues (features at creation)
whose time is a **worklog** and whose **original estimate is above zero** (an issue whose target is the estimate would compare the estimate
with itself). Each is forecast from the current model with analogs completed before it; refusals count in `refused`, the others in `n`.

- `systemMedianRelativeError` = median of `|P50 − actual| / actual`;
- `humanMedianRelativeError` = median of `|original estimate − actual| / actual`;
- `systemCloserShare` = the share of the `n` issues where `|P50 − actual| < |estimate − actual|` (a tie counts for neither);
- `insufficientData` when `n < 5` (the three numbers `null`; `sampleSize`, `n`, `refused` are given);
- `hidden` when the `n` issues have fewer than `g` different primary persons: **every** number is `null`, the counts too.

It is about issues, never about people. **Limitations:** the model (vocabulary, idf, clusters) knows later issues, as for the historical
coverage; the original estimate is the tracker's field as it is **now**, so an estimate edited during the work is compared as edited.
A strict evaluation is the rolling origin in [quality.md](quality.md).

### The points of one's own profile

`GET /me/accuracy` also returns `points[]`: `{ p15Minutes, p50Minutes, p85Minutes, actualEffortMinutes }` for each forecast behind its
`forecasts` part (the caller's, `status = ok`, with an actual time), the oldest first, for a calibration chart. Empty while that part is
`insufficientData`. Like the rest of the profile it is the caller's only.

## The export of one's forecasts: `GET .../forecasts/export?format=csv` (plan 18)

The caller's **own** forecasts of the project as a file, newest first, all of them (no paging). Any member; nobody can export another
author's forecasts, a team lead included.

**Filters.** The list endpoint (`GET .../forecasts`) has none: the page "my forecasts" of the front end filters the rows itself. The export
takes the filters of that page and applies them on the server, with the same meaning:

| Parameter | Meaning |
|---|---|
| `filter` | `all` (default); `withFact`: linked and the actual time known; `unlinked`: not linked; `abstained`: refusals |
| `search` | looked for in the title and in the key of the linked issue, whatever the case (200 characters at most; `%` and `_` are ordinary characters) |
| `from`, `to` | moments of creation, `from` included, `to` excluded (the front end turns its local days into moments) |

The order of the rows is the server's (newest first); the sorting of the page is not repeated.

**The file.** UTF-8 **with a byte order mark**, `;` between the cells, CRLF between the rows, a cell quoted (quotes doubled) when it holds
`;`, a quote or a line break. `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename=forecasts-<date, UTC>.csv`. Its headers
and words are **Ukrainian**, the same as the page shows (a file is read by a person, nothing translates it afterwards).

| Column | Content |
|---|---|
| Дата (UTC) | `yyyy-MM-dd HH:mm` of creation |
| Заголовок, Тип, Ключ задачі | the title, the type as the forecast stored it (lower case), the key of the linked issue |
| P15, хв / P50, хв / P85, хв | whole minutes; empty for a refusal |
| Моя оцінка, хв | the user's estimate |
| Факт, хв | the actual time (the logged time of the linked issue), when known |
| Результат | `Прогноз не побудовано` (a refusal), else `Без факту` (not linked), `Факту не буде` (the issue gives none), `Очікуємо завершення`, `Нижче діапазону` / `У межах діапазону` / `Вище діапазону` (P15 and P85 are inside) |
| Причина відмови | the sentence the page shows for the reason |

**CSV injection.** A text cell that starts with `=`, `+`, `-`, `@`, a tab, a carriage return or a line break gets an apostrophe in front, so that
a spreadsheet shows it as text. Numbers and dates are made by the server and need no protection.

## The overview of a project: `GET /projects/{id}/overview` (plan 18)

The first page, any member. One answer, no parameter; a new project gives zeros and `null`s.

| Part | Content |
|---|---|
| `data` | `readiness` (as in the project) and `sufficient`: **at least one issue type has `nMin` usable issues** (then a forecast of that type is possible) |
| `sync` | the same object as `getSyncSchedule` (mode, next run, last success, failures in a row, suspension); shown to every member |
| `forecasts` | the caller's own: `total` (refusals included); `withFact`: forecasts with a range and a known actual time; `withinRange`: those of them with `P15 ≤ actual ≤ P85`; `waitingForFact`: linked, no actual time **yet** (`actualStatus: pending`; the ones that will never get one are not counted); `recent`: the latest 5, newest first |
| `sprintPlans` | the caller's own: `count` and `latest` (the one changed last: `id`, `name`, `taskCount`, `updatedAt`), `null` without any |
| `coverage` | **team lead only** (`null` for a developer): `typeCount`, `forecastableTypeCount` (types with `nMin` usable issues or more) and `types[]` `{ type, eligibleCount, forecastable }`, the most frequent first |

The counts of `forecasts` are given however few there are: they are the caller's own rows, which the list shows anyway; no share is computed (the
profile keeps its rule of 5 samples). `coverage` holds counts of usable issues only (what the forecast form shows to every member), no times and
nothing about anybody's forecasts.

## Demo data

The demo project has no forecasts with an actual time of its own. With `Seed:DemoFeedback=true` ([operations.md](operations.md#demo-feedback-seed-optional),
[ADR 0013](adr/0013-demo-feedback-seed.md)) the start makes them, so that the pages above have something to show.

- **Where the numbers come from.** The same use cases as the API (`CreateForecast`, `LinkForecast`), as the author of each forecast, with a clock the seed
  moves: the forecast is made **as of the day its issue was created**, so the engine sees only issues completed strictly before it (the issue itself is
  not among its analogs, and `as_of < completed_at`), and the actual time is the issue's own logged time (only issues with one are chosen), set when the forecast is linked a day or three
  after the completion. This is the walk-forward of the quality test of plan 07 (the range `[P15, P85]` held in about two thirds of the cases there), so
  the shares on the pages are what the engine really does, not tuned. Nothing is written to the tables by hand.
- **Six months, `g + 2` authors**, `g = max(3, kMinGroup)`; the plan is built from `g` and checked against the pages at the end of the seed. From
  the month of the newest issue back: 2026-04 to 2026-09. With the default `kMinGroup` of 5 there are seven authors and 62 forecasts: the team lead
  14, the developer 4 (one short of a profile: `insufficientData`), five invented authors 10, 9, 9, 9 and 7. With `kMinGroup` 3 (the tests of the
  seed set it) there are five authors and 44 forecasts: 15, 4 and 10, 8, 7. Only issues with a logged time can be linked to a forecast that gets a
  fact, and the newest month of `DEMO` has 17 of them, so the last month asks for no more than two forecasts per invented author.
- **What the trust page shows.** Five months shown and **2026-08 hidden** (one author fewer than a group: every number `null`). `overall` is made of
  the shown months only (`overallExcludesHiddenGroups`, `hiddenGroupCount = 1`). The month 2026-07 has **low data** only when the group is small
  enough for it to have fewer than 5 forecasts (`g` below 5); with the default it has 5.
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
| Use cases | `Planner.Application/Features/{Forecasts/LinkForecast, TrackerLinks, Analytics}`; the arithmetic of plan 18 in `Analytics/AnalyticsMath.cs`; the export in `Forecasts/{ExportForecasts, ForecastCsv}.cs`; the overview in `Overview/` |
| Refresh SQL | `Planner.Infrastructure/Persistence/Queries/PredictionFeedback.cs` |
| Accuracy, trust and analytics SQL | `Planner.Infrastructure/Persistence/Queries/AccuracyQueries.cs` |
| Tests | `tests/Planner.WebApi.IntegrationTests/Feedback`, `Planner.Application.UnitTests/Features/{ForecastFeedbackTests, TrackerLinkTests, AnalyticsTests}` |
| Demo data | `Planner.Infrastructure/Persistence/Seed/{DemoFeedbackSeeder, DemoFeedbackSpec, DemoFeedbackSelection, DemoClock}.cs`; tests `Planner.WebApi.IntegrationTests/DemoFeedback`, `Planner.Infrastructure.IntegrationTests/Seed` |
