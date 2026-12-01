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

### 2026-11-29: a `null` element of `excluded` is a validation error (plan 21; a fix, **not breaking**)

- `recalculateForecast` with `{"excluded": [null]}` answered `500 unexpected`; it now answers `400 validation.failed` with
  `errors.excluded: ["invalid"]`. No field, endpoint or code is new, and the OpenAPI document is unchanged. A `null` in the other lists of
  request bodies was already answered without a `500` and is unchanged ([error-codes.md](error-codes.md#field-error-codes-values-inside-errors)).

### 2026-11-29: the overview of a project (plan 18, block 4; **not breaking**)

- New `getProjectOverview` (`GET /projects/{projectId}/overview`), any member: `{ projectId, data { readiness, sufficient }, sync, forecasts
  { total, withFact, withinRange, waitingForFact, recent[] }, sprintPlans { count, latest }, coverage }`; `coverage` is `null` for a developer.
  `sync` is the object of `getSyncSchedule`, here readable by every member ([analytics.md](analytics.md#the-overview-of-a-project-get-projectsidoverview-plan-18)).
  `no-store`. No new error code.

### 2026-11-29: the export of one's forecasts (plan 18, block 3; **not breaking**)

- New `exportForecasts` (`GET /projects/{projectId}/forecasts/export?format=csv&filter=&search=&from=&to=`): the caller's own forecasts as
  `text/csv` (UTF-8 with a byte order mark, `;`), an attachment
  ([analytics.md](analytics.md#the-export-of-ones-forecasts-get-forecastsexportformatcsv-plan-18)). Field codes: `format: invalid`,
  `filter: invalid`, `search: too_long`, `from`/`to`: `invalid_format`. The list endpoint is unchanged (it has no filters).

### 2026-11-29: access to `system-vs-human` narrowed, pauses and suspension of the schedule (plan 18, **not breaking**)

- `getSystemVsHumanAnalytics` is for **team leads only**: a developer gets `403 project.team_lead_required`, as from `getEstimationAnalytics`
  (the operation now documents `403`). This replaces "any member" of the entry below. **Access was restricted before any front end used the
  endpoint, so nothing is incompatible.**
- `getSyncSchedule` and `updateSyncSchedule` have a new field `suspensionReason`: `null` or `credentialsRejected`. While it is set, `nextRunAt` is
  `null`.
- **Behaviour (not of the contract):** after a failed scheduled import the next **incremental** one waits `min(interval, 15 min × 2^consecutiveFailures)`
  (before: the next tick), so `nextRunAt` may be later than the interval alone would say (the weekly full import does not wait); a scheduled import refused with `tracker.credentials_rejected`
  suspends the schedule until an import succeeds or the credentials of the connection are replaced
  ([sync.md](sync.md#after-a-failed-run-of-the-schedule)). No new endpoint and no new error code.

### 2026-11-28: the schedule of the imports and four analytics pages (plan 18, blocks 1 and 2; **not breaking**)

- New `getSyncSchedule` (`GET /projects/{id}/sync-schedule`) and `updateSyncSchedule` (`PUT`, body `{ "autoSyncMode" }`), team leads only.
  `autoSyncMode`: `off`, `hourly`, `every6h`, `daily`. Answer `{ autoSyncMode, nextRunAt, lastSuccessAt, consecutiveFailures }`
  ([sync.md](sync.md#scheduled-imports-plan-18)). Field codes: `autoSyncMode: required | invalid`.
- The journal of a project has a new action, `sync.schedule_changed` (`details { from, to }`), also accepted by the `action` filter of
  `listAuditEntries`. A client that lists the actions exhaustively must add it.
- New `getCalibrationAnalytics`, `getTypeAnalytics` (any member), `getDataCoverageAnalytics` (team lead) and `getSystemVsHumanAnalytics`
  (any member) under `/projects/{projectId}/analytics/`: `calibration`, `by-type`, `data-coverage`, `system-vs-human`
  ([analytics.md](analytics.md#the-analytics-of-plan-18)). `status`: `ok`, `noData`, `hidden`, `insufficientData`; `hiddenReason`:
  `smallGroup`. An empty or withheld page is `200`.
- `getMyAccuracy` has a new field `points[]` (`{ p15Minutes, p50Minutes, p85Minutes, actualEffortMinutes }`), empty while `forecasts.status`
  is not `ok`.
- **Behaviour (not of the contract):** the schedule imports only the projects with a mode other than `off`; before, with
  `Sync:IncrementalEnabled=true`, it imported every fully imported project. A change of a project's settings during an import no longer
  fails the run.
- No new error code.

### 2026-11-28: the user's actions are stored with the forecast (plan 17a; one **change of behaviour**, the rest not breaking)

- **New field `userActions`** in every forecast (create, backlog, get, recalculate, link, unlink, tracker issue), always present, also for a refusal:
  `{ excluded: [ { issueId, reason, note } ], forced: [ issueId ] }`. It is the whole stored state; `analogs[]` shows only a part of it. "My
  estimate" stays `input.userEstimateMinutes`.
- **Change of behaviour of `recalculateForecast`** (same shape of the request, [ADR 0019](adr/0019-user-actions-are-forecast-state.md)):
  - a member **left out** of the body now **keeps the stored value** (before: it counted as empty);
  - `{}` recalculates with the stored state (before: it cancelled every action and the estimate). To cancel everything send
    `{ "excluded": [], "forced": [], "userEstimateMinutes": null }`;
  - a member that is sent replaces the stored one, as before; `[]` and `null` clear a list, `userEstimateMinutes: null` removes the estimate;
  - `note` of an exclusion that is stored already: left out or `null` **keeps** the note (before: removed it), a text replaces it, `""` removes it.
    `reason` is taken as sent;
  - the actions are stored **also when the result is a refusal**;
  - a stored added issue that can no longer count is dropped without an error when `forced` is left out; sent in the request it is
    `forced: not_found` or `completed_after_as_of`, as before;
  - an id in `excluded` that is excluded already stays, even if its issue has left the history (other unknown ids are ignored, as before).

  A client that sends all three members every time (the front end of the project does) sees no difference, except that a `null` note no longer
  erases a stored one.
- In the OpenAPI document the three members of `RecalculateForecastRequest` are no longer listed as `required` (a loosening).
- No new endpoint and no new error code.

### 2026-11-28: the backlog of the tracker and forecasts made from it (plan 17, **not breaking**)

- New `getBacklog` (`GET /projects/{projectId}/backlog?scope=&text=&limit=&offset=`): the open issues, read from the tracker on demand.
  `scope`: `backlog` (default) or `activeSprint`; `text` ≤ 200; `limit` 1..100 (50); `offset` 0..1000. Answer `{ items[], offset, limit, hasMore }`;
  an item is `{ externalKey, title, description, issueType, components, labels, originalEstimateMinutes, status, sprintName, position }`.
- New `createForecastFromBacklog` (`POST /projects/{projectId}/forecasts/from-backlog`, `{ externalKey, confidentInTask? }`): `201` with
  `{ reused: false, forecast }`, or `200` with `reused: true` when the caller already has a forecast linked to that key without an actual time.
- New `createForecastsFromBacklog` (`POST …/forecasts/from-backlog/batch`, `{ externalKeys[] (1..30), confidentInTask? }`): `200` with
  `items[] { externalKey, forecastId, forecastStatus, reused, linked, error { code, errors } }`, one per key in the order sent.
- All three: any member; rate-limit policy `forecast` (a batch counts once); the two `POST`s take at most 16 KB; answers are `no-store`.
- **New enum value** `linkedSource: "backlog"` in forecasts. A client that shows the source must treat an unknown value as a plain link.
- `ProjectDto.capabilities`: new `supportsBacklog`; `supportsSprints` is now `true` for the demo tracker and Jira (it says the tracker can search
  an active sprint; one project may still have none).
- New codes: `issue.not_found_in_tracker` (404), `backlog.sprint_scope_unsupported` (400). `tracker.unsupported` (400) also means "cannot list
  open issues"; `forecast.already_resolved` (409) also answers the creation of a forecast for a done issue. No `422` (as in plans 15 and 16).

### 2026-11-28: the codes of `recomputeSprintPlan` described (documentation only, **not breaking**)

- The OpenAPI description of `recomputeSprintPlan` now names its codes: `404 sprint_plan.not_found`, `409 sprint_plan.no_forecastable_items` (no task of
  the plan can take part any more; the stored plan does not change; the member `excluded` lists why) and `409 common.concurrency_conflict`. The behaviour
  is the same as before.

### 2026-11-28: sprint plans — the sum of several forecasts (plan 16, **not breaking**)

- New endpoints under `/projects/{projectId}/sprint-plans`: `listSprintPlans` (`GET`, paged), `createSprintPlan` (`POST`, `201`), `previewSprintPlan`
  (`POST …/preview`, saves nothing), `getSprintPlan`, `updateSprintPlan` (`PUT`, the complete new state), `recomputeSprintPlan` (`POST …/{planId}/recompute`),
  `deleteSprintPlan` (`204`). Any member; everybody sees and changes **only their own** plans (somebody else's is `404 sprint_plan.not_found`).
- Request: `name` (not in the preview), `capacityMinutes`, `confidence` (0.5, 0.7, **0.85**, 0.95), `iterations` (**10 000**; 2 000..50 000), `forecastIds`
  (1..50, in the order of priority).
- Answer: `result { p15Minutes, p50Minutes, p85Minutes, meanMinutes, pFit, recommendedCount, humanEstimateSumMinutes, itemsWithHumanEstimate,
  pFitPrefix[], items[], excluded[], distribution[] }`; a saved plan also `isStale`. New enum `excluded[].reason`: `refused`, `sampleUnavailable`
  (camelCase, contract C1).
- New codes: `sprint_plan.not_found` (404), `sprint_plan.name_taken` (409), `sprint_plan.no_forecastable_items` (409, with the member `excluded`),
  `sprint_plan.too_many_items` (400), `sprint_plan.invalid_capacity` (400).
- New rate-limit policy `sprintPreview` (`RateLimiting:SprintPreviewPerMinute`, 120) on `previewSprintPlan`; body limit 64 KB on create, update and preview.
- Existing endpoints and fields do not change. A forecast made before this version takes no part in a plan (`sampleUnavailable`) until it is calculated
  again (`recalculateForecast`). **Warning:** that request takes the complete state of the user's actions; sent without `excluded`, `forced` and
  `userEstimateMinutes` it removes the exclusions, the analogs added by hand and "my estimate"
  ([error-codes.md](error-codes.md#recalculating-a-forecast-to-give-it-a-sample)).
- How the sum is made: [forecasting.md](forecasting.md#sum-of-several-forecasts-plan-16), [ADR 0018](adr/0018-sprint-sum-bootstrap.md).

### 2026-11-27: "I am confident in the task" — `confidentInTask` in forecasts (plan 20, **not breaking**)

- `createForecast`: new optional request field `confidentInTask` (boolean, default `false`; `null` is the same as missing). `false` compares the new
  issue with the completed issues **as they were at creation** (what every forecast did until now); `true` compares it with the issues **as they are now**
  in the tracker (variant `final`, [ADR 0017](adr/0017-feature-variants.md)). No condition on the length of the description.
- `ForecastDto` (create, get, recalculate and the other operations that return a forecast): new field `confidentInTask`. Forecasts made before are `false`.
- `recalculateForecast` takes no such field: it keeps the variant of the forecast.
- No new operations, error codes or statuses. Forecasts with `false` give the same numbers as before.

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
