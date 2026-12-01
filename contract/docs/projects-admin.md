# Administration of a project (plan 09)

What a team lead can do to a project through the API, what developers see, how the partial update of the forecast parameters works, and
what deleting a project removes. All paths are under `/api/v1/projects/{projectId}`. Every function below is for **team leads of that
project only**: a developer gets `403 project.team_lead_required`, a user who is not a member gets `404 project.not_found` (the project
is not revealed to them). Error codes are in [error-codes.md](error-codes.md).

| Function | Request | Result |
|---|---|---|
| `listMembers` | `GET /members` | members, team leads first, then by name: `{ userId, displayName, email, role, addedAt }` |
| `addMember` | `POST /members` `{ email, role }` | `201` the member |
| `changeMemberRole` | `PUT /members/{userId}` `{ role }` | `200` the member |
| `removeMember` | `DELETE /members/{userId}` | `204` |
| `getForecastParameters` | `GET /forecast-parameters` | `200` `{ engine, parameters, defaults, bounds, textMode, defaultTextMode, availableTextModes, textIndex }`, flat keys; writes nothing |
| `updateForecastParameters` | `PATCH /forecast-parameters` (partial) | `200` all the parameters, `textMode` included |
| `listAuditEntries` | `GET /audit?page&pageSize&action&from&to` | a page of the journal |
| `deleteProject` | `DELETE /` `{ confirmKey }` (path `/api/v1/projects/{projectId}`) | `204` |

Also for team leads only, described in their own documents: the import and its schedule (`startSync`, `listSyncRuns`, `getSyncSchedule`,
`updateSyncSchedule`; [sync.md](sync.md)), the data quality report (`getDataQuality`), the tracker accounts members have claimed
([privacy.md](privacy.md)) and the analytics of the team ([analytics.md](analytics.md)). The full list with roles is [api.md](api.md).

## What developers see

A developer is a member: they can make forecasts, look at analogs, exclude and add them, and see their own forecasts and profile. They
cannot read the list of members (it carries email addresses), the journal and the data quality report, or change anything
above. `GET /me` and the project itself show a developer no other person's address. No response of these functions names the person who
worked on an issue (no assignee, no account, no person id).

## Members

* Access is given **to a registered, active user by email**; there are no invitations and no confirmation emails (ADR 0010). The address
  is trimmed and lower-cased before the lookup. Unknown or deactivated: `404 member.user_not_found`; already a member:
  `409 member.already_exists`.
* `role` is `developer` or `teamLead` (camelCase, nothing else).
* A project always keeps a team lead: lowering or removing the last one is `409 member.last_team_lead`. A team lead may remove or lower
  themselves when another team lead stays. The same role again is a successful no-op (no journal entry).
* Removing a member does not delete their forecasts: only their author could read them, and the author has lost access. If the user is
  added back, the forecasts are theirs again.

## Complexity mapping (no longer editable)

Plan 14 removed `updateComplexityMapping`: the forecast does not read complexity. The mapping from story points to a level 1..10 is still built
at the first import and stored with the issues (it shows in the data quality report and in an issue's details), but nobody can change it
([open-questions.md](open-questions.md), row 25). Old `complexity_mapping.changed` entries of a journal stay visible.

## Forecast parameters (read)

`GET /forecast-parameters` is what a settings screen needs before it offers a change. Team leads only, like the update (`403
project.team_lead_required` for a developer, `404 project.not_found` for anybody else). It **only reads**: no row is changed, no version
moves, nothing goes to the journal. Every map below is keyed by the same **flat** keys, in the order of the parameters (the numeric
parameters and `seed`; [forecasting.md](forecasting.md#parameters-docsdatabasemd-431)).

| Field | What it is |
|---|---|
| `engine` | the forecast engine in use (the same as `GET /meta`) |
| `parameters` | the current numeric values of the project (`seed` included); `textMode` is separate |
| `defaults` | the values a new project starts with (the same as `forecastParameterDefaults` of `GET /meta`) |
| `bounds` | per key, the limits `PATCH` enforces: `{ min, max, minExclusive, maxExclusive, mustBeLessThan }` |
| `textMode`, `defaultTextMode` | how the text of issues is compared: `words` or `claude` (plan 14) |
| `availableTextModes` | `["words"]`, plus `"claude"` when the server has a key for the concept service |
| `textIndex` | `{ mode, extracted, eligible }` (read only): how many of the usable issues have their concepts extracted |

`min` and `max` are the ends of the interval; `minExclusive` / `maxExclusive` say that the end itself is refused (`riskMediumFrom`, `riskHighFrom`).
`mustBeLessThan` names another key the value must stay **below** (`riskMediumFrom` below `riskHighFrom`; error `must_be_less_than_high`). The rule
that `alphaText`, `alphaLabels` and `alphaArea` must add up to 1 (within 1e-6) is not a bound of one key (`alphaText: must_sum_to_one`).

**One source.** The bounds are not copied into the API: `ForecastParameters.Validate()` checks the values with the same table
(`ForecastParameterRules` in the domain) that `GET` describes, so a bound can only change in one place. Tests send values on both sides of
every bound of the answer through `PATCH`.

## Forecast parameters (merge)

`PATCH /forecast-parameters` takes only the keys to change; absent keys stay as they are; no key may be `null`. `textMode` is exactly `words` or
`claude` (`claude` needs a key on the server, else `400 project.text_mode_unavailable`; switching to it starts the extraction of the concepts of the
history in the background). The body is a JSON object; an empty object or no body is a no-op.

* Every problem of the body is returned at once, with the key as the field: `unknown` (not a parameter), `invalid` (wrong type),
  `out_of_range` (outside the bounds of docs/DATABASE.md 4.3.1), `must_be_less_than_high` (`riskMediumFrom`),
  `must_sum_to_one` (`alphaText`). The cross-field rules are checked against the stored values of the keys that are not in the
  body. Nothing is applied unless the whole body is valid.
* No change: `200`, no version, no journal entry. A change raises `index_version` (the history cache of the project is dropped) and is
  journaled as `changes: [{ key, from, to }]`, only the keys that really changed (`textMode` as its name).
* **Forecasts already made keep the parameters they were made with** (every forecast stores a snapshot, plan 07); recalculating one uses
  its own snapshot. Only forecasts made later use the new values.
* Every key is read by the cluster engine except `kMinGroup` (the privacy threshold of the analytics); see [forecasting.md](forecasting.md).

## Journal

`GET /audit` shows the **administrative actions of the project**, newest first (`at DESC, id DESC`): `project.created`,
`project.deleted`, `complexity_mapping.changed` (old entries only), `parameters.changed`, `member.added`,
`member.role_changed`, `member.removed`, `sync.requested`, `sync.schedule_changed`. Entries about forecasts and analogs (`prediction.*`,
`analog.*`, `forecast.*`), sprint plans (`sprint_plan.*`), connections (`connection.*`) and linking tracker accounts (`tracker_link.*`) are
**never returned**, not even to a team lead: they describe what individual people did. The white
list is applied in the database query. `action` must be one of the visible ones (`400 action: invalid` otherwise, also for the private
ones); `from` is inclusive and `to` exclusive (ISO-8601 UTC). `actor` is `{ userId, displayName }`, or `null` when the user no longer
exists. `details` holds codes, ids and counts, never an address, a secret, a rule of the complexity mapping or the text of an issue. The log
is append-only (a database trigger) and outlives users and projects.

## Deleting a project

`DELETE /api/v1/projects/{projectId}` with `{ "confirmKey": "DEMO" }`: the tracker key of the project, any case (`400 confirmKey: mismatch`
otherwise). **It cannot be undone.**

* A project with a queued or running import is refused (`409 sync.already_running`); wait for the run to end. A run that has been active
  longer than `Sync:StaleRunMinutes` counts as dead and does not block.
* One transaction deletes, table by table: `issue` (the database cascades to `issue_features` and `issue_features_final`), `sprint_plan`
  (cascades to `sprint_plan_item`), `prediction` (cascades to `prediction_analog`), `sync_run`, `project_member`, `project`. The foreign key
  from `prediction_analog` to `issue` is deferred (docs/DATABASE.md 4.12), so a row that still points at a parent deleted a moment ago is
  harmless until the commit.
  A test reads the foreign-key graph from the schema and fails when a table appears that refers to the project (or to an issue or a
  prediction) and is not in this list. (Before plan 13 the list also had the statuses and their intervals; they no longer exist.)
* **Known limitation: no lock against a concurrent start of an import.** Deleting a project and starting an import (`POST /sync`, a
  recompute queued by the system, a scheduled run) at the same moment are not serialized: the project is not locked, and the
  transactions run under `READ COMMITTED`. The check for an active run and the deletion are not one atomic step. If a run is queued
  after the check, either its insert fails on the foreign key to the deleted project, or (its row deleted with the others before the job
  starts) the job logs "run missing" and ends. A run that is already executing when the deletion commits is not covered by a test; its
  next write fails on the foreign keys. This is accepted for a closed deployment (decision of the author); wait for the running import to end
  before deleting.
* `tracker_connection` and `tracker_person` stay: they belong to the connection, which may serve other projects. Afterwards the
  connection can be deleted (`connection.in_use` no longer applies); its people go with it.
* The journal gets `project.deleted` (`externalKey`, number of issues deleted) in the same transaction and keeps the whole history of the
  project (`audit_log.project_id` has no foreign key). Nobody can read it through the API afterwards: the memberships are gone.
