# Trackers

Planner reads task history from an issue tracker. Everything that is specific to one tracker lives in its own project,
`Planner.Infrastructure.Trackers.<Name>`; `Domain`, `Application` and `WebApi` know only the port described here
(design decisions: [ADR 0006](adr/0006-tracker-port.md)).

| Adapter | Project | Status |
|---|---|---|
| Demo tracker (`fake`) | `Planner.Infrastructure.Trackers.Fake` | projects (plan 03); completed issues (plan 05, reworked by plan 13, [fake-dataset.md](fake-dataset.md)) |
| Jira Cloud (`jira`) | `Planner.Infrastructure.Trackers.Jira` | all methods of the port, read only, API token (plan 08, [below](#jira-plan-08), [jira-smoke.md](jira-smoke.md)); **not yet run against a live site** |
| Azure DevOps (`azureDevOps`) | — | later (L4); `GET /meta` reports it as `available: false` |

## The port

`ITrackerAdapter` (`Planner.Application/Abstractions/Trackers`):

```csharp
TrackerType Type { get; }
TrackerCapabilities Capabilities { get; }
Task<Result<ConnectionCheck>>               TestConnectionAsync(ConnectionInfo c, CancellationToken ct);
Task<Result<IReadOnlyList<TrackerProject>>> ListProjectsAsync(ConnectionInfo c, CancellationToken ct);
Task<Result<TrackerIdPage>>                 ListCompletedIssueIdsAsync(ConnectionInfo c, string projectKey,
                                                DateTimeOffset? updatedSince, string? pageToken, CancellationToken ct);
Task<Result<IReadOnlyList<TrackerIssue>>>   GetIssuesWithHistoryAsync(ConnectionInfo c, string projectKey,
                                                IReadOnlyList<string> externalIds, CancellationToken ct);
Task<Result<TrackerIssue?>>                 GetIssueByKeyAsync(ConnectionInfo c, string projectKey, string issueKey, CancellationToken ct);
Task<Result<IReadOnlyList<TrackerPersonHit>>> FindPersonsAsync(ConnectionInfo c, string query, CancellationToken ct);
Uri BuildIssueUrl(ConnectionInfo c, string projectKey, string issueKey);
```

### Reading issues

There is no method that lists statuses: since plan 13 ([ADR 0014](adr/0014-target-time-from-worklog.md)) Planner does not follow statuses, and the only
thing it asks of a tracker about progress is the done flag.

- `ListCompletedIssueIdsAsync` returns the ids of the issues that are **done** (for Jira the status category `done`) and whose `UpdatedAt` is not before
  `updatedSince` (when given), in the stable order `(UpdatedAt, ExternalId)` (ids compared as ordinal strings). A page holds at most
  `Capabilities.MaxPageSize` ids; `TrackerIdPage.NextPageToken` is opaque to the caller and `null` on the last page. An unknown project is `tracker.not_found`.
- `GetIssuesWithHistoryAsync` returns only the issues that exist (a missing id is skipped), in no particular order, completed and not completed alike
  (the import asks for open ones to notice a reopening). Any number of ids is accepted; the adapter splits them into batches itself.

`TrackerIssue` (`Application/Abstractions/Trackers/Models`) is the normalized issue: current fields (`Summary`, `Components`, `Labels` ...), `IsDone` and
`CompletedAt` (the tracker's own completion date: the resolution date, else the date the status category became done, **never the last update**;
a date earlier than `CreatedAt` is not given and `CompletionBeforeCreated` says so), the **two fields about time**, `OriginalEstimateMinutes` and
`TimeSpentMinutes` (the *total* logged time, nothing by author), the creation `Snapshot` with its `SnapshotQuality`, `InitialAssigneeId`,
`InitialStoryPoints` (`null` when the history cannot be read: the current value is never taken for it), the accounts of bots (`BotAccountIds`) and the
history of the followed fields as `Changes`. There are no statuses in the model and no entry of a worklog. The rules of `Changes` (checked by the
contract tests, relied on by the import):

- Chronological order (ascending `At`, UTC); nothing before `CreatedAt`.
- `Field` is a normalized name (`TrackerFields`): `assignee`, `storyPoints`, `summary`, `description`, `labels`, `components`, `issueType`.
  `FieldId` is the tracker's raw id of the field (the same as `Field` for `fake`). Changes of a status, a priority or a resolution are not reported.
- `assignee`: `ToId` is an account id, or `null` for "unassigned"; `storyPoints`: `To` is a number in the invariant culture, or `null`.
- List fields (`labels`, `components`): `From`/`To` hold the values separated by commas (used by an adapter to rebuild the creation snapshot).
- No names or emails of people: only `AuthorId` / `ToId` (opaque account ids).

Rules for every adapter:

- **Read only.** The port has no method that writes to a tracker, and an adapter must not add one. For Jira only read scopes are requested.
- **Failures are results.** Expected problems come back as `Result` errors with the codes below; only unexpected ones throw.
  Cancellation (`OperationCanceledException`) is not turned into a result.
- **No secrets in logs.** `ConnectionInfo` and the credentials override `ToString()`; do not log the credentials, the `Authorization`
  header or a response body that may contain personal data.
- **No people.** `ConnectionCheck` and the other models carry no names or emails.
- **Capabilities tell the truth.** `SupportsSprints` and `SupportsLinks` are `true` only when the port has the matching methods
  (not yet, so both are `false`).

### One issue by key, and people (plan 10)

- `GetIssueByKeyAsync` returns one issue of the project with its history by its key, in any state (open or completed). The case of the key
  does not matter. `Ok(null)` means the project has no such issue; an unknown project is `tracker.not_found`. Linking a forecast to an issue
  that the import has not seen yet uses it.
- `FindPersonsAsync` returns people (`TrackerPersonHit(ExternalAccountId, DisplayName, IsBot)`) whose name or account id contains the text
  (case-insensitive), at most 20, in a stable order; a text shorter than 2 characters finds nobody. It exists so that a user can pick their own
  account once. **The names are for showing only: they are never stored and never logged** (an adapter must not log what it receives, either).
  The hit has no other field, on purpose (a test pins it): no e-mail address, no avatar, nothing that identifies a person outside the tracker.
- Both follow the failure codes below, and the scenario hosts of the demo tracker apply to them as to every call.

**Jira implements both** (plan 08, [below](#jira-plan-08)). The contract tests (`TrackerAdapterContractTests`) cover both methods: a test
class only has to supply `KnownIssueKey`, `KnownPersonQuery`, `KnownPersonAccountId` and, if it can, `KnownBot`.

### Failure codes

| Tracker answered | Code | `ErrorType` | HTTP of Planner |
|---|---|---|---|
| 401 | `tracker.credentials_rejected` | Validation | 400 |
| 403 | `tracker.permission_denied` | Validation | 400 |
| 404 | `tracker.not_found` | NotFound | 404 |
| 429 | `tracker.rate_limited` | ExternalService | 502 |
| 5xx, timeout, network error | `tracker.unavailable` | ExternalService | 502 |
| unusable response | `tracker.bad_response` | ExternalService | 502 |

A failure of the tracker is **never** mapped to 401 or 403 of Planner: the client would take it for the end of its own session and
try to refresh it. `TrackerErrors` has a factory for each code.

### Extending the port

A method is added to `ITrackerAdapter` by the plan that needs it, **together with its implementation in every existing adapter and a
contract test**. Adapters never throw `NotImplementedException`.

## Adding a new tracker

1. Create `Planner.Infrastructure.Trackers.<Name>` referencing only `Planner.Application` and `Planner.Domain`, and implement
   `ITrackerAdapter` in it.
2. Register the adapter in the composition root (`Planner.WebApi/Extensions/TrackerAdapterExtensions.cs`) with a small
   `Add<Name>Tracker()` extension, switched by configuration where it should be optional. `TrackerAdapterFactory` collects every
   registered adapter; at most one per `TrackerType`.
3. Set `Capabilities` honestly (see above).
4. Add a subclass of `TrackerAdapterContractTests` (`tests/Planner.Infrastructure.Trackers.Contract.Tests`) that supplies the adapter, a
   valid connection, the failure scenarios, a known project (with more than one page of completed issues) and the id of one of its open issues;
   the inherited tests must pass unchanged. Adapters of real trackers are tested against
   recorded responses (WireMock.Net), never against the live service.
5. Add the type to `ConnectionUrlPolicy` if it needs address restrictions.

Changes in `Domain`, `Application` or `WebApi` are **not** needed for a new tracker; `Planner.Architecture.Tests` fails if tracker-specific
types leak into them.

## Connection addresses

The server calls the address of a connection with the user's stored credentials, so `ConnectionUrlPolicy` restricts it (SSRF):
an absolute `http(s)` URL without user info, query or fragment; for Jira only `https` and only a host that ends with one of
`Trackers:Jira:AllowedHostSuffixes` (default `.atlassian.net`; the suffix must be longer than the bare domain); the demo tracker
only while `Trackers:EnableFake` is `true`; Azure DevOps is not available. Violations are field errors on `baseUrl`
(`invalid_format`, `must_be_https`, `host_not_allowed`) or `trackerType` (`not_available`).

## Jira (plan 08)

`Planner.Infrastructure.Trackers.Jira` reads **Jira Cloud** over REST API v3 with an API token (`Authorization: Basic base64("email:token")`).
It references only Application and Domain, offers nothing that writes and asks Jira for nothing but reads: `GET` requests and three `POST`s
(`search/jql`, `issue/bulkfetch`, `changelog/bulkfetch`). The decisions are in [ADR 0009](adr/0009-jira-adapter.md); what has still to be checked
against a live site, and where the adapter differs from the plan, is in [jira-smoke.md](jira-smoke.md). `Capabilities`: no native creation
snapshot, bulk history, no sprints or links, pages of 100.

| Method of the port | What the adapter does |
|---|---|
| `TestConnectionAsync` | `GET /myself` (authentication; of the answer only the time zone is kept, in memory), `GET /serverInfo` (`serverTitle` is the site name), `GET {site}/_edge/tenant_info` (unauthenticated, the `cloudId`; **not** in the public API reference, a failure only leaves the id empty) |
| `ListProjectsAsync` | `GET /project/search?startAt=&maxResults=50` until `isLast` or an empty page |
| `ListCompletedIssueIdsAsync` | `POST /search/jql` with `project = "KEY" AND statusCategory = Done [AND updated >= "…"] ORDER BY updated ASC, key ASC`; the token of Jira is the page token; at most 100 per page |
| `GetIssuesWithHistoryAsync` | `POST /issue/bulkfetch` in batches of `IssueBatchSize`, then `POST /changelog/bulkfetch` (never `expand=changelog`), the mapping of 8.5–8.8 of the plan |
| `GetIssueByKeyAsync` | the same with `issueIdsOrKeys: [key]`; a key that now belongs to another project is `Ok(null)` |
| `FindPersonsAsync` | `GET /user/search?query=`: active users, `accountType == "app"` is a bot, at most 20 by name; neither the query nor the answer is logged |
| `BuildIssueUrl` | `{BaseUrl}/browse/{key}` |

An unknown project is `tracker.not_found` in the three methods that take a project (`GET /project/{key}` is asked first: a search of a
project that does not exist is only a JQL error). The mapping of failures is the table above plus: `403` with the header
`X-Seraph-LoginReason: AUTHENTICATION_DENIED` is `credentials_rejected`; `408` and every `5xx` are `unavailable`; any other status is `bad_response`.
An error never carries the body of the answer.

**What is read and what is not (plan 13).** The current state of an issue comes from `bulkfetch`, with the two fields about time, `timespent`
(the total logged time in seconds, turned into minutes: half away from zero, 29 s is 0 and 30 s is 1) and `timeoriginalestimate`, and the two dates
of completion, `resolutiondate` and `statuscategorychangedate` (the date is the first of them that is not earlier than the creation; `updated` is never
used). The status itself is read only for its category (`done` or not). **No worklog is read**: no `/worklog` path and no `worklog` or `aggregate*` field
is ever requested (a worklog entry names the person who logged it; an architecture test checks the source of the adapter). The history comes from
`changelog/bulkfetch` for six fields (`assignee`, `summary`, `description`, `labels`, `components`, `issuetype`) and the Story Points field, found on
the site by its name `Story point estimate` or `Story Points`, or given as `Trackers:Jira:StoryPointsFieldId`. Of the people fields only `assignee`
is requested, and only its `accountId` and `accountType` are read (the type only to tell a bot, `app`, from a person: a flag, not stored; the assignee since creation of an issue that has no assignee change in its history, because Jira does not log
an assignment made at creation; with assignee changes the first one's `from` is the initial assignee and the field is ignored: D11 in
[jira-smoke.md](jira-smoke.md)); `creator` and `reporter` are not requested. The display name and e-mail address of an author or an assignee, and the names Jira writes into
an assignee change, are never read. Persons exist in the model only as account ids. The state of an issue at its creation is rebuilt backwards from the current one and checked forwards
(`SnapshotQuality`: `Reliable` without edits, `Reconstructed` when the check agrees, `Inconsistent` when the history contradicts the issue, `Unknown`
when the history cannot be read); the description is never part of the check. Story points at creation are rebuilt from the changes of the field
the same way; when the history cannot be read the adapter gives none (`InitialStoryPoints = null`) rather than the current value.

**Resilience.** One named `HttpClient` with a retry (4 attempts at most) for `429`, `502`, `503`, `504` and network failures, a timeout per attempt
(`RequestTimeoutSeconds`), the pause `Retry-After` names (at most 60 s) else 0.5 s, 1 s, 2 s with jitter (30 s at most), and at most
`MaxConcurrentRequests` requests at once per host. The log has the method, the path without its query, the status, the duration and the
rate-limit headers; never a secret, a body or a text of an issue.

**Difference from the demo tracker.** Jira's `ORDER BY updated ASC, key ASC` equals the contract order `(UpdatedAt, ExternalId)` except for
issues updated at the very same moment (Jira then orders by key, the contract compares the ids as text). The adapter makes the order exact
inside one page; across a page boundary it is Jira's. The import does not depend on the order.

**Configuration** (`Trackers:Jira`): `IssueBatchSize` (50, at most 100), `MaxConcurrentRequests` (2), `RequestTimeoutSeconds` (30), `StoryPointsFieldId`
(optional), and `AllowedHostSuffixes`, which only the address policy reads.

## The demo tracker

`FakeTrackerAdapter` answers from a generated, deterministic dataset ([fake-dataset.md](fake-dataset.md)) and never opens a connection. It is
registered only when `Trackers:EnableFake` is `true` (Development and the compose stack). Its data comes from an `IFakeDataSource` (by default
`StandardFakeDataSource`); tests give it small sources of their own.

- Projects: `10001` / `DEMO` / "Demo Shop" (700 completed + 15 open issues) and `10002` / `SMALL` / "Small Project" (15 + 3).
- No statuses and no workflow: an issue is done or not, with a completion date, a logged time (`TimeSpentMinutes`) and an estimate (see
  [fake-dataset.md](fake-dataset.md) for how many issues have which).
- `ListCompletedIssueIdsAsync` pages of 100 (`MaxPageSize`); the token is the Base64 of the offset. A token the adapter did not issue gives `tracker.bad_response`.
- `BuildIssueUrl` gives `{baseUrl}/browse/{issueKey}`.
- `GetIssueByKeyAsync` looks in the issues of the project (open and completed), the key compared without regard to case; another project's key,
  or an unknown one, is `Ok(null)`.
- `FindPersonsAsync` searches `Data/Roster.cs`: `acc-1`...`acc-6` with invented names ("Olena Kovalenko", "Taras Bondar", "Iryna Melnyk",
  "Andrii Shevchenko", "Maryna Tkachenko", "Dmytro Lysenko") and the bot `bot-automation` ("Automation", `IsBot`). The match is a substring of the
  name or of the account id, the result is in the order of the roster. The names exist only here: the issue data carries account ids, so a test
  can tell that a name never reaches an answer or a log.

### Scenario hosts

The host of the connection's address selects a failure; every call of the adapter fails the same way. Any other host
(for example `demo.fake.local`) works. Case and port are ignored.

| Host | Result |
|---|---|
| `rejected.fake.local` | `tracker.credentials_rejected` (HTTP 400) |
| `forbidden.fake.local` | `tracker.permission_denied` (HTTP 400) |
| `down.fake.local` | `tracker.unavailable` (HTTP 502) |
| `ratelimited.fake.local` | `tracker.rate_limited` (HTTP 502) |
| `flaky.fake.local` | the **second** `GetIssuesWithHistoryAsync` call of the adapter instance gives `tracker.unavailable` (HTTP 502); every other call works. `ResetScenarios()` resets the count |

The first four apply to every method, the new ones included. An unknown project key gives `tracker.not_found` in `ListCompletedIssueIdsAsync`, `GetIssuesWithHistoryAsync` and `GetIssueByKeyAsync`.
