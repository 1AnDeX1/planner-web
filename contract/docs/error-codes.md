# Error codes

Every error response is `application/problem+json` (RFC 9457) with the extensions `code`, `traceId` and, for validation,
`errors`. The client translates the `code` into text; the API never returns user-facing messages.

Codes are stable and have the form `<area>.<reason>` (snake_case). Add every new code here in the same change that introduces it.

| Code | Type | HTTP | When |
|---|---|---|---|
| `validation.failed` | Validation | 400 | A command or query failed validation, or the request body could not be bound. `errors` maps camelCase field names to arrays of field error codes (see below), for example `{ "password": ["password_too_short"] }`. |
| `unexpected` | Unexpected | 500 | An unhandled exception. The body carries no details or stack trace; use `traceId` to find the log entry. |
| `auth.registration_disabled` | Forbidden | 403 | `POST /auth/register` while `Auth:AllowRegistration` is false (the production default). |
| `auth.email_taken` | Conflict | 409 | `POST /auth/register` with an email that is already registered (compared case-insensitively). |
| `auth.invalid_credentials` | Unauthorized | 401 | `POST /auth/login`: unknown email, wrong password and a deactivated account all give this same code, so the response does not reveal which. |
| `auth.locked_out` | Forbidden | 403 | `POST /auth/login`: five failed attempts locked the account for 15 minutes; even the right password is refused until then. |
| `auth.invalid_refresh_token` | Unauthorized | 401 | `POST /auth/refresh`: the cookie is missing, unknown, expired, revoked or was already used. The refresh cookie is cleared in the response. |
| `auth.unauthorized` | Unauthorized | 401 | The request needs a signed-in user and the access token is missing, malformed, forged, expired or belongs to a user who no longer exists or is deactivated. The client should try `POST /auth/refresh` once. |
| `auth.forbidden` | Forbidden | 403 | The authentication layer refused the request (reserved: authorization decisions inside use cases use `project.*` codes). |
| `project.not_found` | NotFound | 404 | The project does not exist **or the caller is not a member** (deliberately indistinguishable). |
| `project.team_lead_required` | Forbidden | 403 | The caller is a member but the action needs the `teamLead` role. |
| `connection.not_found` | NotFound | 404 | The connection does not exist **or belongs to someone else** (deliberately indistinguishable); connections are private to their owner. |
| `connection.duplicate` | Conflict | 409 | `POST /connections`: the caller already has a connection of that tracker type to the same address (compared after normalizing the address). |
| `connection.in_use` | Conflict | 409 | `DELETE /connections/{id}`: at least one project is linked through the connection. |
| `project.already_exists` | Conflict | 409 | `POST /projects`: a project with that tracker key is already linked through this connection. |
| `tracker.credentials_rejected` | Validation | 400 | The tracker answered 401: the credentials are wrong or expired. Returned by `POST /connections`, `PUT /connections/{id}/credentials` and the calls that reach the tracker. For `POST /connections/{id}/test` it is the `errorCode` of the body, not an error. |
| `tracker.permission_denied` | Validation | 400 | The tracker answered 403: the account may not read what Planner needs, or, when an issue is created (`POST .../tracker-issue`), may not create issues in that project (Jira: the permission *Create issues* of the connection's account, or a token without the write scope for issues; also when Jira offers that account no issue type at all). Nothing was created ([ADR 0016](adr/0016-writing-to-the-tracker.md)). |
| `tracker.not_found` | NotFound | 404 | The tracker has no such resource (for example a project key). |
| `tracker.rate_limited` | ExternalService | 502 | The tracker answered 429; try again later. |
| `tracker.unavailable` | ExternalService | 502 | The tracker did not answer (5xx, timeout, network) or no adapter for the connection's tracker is registered. |
| `tracker.bad_response` | ExternalService | 502 | The tracker answered with something that cannot be used. |
| `tracker.issue_creation_disabled` | Forbidden | 403 | `POST /projects/{id}/forecasts/{forecastId}/tracker-issue`: the owner of the project's connection has not allowed the creation of issues (`PUT /connections/{id}/settings`). A rule of Planner, not an answer of the tracker. |
| `tracker.unsupported` | Validation | 400 | The tracker of the connection cannot create issues: creating one, or `PUT /connections/{id}/settings` with `allowIssueCreation: true`. (A 400, not a 422: Planner has no such status, [ADR 0016](adr/0016-writing-to-the-tracker.md).) |
| `tracker.issue_type_not_found` | Validation | 400 | Creating an issue: the project of the tracker has no issue type of that name (sub-task types are not offered). The member `availableIssueTypes` lists the names; send one as `issueTypeName`. |
| `tracker.validation_failed` | Validation | 400 | Creating an issue: the tracker refused it (a required field, a value it does not take); nothing was created. The member `trackerMessages` holds what the tracker said, cleaned and shortened (at most 10 texts of 300 characters; it may be empty). The texts are the tracker's, in its language, and are for showing only. |
| `tracker.request_not_sent` | ExternalService | 502 | Creating an issue: the creating request **never left Planner**. Either what has to be read first (the issue types and components of the project) got no usable answer (5xx, timeout, network, an unreadable answer), or no free slot among the requests to that tracker came in time (`Trackers:Jira:MaxConcurrentRequests`, waited at most `RequestTimeoutSeconds`). Nothing was created; asking again is safe. Other failures of those reads keep their own codes (`credentials_rejected`, `permission_denied`, `not_found`, `rate_limited`). |
| `connection.credentials_unreadable` | Conflict | 409 | The stored credentials of a tracker connection cannot be decrypted: the Data Protection keys that encrypted them are gone (a lost `/keys` volume, a restore without the key ring). Returned by the calls that need the tracker (`GET /connections/{id}/projects`, `POST /projects`, the tracker calls of forecasts and links); for `POST /connections/{id}/test` it is the `errorCode` of the body (`ok: false`, nothing recorded); an import ends `failed` with it. **The owner sends the credentials again** (`PUT /connections/{id}/credentials`); nothing else is lost ([operations.md](operations.md)). |
| `project.text_mode_unavailable` | Validation | 400 | `PATCH /projects/{id}/forecast-parameters` with `textMode: "claude"` while the server has no key for the concept service (`Anthropic__ApiKey`): the mode cannot work, so it is not switched on. The field error is `textMode: ["unavailable"]`. Going back to `words` is always possible. |
| `rate.limited` | (middleware) | 429 | A rate limit was exceeded (see [operations.md](operations.md)). The `Retry-After` header says in how many seconds to try again. Not a use-case error: it is answered before any use case runs. |
| `request.too_large` | (middleware) | 413 | The request body is larger than the endpoint accepts (1024 KB; 256 KB for creating and recalculating a forecast and for creating an issue from one). Answered before the body is read. |
| `common.concurrency_conflict` | Conflict | 409 | Someone else changed the same project or connection after it was read; reload and retry. |
| `sync.already_running` | Conflict | 409 | `POST /projects/{id}/sync`: the project already has a queued or running run (also returned when two requests race for the single active slot; the database enforces it). |
| `sync.unexpected` | (state of a run) | — | The `errorCode` of a run that failed for a reason that is not a tracker error: an unexpected exception, or a job that could not be queued. Seen in `GET /projects/{id}/sync-runs`, never as an HTTP error. |
| `stale` | (state of a run) | — | The `errorCode` of a run that was still `running` after `Sync:StaleRunMinutes` (its process is presumed dead); set when the next run is requested. |
| `forecast.not_found` | NotFound | 404 | The forecast does not exist **or was made by someone else** (deliberately indistinguishable). A forecast is private to its author: not even a team lead of the project can read or change it. |
| `forecast.concurrent_update` | Conflict | 409 | `POST /projects/{id}/forecasts/{forecastId}/recalculate`: the same forecast was recalculated by another request after this one read it; reload it and send the actions again. |
| `forecast.refused` | Conflict | 409 | Creating an issue from a forecast that is a refusal (`status: abstained`): there is no range to compare with. |
| `forecast.already_linked` | Conflict | 409 | Creating an issue from a forecast that is linked already. Unlink first if the link is wrong. |
| `forecast.creation_in_progress` | Conflict | 409 | Creating an issue while a creation for the same forecast is still running (a double click). This request did not reach the tracker. Wait for the first answer and read the forecast; ask again only if it is still not linked, and after an unclear outcome of the first (`tracker.unavailable`, `tracker.bad_response`, `forecast.issue_created_not_linked`) look in the tracker before that. |
| `forecast.issue_created_not_linked` | Conflict | 409 | Creating an issue: **it was created** (the member `issueKey`) and the forecast could not be linked to it (the save failed, or the forecast was linked or changed meanwhile). Link it by hand (`PUT .../link`); do **not** create it again. |
| `forecast.already_resolved` | Conflict | 409 | `PUT` or `DELETE /projects/{id}/forecasts/{forecastId}/link`: the forecast already has the actual time of its issue (`actual`), so it can no longer be linked to another issue or unlinked. |
| `tracker_link.account_taken` | Conflict | 409 | `PUT /me/tracker-links/{projectId}`: another user has already confirmed that tracker account. A team lead can free it (`DELETE /projects/{id}/tracker-links/{userId}`). |
| `issue.not_found` | NotFound | 404 | `GET /projects/{id}/issues/{issueId}`: the issue does not exist, belongs to another project, or is not usable as an analog (not eligible, or deleted in the tracker). |
| `member.user_not_found` | NotFound | 404 | `POST /projects/{id}/members`: no active user is registered with that email address. It tells a team lead whether an address is registered (a known trade-off of access without invitations, see [ADR 0010](adr/0010-access-without-invitations.md)). |
| `member.already_exists` | Conflict | 409 | `POST /projects/{id}/members`: the user is already a member of the project (change the role with `PUT` instead). |
| `member.not_found` | NotFound | 404 | `PUT` or `DELETE /projects/{id}/members/{userId}`: the user is not a member of the project. |
| `member.last_team_lead` | Conflict | 409 | `PUT` or `DELETE /projects/{id}/members/{userId}`: the change would leave the project without a team lead (lowering or removing the last one). Make someone else a team lead first. |

## Error type to HTTP status

| `ErrorType` | HTTP |
|---|---|
| `Validation` | 400 |
| `Unauthorized` | 401 |
| `Forbidden` | 403 |
| `NotFound` | 404 |
| `Conflict` | 409 |
| `ExternalService` | 502 |
| `Unexpected` | 500 |

Some problems carry members besides `code`, `traceId` and `errors`; clients ignore the ones they do not know:

| Member | Type | With |
|---|---|---|
| `trackerMessages` | array of strings | `tracker.validation_failed` |
| `availableIssueTypes` | array of strings | `tracker.issue_type_not_found` |
| `issueKey` | string | `forecast.issue_created_not_linked` |

After `502 tracker.unavailable` or `tracker.bad_response` of **creating an issue**, the issue may exist all the same: look in the tracker
before trying again. They come from the creating request itself; a failure before it is `tracker.request_not_sent` (nothing was created).

Two answers do not come from a use case but from the pipeline in front of them and have no `ErrorType`: `429 rate.limited` and
`413 request.too_large` (above).

`ExternalService` is a failure of a system Planner calls (the trackers). A 401 or 403 is never produced by a tracker failure: it would
make the client end the user's session (see [ADR 0006](adr/0006-tracker-port.md)).

## Field error codes (values inside `errors`)

| Code | Meaning |
|---|---|
| `required` | The field is missing, null or empty (for a forecast: `title` and `issueType`). |
| `too_long` | The value exceeds the maximum length (email 254, password 128, display name 100; forecast `title` 300, `description` 20 000, `issueType` 100; `note` of an excluded analog 500; search `q` 100). |
| `invalid_format` | The value is not of the expected form (for example not an email address, or a value of the wrong JSON type). |
| `password_too_short` | The password has fewer than 10 characters. |
| `out_of_range` | A number is outside its allowed range (for example `pageSize` above 100; forecast `userEstimateMinutes` 1..600 000; search `limit` 1..20). |
| `not_available` | `trackerType`: no adapter for that tracker is available in this deployment (Azure DevOps, the demo tracker when disabled). |
| `must_be_https` | `baseUrl`: a Jira address must use `https`. |
| `host_not_allowed` | `baseUrl`: the host is not under an allowed suffix (`Trackers:Jira:AllowedHostSuffixes`). |
| `unsupported_auth_mode` | `authMode`: not usable with that tracker (only `apiToken` is implemented; `none` is for the demo tracker). |
| `invalid` | `kind` of `POST /projects/{id}/sync`: not `full`, `incremental` or `recompute`. In a recalculation: an exclusion `reason` that is not `otherTechnology`, `anomaly`, `tooOld` or `other` (camelCase only: `other_technology` is rejected), (the field is `excluded`). `role` of a member: not `developer` or `teamLead` (camelCase only). `rules` of the complexity mapping: a range whose `from` is above its `to`, or a rule with a missing part. A forecast parameter (the field is its key, for example `nMin` or `textMode`) whose value has the wrong type (not a whole number where one is expected, `null`, a `textMode` that is not exactly `words` or `claude`). `action` of `GET /projects/{id}/audit`: not one of the actions the journal shows. |
| `full_required` | `kind` of `POST /projects/{id}/sync`: an incremental import needs a completed full import first. |
| `not_applicable` | `credentials`: the connection has no credentials to replace. |
| `not_found` | `externalProjectId`: the tracker has no project with that id. `forced` of a recalculation: the issue is not in the usable history of the project. |
| `overlap` | `rules` of the complexity mapping: two ranges share a story-point value (the ends are included). |
| `too_many` | A list has more items than allowed (`components`, `labels`: 20; `excluded`, `forced`: 200; `rules` of the complexity mapping: 50). |
| `item_too_long` | `components`, `labels`: an item is longer than 100 characters. |
| `duplicate` | `excluded`, `forced`: the same issue appears twice in one request. |
| `too_short` | `q` of `GET /projects/{id}/issues/search` has fewer than 2 characters. |
| `completed_after_as_of` | `forced`: the issue was completed at or after the moment of the forecast (`asOf`); a forecast never looks at the future. |
| `unknown` | `PATCH /projects/{id}/forecast-parameters`: the key is not a forecast parameter (the field is the key as sent). Keys are case-sensitive camelCase; the keys of the earlier engine (`k`, `tauDays`, `omega`, …) are unknown. |
| `must_be_less_than_high` | `riskMediumFrom`: not below `riskHighFrom`. Reported on `riskMediumFrom`, also when only the high one was in the request. |
| `must_sum_to_one` | `alphaText`: the three weights `alphaText`, `alphaLabels`, `alphaArea` do not add up to 1 (within 1e-6; the stored ones count for what the request does not change). Reported on `alphaText` once the weights are individually valid. |
| `mismatch` | `confirmKey` of `DELETE /projects/{id}`: not the tracker key of the project (case does not matter). |

Validators set them with `.WithErrorCode(...)`.
Codes the domain reports for later plans (`invalid`) are listed here when an endpoint first returns them.

Fields of the administration endpoints (plan 09), see [projects-admin.md](projects-admin.md): `email` (`required`, `invalid_format`, `too_long` ≤ 254)
and `role` (`required`, `invalid`) of the members; `rules` of the complexity mapping (`required` for a missing or empty list, `too_many`,
`invalid`, `out_of_range` for a level outside 1..10 or a negative `from`, `overlap`; the codes are all reported on the field `rules`, not on
the rule); the key of a forecast parameter (`unknown`, `invalid`, `out_of_range`, `must_be_less_than_high`, `must_sum_to_one`; all the
problems of one request come together); `action`, `page`, `pageSize` of the journal; `confirmKey` (`required`, `mismatch`) of the deletion.

Fields of the forecast endpoints (plan 07) that carry field errors: `title`, `description`, `issueType`, `components`, `labels`,
`userEstimateMinutes` (creating and recalculating a forecast), `excluded`, `forced` (recalculating), `q` and
`limit` (searching issues). A refusal to forecast (`noHistory`, `noSimilar`, `tooFewIssues`, `spreadTooLarge`) is **not** an error: it is a `200`/`201`
answer with `status: "abstained"`.

Fields of the feedback and analytics endpoints (plan 10), see [analytics.md](analytics.md) and [privacy.md](privacy.md):

| Field | Codes |
|---|---|
| `issueKey` (`PUT /projects/{id}/forecasts/{forecastId}/link`) | `required`; `invalid_format` (not `PREFIX-number`: a letter, then letters, digits or underscores, a dash and digits; at most 100 characters); `wrong_project` (the prefix is not the key of the project); `not_found` (the tracker has no such issue). A tracker that cannot answer is not a field error: it is `tracker.*` and nothing is saved. |
| `externalAccountId` (`PUT /me/tracker-links/{projectId}`) | `required`, `too_long` (> 200); `bot_account` (the account is a bot or automation). |
| `q` (`GET /me/tracker-links/{projectId}/candidates`) | `required`, `too_short` (< 2 characters), `too_long` (> 100). |
| `projectId` (`GET /me/accuracy`) | `required`. |
| `months` (`GET /projects/{id}/trust`) | `out_of_range` (not 1..24). |
| `groupBy` (`GET /projects/{id}/analytics/estimation`) | `required`, `invalid` (not `type` or `component`). |

The tracker failures of linking a forecast and of searching people are the ones of every tracker call (`tracker.*` above); they never become
401 or 403.

Fields of plan 15:

| Field | Codes |
|---|---|
| `allowIssueCreation` (`PUT /connections/{id}/settings`) | `required`. |
| `summary` (creating an issue) | `required` (sent but blank), `too_long` (> 255 after line breaks became spaces; also when it was left out and the title of the forecast is longer: send a summary, nothing is cut). |
| `description` (creating an issue) | `too_long` (> 32 000). |
| `issueTypeName` (creating an issue) | `required` (sent but blank), `too_long` (> 100). |
