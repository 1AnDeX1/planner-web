# API changelog

The contract is [`openapi/planner.v1.json`](../openapi/planner.v1.json) (written by every build). A copy of it, normalized, is frozen in
`tests/Planner.WebApi.IntegrationTests/Snapshots/planner.v1.snapshot.json`; the test `OpenApiSnapshotTests` fails when the two differ, so
that **every change of the contract is a decision**, written here. [api.md](api.md) lists the endpoints (generated from the same document).

## How to change the contract

1. Change the code. Build (the contract file is regenerated).
2. Run the snapshot test with `UPDATE_SNAPSHOT=1` (`UPDATE_SNAPSHOT=1 dotnet test --solution planner-api.sln --filter-class "*OpenApiSnapshotTests"`; it also
   rewrites `docs/api.md` from `*ApiDocumentTests`). Read the difference in the snapshot: it is the change you are about to publish.
3. Add an entry **below**: date, what changed, and whether it is breaking.
4. If a new endpoint was added, record its role and plan in `ApiDocumentTests.Facts` (the test fails until you do).

## What is breaking

Breaking (needs `/api/v2` or a change of the front end made in step with this one):

- removing or renaming an endpoint, a path, an `operationId`, a field of a request or a response, an enum value that a client may receive;
- making an optional request field required, narrowing what a field accepts, adding a required field;
- changing the type, unit or meaning of a field (a duration is minutes, a probability is 0..1: [00-architecture.md](../plans/00-architecture.md), section 4);
- changing an error `code` that clients act on, or the status of a response;
- adding a value to an enum **that a client must handle exhaustively** (decide per enum and say so in the entry).

Not breaking:

- a new endpoint, a new optional request field, a new field in a response, a new error code for a new situation, a new header;
- tightening a limit, as long as it is documented (rate limits, body size) and the answer is the documented one (`429`, `413`).

Clients must ignore response fields they do not know.

## Entries

### 2026-11-26: creating an issue — two new error codes after the review of plan 15 (**not breaking**)

`createForecastTrackerIssue` only; no new operation, field or status.

- `409 forecast.creation_in_progress` — a creation for the same forecast is running. The request is refused at once and does not reach the
  tracker. Before, it waited and answered `forecast.already_linked` after a success, or **created a second issue** after an unclear outcome of
  the first. A client should not repeat it by itself: wait for the first answer.
- `502 tracker.request_not_sent` — the creating request never left Planner: the issue types or components could not be read (before:
  `tracker.unavailable` or `tracker.bad_response`), or the requests to that tracker were all busy for `RequestTimeoutSeconds`. Nothing was
  created, asking again is safe. `tracker.unavailable` and `tracker.bad_response` of this operation now come only after the creating request
  left (or, as before, when the connection or its tracker adapter cannot be found).
- `tracker.permission_denied` (unchanged) is documented as also meaning that the account may not create issues.

### 2026-11-26: creating an issue in the tracker from a forecast (plan 15, **not breaking**)

New operations (48 in [api.md](api.md)):

- `createForecastTrackerIssue` — `POST /api/v1/projects/{projectId}/forecasts/{forecastId}/tracker-issue`, the author of the forecast, rate limit
  `forecast`, body at most 256 KB. All members optional: `summary` (default: the title; ≤ 255, line breaks become spaces), `description` (default:
  that of the forecast; empty means none; ≤ 32 000), `issueTypeName` (default: the type of the forecast; ≤ 100), `includeEstimate`,
  `includeForecastRange` (both `false`). Send `{}` for the defaults. Answer `201`:

  ```json
  { "key": "ACME-214", "url": "https://acme.atlassian.net/browse/ACME-214", "forecast": { "...": "the forecast, now linked" },
    "skippedComponents": ["reports"], "sanitizedLabels": ["large_files"], "estimateSkipped": false }
  ```

  `url` is `null` for the demo tracker. `estimateSkipped` is `true` when the estimate was asked for and is not in the issue (the forecast has
  none, or the tracker refused the field).
- `updateConnectionSettings` — `PUT /api/v1/connections/{id}/settings`, the owner: `{ "allowIssueCreation": true }`; the answer is the connection.

New fields in answers:

- connections (`listConnections`, `createConnection`, `replaceConnectionCredentials`): `allowIssueCreation`, `canCreateIssues`;
- projects: `capabilities.supportsIssueCreation` — the owner allowed it **and** the tracker can: show the button when it is `true`;
- forecasts (`ForecastDto`): `linkedSource`, `manual` or `created` (`manual` also while there is no link). A new enum: a later plan adds a value
  (`backlog`), so a client must not assume the list is closed.

New error codes: `tracker.issue_creation_disabled` (403), `tracker.unsupported`, `tracker.issue_type_not_found`, `tracker.validation_failed` (400),
`forecast.refused`, `forecast.already_linked`, `forecast.issue_created_not_linked` (409). Problem responses may now carry **additional members**:
`trackerMessages` (array of strings), `availableIssueTypes` (array of strings), `issueKey` (string) — see [error-codes.md](error-codes.md).
After `502 tracker.unavailable` / `tracker.bad_response` of this operation the issue may exist: tell the user to look in the tracker before
trying again. The `403` of this operation is not listed in the OpenAPI document (which lists `403` for team-lead operations only).

### 2026-11-23: `getForecastInputOptions` — the values of the forecast form (new operation, not breaking)

`GET /api/v1/projects/{projectId}/forecast-input-options`, any member of the project (a stranger gets `404 project.not_found`). The answer:

```json
{ "types": [ { "name": "story", "eligibleCount": 320, "forecastable": true } ],
  "components": [ { "name": "auth", "count": 53 } ],
  "labels": [ { "name": "backend", "count": 140 } ] }
```

- Counted over the usable issues of the project that are not deleted in the tracker, from the snapshot of the features (`issue_features`), never from the current fields of the issue.
- `types`: **all** of them; `forecastable` is `eligibleCount ≥ nMin` of the project (a type below it never gets a forecast: `tooFewIssues`).
  `components` and `labels`: the 100 most frequent each. All three are ordered by the count, descending, then by the name (ordinal).
- It overlaps `getFacets` (`GET /projects/{id}/facets`), which stays unchanged (different field names, no `forecastable`, no cap on components). A client of the form should use the new one.

### 2026-11-22: accuracy, trust and team analytics for the cluster forecast; the complexity mapping is gone (**breaking**, still `/api/v1`) — stages D–E of plan 14

Plan 14, [ADR 0015](adr/0015-cluster-forecast-engine.md). Together with the entry of 2026-11-21 below this is the **complete list of what plan 14 changes for the frontend**.

Removed:

- operation `updateComplexityMapping` (`PUT /projects/{id}/complexity-mapping`, 45 operations are left in [api.md](api.md)), its request and the schemas `ComplexityMappingUpdateDto`,
  `ComplexityRuleRequest`, `UpdateComplexityMappingRequest`;
- `ProjectDto.complexityMapping` (and the schema pieces `ComplexityMappingDto`, `ComplexityRuleDto`);
- the example of `updateComplexityMapping`. The audit action `complexity_mapping.changed` is no longer written (old rows stay and stay visible to a team lead).

Added or changed:

| Where | Change |
|---|---|
| `getMyAccuracy` → `estimates` | new `overrunShare` (the share of issues whose logged time exceeded the estimate, strictly; `null` with the rest when there are fewer than 5 samples). The median of actual / estimate is the existing `medianActualToEstimate` (the plan called it `medianRatio`; the old name is kept). |
| `getEstimationAnalytics` → every shown group | new `overrunShare` and `systematicUnderestimation` (`true` when the group has at least 10 issues, a median ratio ≥ 1.2 and an overrun share ≥ 0.6; `null` in a hidden group) |
| `getEstimationAnalytics` → top level | new `systematicUnderestimation` for the whole team, by the same rule; `null` when the team has fewer than `max(3, kMinGroup)` people |
| `getTrust` | new `historicalCoverage { status, sampleSize, evaluated, refused, coverage, nominal }`: how often the range `[P15, P85]` held the real time on the 50 latest completed issues (`status: "insufficientData"` and `coverage: null` when the project has fewer than 50 typed issues or fewer than 20 were forecast; `nominal` is 0.70). The clusters of this backtest come from the current state of the history (see [analytics.md](analytics.md)). |
| `kMinGroup` | the default is **5** (was 3); the bounds `[3, 20]` and the floor `max(3, kMinGroup)` are unchanged. Projects created earlier keep the stored value. |

Not changed on purpose: `complexityCoverage` of `getDataQuality` and `complexity` of `IssueDetailsDto` stay (the issue still has its complexity under the old mapping that
is built at the first import); the cluster engine does not read it. They go with the database columns in a later migration ([open-questions.md](open-questions.md)).

### 2026-11-21: forecast by clusters of similar tasks (**breaking**, still `/api/v1`) — stages A–C of plan 14

Plan 14, [ADR 0015](adr/0015-cluster-forecast-engine.md), [forecasting.md](forecasting.md). The primitive engine is replaced by a cluster engine; the contract of
`/api/v1` changes without a new version (the owner's decision: there is no frontend yet). **This entry lists what stages A–C changed; stages D–E (accuracy, trust, team analytics, the complexity mapping) are in the entry above.**

Changed operations:

- `createForecast`: `issueType` is **required** (`validation.failed`, `issueType: ["required"]`); `complexity` is gone from the request.
- `recalculateForecast`: `weightHints` is gone from the request (`excluded`, `forced` and `userEstimateMinutes` stay).
- `getMeta`: `engine` is `cluster`; `forecastParameterDefaults` has the new keys; **new** `availableTextModes` (`["words"]`, plus `"claude"` when the server has a key).
- `getForecastParameters`: `parameters`, `defaults` and `bounds` are on the new numeric keys (`alphaText`, `alphaLabels`, `alphaArea`, `nMin`, `sMin`, `wMax`, `epsBorder`, `nCl`,
  `analogsShown`, `riskMediumFrom`, `riskHighFrom`, `trustHighN`, `trustHighRatio`, `trustMediumN`, `trustMediumRatio`, `seed`, `kMinGroup`); **removed** `activeInCurrentEngine`; **new**
  `textMode`, `defaultTextMode`, `availableTextModes`, `textIndex { mode, extracted, eligible }` (read only); `bounds[key]` is `{ min, max, minExclusive, maxExclusive, mustBeLessThan }`
  (`nullable` and `mustNotExceed` are gone).
- `updateForecastParameters` (`PATCH`): takes the same flat keys plus `textMode` (`words` or `claude`, exactly); the keys of the earlier engine (`k`, `tauDays`, `omega`, …) are `unknown`;
  the answer is the whole set (`alphaText`, …, `textMode`, `seed`, `kMinGroup`) without `activeInCurrentEngine`. `textMode: "claude"` without a server key → `400 project.text_mode_unavailable`.
  New field codes: `must_sum_to_one` (the three weights); removed: `must_not_exceed_window`.
- `ProjectDto.forecastParameters` and `ReadinessDto.nMin` show the new parameters (`nMin` default 5).

`ForecastDto`:

| Before | Now |
|---|---|
| `z`, `calibration`, `breakdown`, `effectiveAnalogCount` | removed |
| | `analogCount` (the cluster minus the excluded plus the added), `cluster { size, similarity, merged }` (null for a refusal and for an earlier forecast), `textMode { requested, used, fallbackReason }` (`fallbackReason`: `indexIncomplete`, `noKey`, `apiUnavailable`, `invalidResponse`) |
| `source` | `cluster` (`simple` only for forecasts saved earlier) |
| `model` | `{ engine: "cluster", version: "cluster-1.0" }` |
| `input.complexity` | removed |
| `abstain.reason` | `noHistory`, `noSimilar` (new), `tooFewIssues`, `spreadTooLarge` |
| `abstain.usableIssueCount` | `abstain.analogCount` |

`AnalogDto`: removed `distance`, `weight`, `hint`, `contribution`; `similarity` is now the cosine; `whySimilar` is `{ text, labels, area }` (the cosines of the three blocks; null for forecasts of the
earlier engine) instead of a list of reasons. Forecasts saved earlier stay readable, with the new fields empty.

Removed audit action: `analog.hint_changed` is no longer written (the old rows stay in the journal).

### 2026-11-18: the time of an issue is its logged time, else its estimate (**breaking**, still `/api/v1`)

Plan 13, [ADR 0014](adr/0014-target-time-from-worklog.md). The system no longer reads statuses, a working calendar or the change history to compute
an "active time": the time of an issue is its logged time (worklog), else its original estimate. The API stays at `/api/v1` (there is no frontend
yet that could break; a `/api/v2` is not made).

Removed operations (46 left in [api.md](api.md)): `listProjectStatuses`, `updateStatusMapping`, `updateCalendar`. Removed audit actions of the journal:
`status_mapping.changed`, `calendar.changed`.

Renamed or changed fields:

| Where | Before | Now |
|---|---|---|
| `AnalogDto`, `IssueSearchItemDto`, `IssueDetailsDto` | `activeMinutes` | `targetMinutes` and `targetSource` (`worklog` or `estimate`) |
| `IssueDetailsDto` | `episodes`, `timeline`, `reopened` | removed; `timeSpentMinutes` added |
| `ForecastDto` | | `analogSources { worklog, estimate }`; for a refusal the same for `nearest`; `actualStatus` (`notLinked`, `pending`, `available`, `unavailable`) and `actualUnavailableReason` (`noWorklog`, `notUsable`) |
| `NearestIssueDto` | `activeMinutes` | `targetMinutes`, `targetSource` |
| `ForecastActualDto` | `activeMinutes` | `effortMinutes` (always the logged time; there is no `source`) |
| `ForecastListItemDto` | `actualActiveMinutes` | `actualEffortMinutes`, `actualStatus`, `actualUnavailableReason` |
| `ProjectDto` | `workCalendar`, `mappingVersion` | removed (`workDayMinutes` stays, default 480, a plain number) |
| `ReadinessDto` | | `targetSources { worklog, estimate }` |
| `DataQualityDto` | `unconfirmedStatuses`, `rawHistoryCoverage` | removed; `targetSources[]`, `storyPointsOrigins[]` and `noCompletedAt { count, beforeCreatedCount }` added; `ineligible[].reason` has `noCompletedAt` and `noTarget` instead of `noInWorkTime` and `noHistory` |
| `AccuracyForecastsDto` | | `unavailableCount` |

Meaning changes without a change of shape: the "actual time" of a forecast comes only from the logged time and only for a usable issue; the
profile of accuracy and the team analytics of estimates take only issues with a logged time (an issue whose target is its estimate would be
compared with itself); the demo seed of feedback links only to issues with a logged time.

### 2026-11-13: `GET /projects/{id}/forecast-parameters` (not breaking)

New operation `getForecastParameters` (team leads only, read only; 49 operations in [api.md](api.md)). It answers `{ engine, parameters, defaults,
activeInCurrentEngine, bounds }`, every map on the same flat keys (`omega.type`, … for the weights) and `bounds` per key as `{ min, max,
minExclusive, maxExclusive, nullable, mustBeLessThan, mustNotExceed }`. New schemas `ForecastParametersSettingsDto` and `ParameterBoundsDto`.
No existing operation or schema changed; the bounds are those `PATCH /forecast-parameters` already enforced, now taken from one table. Details:
[projects-admin.md](projects-admin.md).

### v1: the endpoints of plans 01 to 10 (frozen with plan 11)

The 48 operations of [api.md](api.md): system and sign-in (01, 02), connections and projects (03), import, data quality, facets (06), forecasts and
issue search (07), members, audit, complexity mapping, forecast parameters, project deletion (09), links of forecasts to issues, tracker links,
the profile of accuracy, "can I trust it", team analytics (10).

Added by plan 11 to the document, with no change to any operation: the documented answers `400`, `401`, `403`, `404`, `413` and `429` of each
operation (for `429`: `rate.limited` with `Retry-After`; for `413`: `request.too_large`), the error codes `rate.limited`, `request.too_large`
and `connection.credentials_unreadable` ([error-codes.md](error-codes.md)). `GET /health/live` and `GET /health/ready` answer `{"status":"ok"}` or
`{"status":"degraded"}` (they are not in the contract: they are for probes).
