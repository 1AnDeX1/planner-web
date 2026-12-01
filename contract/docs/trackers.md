# Trackers

Planner reads task history from an issue tracker. Everything that is specific to one tracker lives in its own project,
`Planner.Infrastructure.Trackers.<Name>`; `Domain`, `Application` and `WebApi` know only the port described here
(design decisions: [ADR 0006](adr/0006-tracker-port.md) for reading, [ADR 0016](adr/0016-writing-to-the-tracker.md) for the one thing Planner
writes: [a new issue](#creating-an-issue-plan-15)).

| Adapter | Project | Status |
|---|---|---|
| Demo tracker (`fake`) | `Planner.Infrastructure.Trackers.Fake` | projects (plan 03); completed issues (plan 05, reworked by plan 13, [fake-dataset.md](fake-dataset.md)) |
| Jira Cloud (`jira`) | `Planner.Infrastructure.Trackers.Jira` | all methods of the reading port (plan 08, [below](#jira-plan-08)) and the creation of an issue (plan 15), API token; **checked on a live Jira Cloud on 2026-11-29** (one company-managed Scrum project, an administrator's account; what is still not verified: [jira-smoke.md](jira-smoke.md)) |
| Azure DevOps (`azureDevOps`) | — | not implemented (a direction for the future); `GET /meta` reports it as `available: false` |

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
Task<Result<TrackerBacklogPage>>            SearchOpenIssuesAsync(ConnectionInfo c, string projectKey, BacklogQuery query, CancellationToken ct);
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

- **Read only.** `ITrackerAdapter` has no method that writes to a tracker, and an adapter must not add one. Writing is the port below, a class
  of its own; for Jira only a connection whose owner switched creation on needs a write permission.
- **Failures are results.** Expected problems come back as `Result` errors with the codes below; only unexpected ones throw.
  Cancellation (`OperationCanceledException`) is not turned into a result.
- **No secrets in logs.** `ConnectionInfo` and the credentials override `ToString()`; do not log the credentials, the `Authorization`
  header or a response body that may contain personal data.
- **No people.** `ConnectionCheck` and the other models carry no names or emails.
- **Capabilities tell the truth.** `SupportsBacklog`: `SearchOpenIssuesAsync` lists the open issues. `SupportsSprints`: that search can be
  limited to the running sprints (only together with `SupportsBacklog`; a single project may still have no sprints and answers
  `backlog.sprint_scope_unsupported`). Both adapters have both. `SupportsLinks` is `true` only when the port has the matching method (not yet,
  so `false`). `CanCreateIssues` is `true` exactly when an `ITrackerIssueCreator` of the same type is registered.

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

### The open issues (plan 17)

`SearchOpenIssuesAsync` reads the issues that are **not done**, as they are now, for the backlog of the interface and the forecasts made from it
(UC-12). Nothing it reads is stored: open issues are not history, they change quickly and may hold what is only learned later.

```csharp
BacklogQuery(BacklogScope Scope /* Backlog | ActiveSprint */, string? Text, int Offset, int Limit)
TrackerBacklogPage(IReadOnlyList<TrackerBacklogIssue> Issues, bool HasMore)
TrackerBacklogIssue(Key, Summary, DescriptionPlain, IssueType, Components, Labels, OriginalEstimateMinutes?, Status, SprintName?, Position)
```

Rules for every adapter (checked by the contract tests):

- The order is the order of the backlog; `Position` counts from 1 within what was searched for. `Offset` issues are passed over and at most
  `Limit` returned (never more than `MaxPageSize`). There is no total, only `HasMore`.
- `Text` is **text, never a query of the tracker**: it keeps the issues whose title holds those words; a text without a letter or digit finds
  nothing (the filter is never dropped).
- `ActiveSprint` is a subset of `Backlog`; a project without sprints answers `backlog.sprint_scope_unsupported` (`Validation`, HTTP 400).
- No field about people. `BacklogQuery.ToString()` hides the text. An unknown project is `tracker.not_found`; failures as in the table below.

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

## Creating an issue (plan 15)

`ITrackerIssueCreator` (`Planner.Application/Abstractions/Trackers`) is the only way Planner writes to a tracker
([ADR 0016](adr/0016-writing-to-the-tracker.md)):

```csharp
TrackerType Type { get; }
Task<Result<CreatedIssue>> CreateIssueAsync(ConnectionInfo c, CreateIssueRequest request, CancellationToken ct);

CreateIssueRequest(ProjectKey, Summary, Description?, IssueTypeName, Components, Labels, OriginalEstimateMinutes?)
CreatedIssue(Key, Url?, SkippedComponents, SanitizedLabels, EstimateSkipped)
```

- Implementations are registered next to the adapter and found by `ITrackerIssueCreatorFactory`. Only `CreateTrackerIssueHandler`
  uses the port (an architecture test).
- **`ct` cancels only what happens before the issue is sent.** The request that creates is not cancelled, only limited in time, and **never
  repeated**. After `tracker.unavailable` or `tracker.bad_response` of that request **the issue may exist: look in the tracker before
  trying again.** A creator never uses those two codes for a failure before it: such a failure is `tracker.request_not_sent` (nothing was
  created; `TrackerErrors.BeforeSending`).
- Labels: every whitespace character becomes `_` (`TrackerLabels.Sanitize`, the same for every tracker); the changed ones are returned as
  they were sent. Components the project does not have are left out and returned as they were asked for. Types and components are matched
  without regard to case (a forecast stores them in lower case; **labels therefore go to the tracker in lower case**).
- A creator logs nothing of the issue and nothing the tracker says about it.
- Contract tests (`TrackerIssueCreatorContractTests`) run against both creators.

**Who creates.** The issue is made with the credentials of the connection, so **in the name of its owner** (in Jira the owner is the reporter),
whoever of the project asked, and also when that member could not create an issue in Jira themselves. The option
`allowIssueCreation` of the connection is off until the owner switches it on (`PUT /connections/{id}/settings`).

**Created issue and its forecast.** The forecast is linked by the key at once (`linkedSource: created`) and gets the actual time when an import
brings the completed issue, as for a link made by hand. The features the import builds equal those of the forecast only when nothing was
replaced, left out or changed on the way; in particular the line about the range (`includeForecastRange`) **becomes part of the description
and so of the text features of the issue** (that is one reason it is off by default).

### Jira

| Step | Request | Rule |
|---|---|---|
| issue type | `GET /rest/api/3/issue/createmeta/{project}/issuetypes` (pages of 50) | by name, sub-task types are not offered (they need a parent); unknown → `tracker.issue_type_not_found` with the names; no type at all → `tracker.permission_denied` |
| components | `GET /rest/api/3/project/{project}/components` (only when the forecast has components) | by name; only `id` and `name` are read |
| create | `POST /rest/api/3/issue` with `{"fields": {...}}` | `project.key`, `issuetype.id`, `summary`, `description` (ADF: blank lines make paragraphs, single line breaks `hardBreak`; no empty text node; left out when there is no text), `components[].id`, `labels`, `timetracking.originalEstimate` (`"1h 30m"`, hours and minutes only; only when an estimate is to be written) |

A refusal (`400`/`422`) that names `timetracking` or `timeoriginalestimate` is sent **once more without the estimate** (`estimateSkipped`). Any
other refusal is `tracker.validation_failed` with Jira's messages (cleaned: one line each, no e-mail address or secret, at most 10 of 300
characters). `401` → `tracker.credentials_rejected`, `403` → `tracker.permission_denied`, `404` → `tracker.not_found`, `429` →
`tracker.rate_limited`, `408`/`5xx`/time-out/network → `tracker.unavailable`, anything else (a redirect, an answer without a key) →
`tracker.bad_response`. **That mapping of `unavailable` and `bad_response` holds for the creating request only:** when a reading step
(issue types, components) ends with either, the answer is `tracker.request_not_sent`; its other codes stay. The reading steps use the client
with retries; the creating request uses the client `planner-jira-write`: **no retry,
no redirect**; it first waits for a free request slot of the host (at most `RequestTimeoutSeconds`, else `tracker.request_not_sent`:
nothing was sent), and `RequestTimeoutSeconds` then limits the request from its sending. Neither client keeps cookies. The URL of every request starts with the address of the connection (the address policy
below). The shapes of the values inside `fields` were accepted by a live site; what a refusal looks like for a user without *Create issues* or an absent estimate field is still `TODO(verify)` ([jira-smoke.md](jira-smoke.md), "Creating an issue").

### The demo tracker

Answers like a tracker: the issue types and components are those of the project's data, the scenario hosts fail as for every call (except
that `down.fake.local` gives `tracker.request_not_sent`: it fails before anything is "created"), `url` is `null`, the key is `{project}-{n}` above every key of the data. **Nothing is stored**: the issue appears in no later call, so the forecast
stays `pending`, and linking that key again by hand answers `not_found`. The numbers are remembered in memory: **after a restart of the
application the same numbers are given again**, so two forecasts can end up linked to one key. They never collide with the generated issues.

## Adding a new tracker

1. Create `Planner.Infrastructure.Trackers.<Name>` referencing only `Planner.Application` and `Planner.Domain`, and implement
   `ITrackerAdapter` in it.
2. Register the adapter in the composition root (`Planner.WebApi/Extensions/TrackerAdapterExtensions.cs`) with a small
   `Add<Name>Tracker()` extension, switched by configuration where it should be optional. `TrackerAdapterFactory` collects every
   registered adapter; at most one per `TrackerType`.
3. Set `Capabilities` honestly (see above). If the tracker can create issues, implement `ITrackerIssueCreator` as a class of its own, register
   it in the same extension, set `CanCreateIssues` and add a subclass of `TrackerIssueCreatorContractTests`.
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
It references only Application and Domain. The **adapter** offers nothing that writes and asks Jira for nothing but reads: `GET` requests and
three `POST`s (`search/jql`, `issue/bulkfetch`, `changelog/bulkfetch`); the one writing request belongs to the issue creator
([above](#creating-an-issue-plan-15)). The decisions are in [ADR 0009](adr/0009-jira-adapter.md); what has still to be checked
against a live site, and where the adapter differs from the plan, is in [jira-smoke.md](jira-smoke.md). `Capabilities`: no native creation
snapshot, bulk history, the backlog and its active sprint, no links, pages of 100.

| Method of the port | What the adapter does |
|---|---|
| `TestConnectionAsync` | `GET /myself` (authentication; of the answer only the time zone is kept, in memory), `GET /serverInfo` (`serverTitle` is the site name), `GET {site}/_edge/tenant_info` (unauthenticated, the `cloudId`; **not** in the public API reference, a failure only leaves the id empty) |
| `ListProjectsAsync` | `GET /project/search?startAt=&maxResults=50` until `isLast` or an empty page |
| `ListCompletedIssueIdsAsync` | `POST /search/jql` with `project = "KEY" AND statusCategory = Done [AND updated >= "…"] ORDER BY updated ASC, key ASC`; the token of Jira is the page token; at most 100 per page |
| `GetIssuesWithHistoryAsync` | `POST /issue/bulkfetch` in batches of `IssueBatchSize`, then `POST /changelog/bulkfetch` (never `expand=changelog`), the mapping of 8.5–8.8 of the plan |
| `GetIssueByKeyAsync` | the same with `issueIdsOrKeys: [key]`; a key that now belongs to another project is `Ok(null)` |
| `FindPersonsAsync` | `GET /user/search?query=`: active users, `accountType == "app"` is a bot, at most 20 by name; neither the query nor the answer is logged |
| `SearchOpenIssuesAsync` | `GET /project/{key}`, `GET /field` (Sprint and Rank, kept six hours), `POST /search/jql` page after page ([below](#the-open-issues-of-jira-plan-17)) |
| `BuildIssueUrl` | `{BaseUrl}/browse/{key}` |

An unknown project is `tracker.not_found` in the three methods that take a project (`GET /project/{key}` is asked first: a search of a
project that does not exist is only a JQL error). The mapping of failures is the table above plus: `403` with the header
`X-Seraph-LoginReason: AUTHENTICATION_DENIED` is `credentials_rejected`; `408` and every `5xx` are `unavailable`; any other status is `bad_response`.
An error never carries the body of the answer.

**Resolutions.** The adapter reports `resolution.name` as Jira gives it; which resolutions make an issue unusable is the project's rule, not
the adapter's. The default list holds both `Won't Fix` and `Won't Do` (what Jira Cloud calls it), compared without regard to case and to the
kind of apostrophe. Whether a resolution is set at all depends on the workflow of the site: where the transition to done has no resolution
field, a user can not choose one on that transition.

**What is read and what is not (plan 13).** The current state of an issue comes from `bulkfetch`, with the two fields about time, `timespent`
(the total logged time in seconds, turned into minutes: half away from zero, 29 s is 0 and 30 s is 1) and `timeoriginalestimate`, and the two dates
of completion, `resolutiondate` and `statuscategorychangedate` (the date is the first of them that is not earlier than the creation; `updated` is never
used). The status itself is read only for its category (`done` or not). **No worklog is read**: no `/worklog` path and no `worklog` or `aggregate*` field
is ever requested (a worklog entry names the person who logged it; an architecture test checks the source of the adapter). The history comes from
`changelog/bulkfetch` for six fields (`assignee`, `summary`, `description`, `labels`, `components`, `issuetype`) and the Story Points fields, found on
the site by their names `Story point estimate` (team-managed projects) and `Story Points` (company-managed ones), or the one given as
`Trackers:Jira:StoryPointsFieldId`. A site can have both, so both are asked for and **each issue uses the first that has a value, else the first
its history mentions** (changed by plan 22 after a live check: the board of a company-managed project estimates with `Story Points`, which was
not read while the estimate field existed). Of the people fields only `assignee`
is requested, and only its `accountId` and `accountType` are read (the type only to tell a bot, `app`, from a person: a flag, not stored; the assignee since creation of an issue that has no assignee change in its history, because Jira does not log
an assignment made at creation; with assignee changes the first one's `from` is the initial assignee and the field is ignored: D11 in
[jira-smoke.md](jira-smoke.md)); `creator` and `reporter` are not requested. The display name and e-mail address of an author or an assignee, and the names Jira writes into
an assignee change, are never read. Persons exist in the model only as account ids. The state of an issue at its creation is rebuilt backwards from the current one and checked forwards
(`SnapshotQuality`: `Reliable` without edits, `Reconstructed` when the check agrees, `Inconsistent` when the history contradicts the issue, `Unknown`
when the history cannot be read); the description is never part of the check. Story points at creation are rebuilt from the changes of the field
the same way; when the history cannot be read the adapter gives none (`InitialStoryPoints = null`) rather than the current value.

#### The open issues of Jira (plan 17)

The query is put together from fixed parts; **there is no way to pass JQL in** (`JiraJql.OpenIssues`):

```
project = "KEY" AND statusCategory != Done
  [AND sprint in openSprints()]                    scope activeSprint
  [AND summary ~ "words of the text"]              text
ORDER BY Rank ASC                                  (ORDER BY created ASC, key ASC on a site without the Rank field)
```

- **Escaping.** Of the user's text only the words are kept (`JiraJql.SearchWords`): letters, digits, combining marks and apostrophes, in lower
  case, one space apart. Everything else separates words, so no quote, backslash or operator of the text search (`+ - & | ! ( ) { } [ ] ^ ~ * ? :`)
  reaches Jira, and lower case keeps `AND`, `OR`, `NOT` ordinary words (Jira's operators are upper case). The result is escaped as a string
  literal as well, as is the project key. Jira matches **whole words** (with stemming), so a part of a word finds nothing there, while the demo
  tracker matches parts too. A live site required **all** the words, Cyrillic ones with apostrophes included.
- **Sprints.** A search of the active sprint needs a project whose `projectTypeKey` is `software` and a site with the Sprint field
  (found by its type `com.pyxis.greenhopper.jira:gh-sprint`, not by its name); otherwise `backlog.sprint_scope_unsupported` without a search.
  The Rank field is `com.pyxis.greenhopper.jira:gh-lexo-rank`. `SprintName` is the name of the sprint of state `active`, else `future`, else
  none (closed sprints name nothing). Seen so on a company-managed Scrum project; team-managed and business projects and a site without Jira Software are `TODO(verify)` ([jira-smoke.md](jira-smoke.md), "Backlog and sprints").
- **Fields asked for:** `summary`, `description`, `issuetype`, `components`, `labels`, `timeoriginalestimate`, `status` and the Sprint field.
  Nothing about people.
- **Paging.** Jira pages by `nextPageToken` and knows no offset: the adapter walks pages of 100 from the start until it has one issue more than
  `offset + limit` (the API limits `offset` to 1000, so at most 11 searches). A token that comes back again is `tracker.bad_response`.
- **Cache.** A successful page is kept **60 seconds** in memory (`JiraBacklogCache`, at most 200 pages), keyed by a hash of the site, the
  account **and its token**, the project, the scope, the words and the page. Failures are not kept. It is per process; a change in Jira may take
  a minute to show. A forecast from the backlog never uses it: it reads the issue by its key.

**Resilience.** One named `HttpClient` with a retry (4 attempts at most) for `429`, `502`, `503`, `504` and network failures, a timeout per attempt
(`RequestTimeoutSeconds`), the pause `Retry-After` names (at most 60 s) else 0.5 s, 1 s, 2 s with jitter (30 s at most), and at most
`MaxConcurrentRequests` requests at once per host. No cookies are kept or sent: one handler serves the connections of different owners.
The log has the method, the path without its query, the status, the duration and the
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
- `SearchOpenIssuesAsync` (plan 17): the backlog of `DEMO` is a layer of its own over the generated data, so the fingerprints of the dataset do
  not change. **20 open issues**: the 15 generated ones and 5 that exist only on the backlog (`DEMO-716`…`DEMO-720`: three of the type `Spike`,
  which the history does not have, so a forecast of them is refused with `noHistory`; a `Story` and a `Bug`; some with an original estimate).
  The order is drawn from a PCG32 stream of its own (56), with the running sprint `Demo Sprint 12` on top: the 10 issues in progress and two of
  the extra ones. `SMALL` lists its 3 open issues and **has no sprints** (`backlog.sprint_scope_unsupported`). The status is `In Progress` for an
  issue somebody was given, else `To Do`. The text filter keeps the titles that hold every word (parts of words included). The 5 extra issues are
  also read by key and by id, are never listed as completed, and the issue creator numbers after them (from `DEMO-721`) and offers their types
  (`Spike` too).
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
