# Privacy

What Planner collects about people, what it keeps, who can see what, and the one risk that is accepted on purpose. The reasons are in
[ADR 0011](adr/0011-analytics-privacy.md); the definitions of the numbers are in [analytics.md](analytics.md).

## What is collected and what is stored

| Data | Source | Stored as | Never stored or logged |
|---|---|---|---|
| Who worked on an issue (assignee, authors of changes) | the tracker, at import | `tracker_person` rows: the tracker's **account id** (an opaque string, no name, no e-mail), a bot flag; issues point to the row (`primary_person_id`: the assignee at the moment of completion) | names, e-mail addresses |
| Which tracker account is which user | the user, by hand (`PUT /me/tracker-links/{projectId}`) | `tracker_person.linked_user_id` | the proof of identity (there is none, see below) |
| People found by the search "pick yourself" | the tracker, on request (`GET /me/tracker-links/{projectId}/candidates`) | **nothing**: the names are passed to the user and forgotten | the names, and the text that was typed (the request is logged by path only) |
| Forecasts of a user and what they linked them to | the user | `prediction`: the text of the new issue, the result, the key of the linked issue, the actual time | — |
| What the user did to a forecast (plan 17a) | the user, with `recalculateForecast` | `prediction.user_actions`: the ids of the excluded and added issues, the reason and the **note** of an exclusion; the flags of `prediction_analog` repeat them for the shown analogs. Returned (`userActions`) to the author only, with the forecast | the note, in the logs and the audit |
| Actual time of a linked issue | the import: the **total** logged time of the issue (`timespent`), already stored; an estimate is never taken for it | `prediction.actual_effort_minutes` | — |
| Time logged by people | the tracker, at import | only the **total** of the issue (`issue.time_spent_minutes`) and the estimate (`issue.original_estimate_minutes`); **no entry of a worklog** (who logged what, when) is requested, stored or logged: the adapter never reads `worklog` or `aggregate*` | per-person logged time |
| What users did | the application | `audit_log` | the text of forecasts, notes, names, accounts, secrets |
| Creating an issue from a forecast (plan 15) | the author, on request | the key of the new issue on the forecast and in the audit entry | the texts sent, and what the tracker answered about them |

The logs of the application (Serilog) contain no names, accounts, texts of issues or forecasts, tokens or passwords. The logging decorators
of the use cases print the name of the use case and the outcome, never what was sent. A test (`FeedbackPrivacyTests`) searches the log of a whole
scenario for the names the search returned, the text typed, account ids, the title of a forecast and an e-mail address.

**Query strings.** The request log of the API writes the path **without** the query string, and the framework's own request messages (which would
hold it) are below the configured level (`Serilog:MinimumLevel:Override:Microsoft.AspNetCore` = `Warning`; do not lower it in a deployment). This
matters for `search` of the CSV export, which may hold a part of the title of a forecast
(`ForecastExportApiTests.TheSearchText_OfAnExport_IsNeverWrittenToTheLog`). A reverse proxy in front of the API has logs of its own: keep the query
out of its access log (the front end's nginx does), and note that the **error log of nginx may quote the whole request line, query included, when
proxying fails** (the API is down or does not answer in time); restrict who can read that log in a deployment ([operations.md](operations.md#logs)).

## Who sees what

| Data | The person | Another developer | A team lead | Anybody outside the project |
|---|:-:|:-:|:-:|:-:|
| A forecast, its analogs, the link and the actual time | yes (author) | no | **no** | no |
| The list of one's own forecasts | yes | — | — | no |
| A sprint plan: its name, tasks, capacity and result (plan 16) | yes (owner) | no | **no** | no |
| The profile of accuracy (`GET /me/accuracy`) | yes, own only | own only | own only | no |
| That a member has confirmed a tracker account | yes | no | yes (`GET /projects/{id}/tracker-links`, by member, never the account) | no |
| The tracker account itself, after it was confirmed | no | no | no | no |
| People of the tracker (names and account ids), while picking | yes, to pick from | yes, when picking | yes, when picking | no |
| "Can I trust it" (`GET /projects/{id}/trust`), without names | yes | yes | yes | no |
| Team analytics by type or component (`GET /projects/{id}/analytics/estimation`) | no | no | yes, groups of at least `max(3, kMinGroup)` people | no |
| Calibration and accuracy by type (`.../analytics/calibration`, `.../by-type`, plan 18), without names | yes | yes | yes | no |
| The system against the estimate (`.../analytics/system-vs-human`, plan 18), about issues | no | no | yes, issues of at least `max(3, kMinGroup)` people | no |
| Data coverage by type (`.../analytics/data-coverage`, plan 18) | no | no | yes | no |
| The points of one's profile (`points[]` of `GET /me/accuracy`) | yes, own only | own only | own only | no |
| The schedule of the imports (`.../sync-schedule`; setting it: team lead) | — | in the overview | yes | no |
| The CSV export of forecasts (`.../forecasts/export`, plan 18) | yes, own only | own only | own only | no |
| The overview of a project (`.../overview`, plan 18): readiness, synchronization, **own** forecasts and sprint plans | yes | yes, own only | yes, own only, plus the usable issues by type | no |
| The audit journal (`GET /projects/{id}/audit`): administrative actions only | no | no | yes | no |
| Entries about forecasts, analogs and tracker links in the journal | not returned to anyone | | | |

"Outside the project" gets `404 project.not_found` everywhere, so that the existence of a project is not disclosed either.

**The profile has no parameter that names a user.** `GET /me/accuracy?projectId=` takes the user from the access token, in the use case
(`ICurrentUser`) and again as a predicate of the SQL (`tracker_person.linked_user_id = @currentUser`, `prediction.created_by_user_id = @currentUser`).
A team lead who calls it gets their own numbers; extra parameters (`userId`, `personId`, `accountId`) in the request are ignored (a test sends them).

## What leaves Planner when an issue is created (plan 15)

A forecast is private to its author. An issue of the tracker is seen by **everybody who can see the project there**. Creating an issue
(`POST .../forecasts/{forecastId}/tracker-issue`, only the author, only when the owner of the connection allowed it) copies a part of the
forecast into the tracker ([ADR 0016](adr/0016-writing-to-the-tracker.md)):

| Part of the forecast | Sent | Seen there by |
|---|---|---|
| title (or `summary` of the request), description, type, components, labels | always | everybody with access to the issue |
| the user's own estimate | **only** with `includeEstimate: true` (Jira "Original estimate") | the same |
| the range P15–P85 and the median | **only** with `includeForecastRange: true` (one line at the end of the description) | the same |
| analogs, confidence, risk, notes about excluded analogs, the author's name in Planner | **never** | — |

- Both flags are **false** by default. The line about the range becomes part of the text of the issue: it also enters the text features of the
  issue at the next import.
- The issue is made with the token of the **owner of the connection**: in the tracker the owner appears as its creator and reporter, not the
  author of the forecast.
- Inside Planner nothing changes: nobody else can read the forecast. The audit entry `forecast.issue_created` (the key only) and the entries
  about the connection's setting are not shown in the journal of the project.
- Logs hold neither the texts nor Jira's messages about them; the one exception to "no key in the log" is the error line written when an issue
  was created and the forecast could not be linked to it (the key, the id of the forecast, the reason), so that the link can be made by hand.
- Messages of Jira returned to the author (`trackerMessages`) are stripped of e-mail addresses and secrets; they may still name fields,
  projects or screens of the Jira site, which the author may not otherwise see through Planner.

## Sprint plans (plan 16)

A plan is built from the owner's **own** forecasts and is private to the owner like they are: the use case checks it and every query filters by the
user of the token (`sprint_plan.owner_user_id`, `prediction.created_by_user_id`). Somebody else's plan answers `404 sprint_plan.not_found`, somebody
else's forecast in a request `404 forecast.not_found`, whoever asks, a team lead included. The responses under `sprint-plans` are `no-store`. The
audit entries `sprint_plan.created/updated/deleted` hold the id of the plan and the number of tasks, **never the name** (the user's own text), and are not
shown in the journal of the project. Logs hold neither names nor numbers of a plan.

A forecast now also keeps the times of all its analogs (`prediction.sample_minutes`): numbers only, no issue, no person. No field of the API returns it
as it is, **but the author of a forecast can recover it from a plan of that one task**: `result.distribution` gives it exactly when the spread is narrow
(`max − min < 100` minutes: there is a point for every minute, and `sampleSize` is known) and approximately otherwise; and `pFit` of such a plan is the share
of the sample within the capacity, so previews with different capacities recover it exactly whatever the spread. The recovered times include those of the
analogs that are **not shown** (the sample is the whole cluster, the forecast shows at most the closest ones). Neither issues nor people are disclosed this
way: a time comes with no issue, no key and no performer, and only for the author's own forecast. Plans go with their project and with their owner.

## The open issues of the backlog (plan 17)

- The open issues are **read from the tracker on demand and not stored**: no table, no import, no history. The Jira adapter keeps a page of
  answers in memory for at most 60 seconds (keyed by a hash that includes the account and its token); an expired page is never given out and is
  dropped at the next search. Nothing is written to disk.
- Every member of the project sees the open issues, with the credentials of the connection, so **also issues the member could not see in the
  tracker with an account of their own** (the same holds for the imported history shown as analogs).
- No field about people is asked for or shown: no assignee, reporter or author. Titles and descriptions are texts of the tracker and may name
  people; they are shown to the member who asks.
- A forecast made from an issue keeps what any forecast keeps (title, description, type, components, labels, the estimate as "my estimate",
  analogs) and the key of the issue. It is private to its author like every forecast; two members who ask for one issue get a forecast each.
- Logs hold neither the searched text nor anything of the issues. The audit entries are those of a forecast (`prediction.created`) and of a link
  (`prediction.linked`, the key and `source: backlog`), never shown in the journal of the project.

## The export and the overview (plan 18)

- **The CSV file holds the caller's own forecasts only**: the use case checks the membership and both queries filter by the user of the token; there
  is no parameter that names a user, and a team lead gets their own forecasts like anybody else. The file is `no-store`; once downloaded it is
  outside the system: it holds the titles of the forecasts, estimates, actual times and keys of issues, nothing about other people. Descriptions,
  analogs and notes are not in it. The searched text is not logged.
- A title typed by a user cannot become a formula in a spreadsheet (an apostrophe is put in front; [analytics.md](analytics.md#the-export-of-ones-forecasts-get-forecastsexportformatcsv-plan-18)).
- **The overview** reads the forecasts and the sprint plans by the user of the token; nothing of another user is in it. Its project part (readiness,
  synchronization: the time of the last import, the failures in a row, that the credentials were rejected) is about the project, not about a
  person, and every member sees it. The counts by type are given to the team lead only. The answer is `no-store`.

## Small groups

`kMinGroup` is a forecast parameter of the project (3 to 20, **5 by default** since plan 14; a project made earlier keeps the value it has). Both anonymous pages use `max(3, kMinGroup)`, so 3 is a floor that no setting goes below:

- **trust:** a group (a month, or the whole window) is shown when at least that many **different authors** made its forecasts;
- **team analytics:** a group (a type, a component) is shown when at least that many **different people** worked on its issues.

A group below the bar is `hidden` and comes back **without a single number**: not the counts, not the shares. The count of people or issues
would tell that the group was small, which is what the rule hides. A total next to the groups (the trust page's `overall`) is made of the
shown groups only, and says how many groups were left out (`hiddenGroupCount`). In the profile, fewer than 5 samples gives
`insufficientData` and no numbers.

**The answers of plan 18** use the same bar `g = max(3, kMinGroup)`; their formulas are in [analytics.md](analytics.md#the-analytics-of-plan-18):

| Answer | A number is shown when |
|---|---|
| calibration | its forecasts come from calendar months with at least `g` different authors each (the months the trust page shows) |
| accuracy by type | the type has at least `g` authors **and** "calibration − shown types" is a group of at least `g` authors, or empty |
| data coverage, times of a type | at least `g` different primary persons worked on its usable issues |
| data coverage, forecasts of a type | at least `g` different authors made them; a type known only from forecasts is not even named below that |
| the system against the estimate (team lead only) | the compared issues have at least `g` different primary persons (the error of the estimate would otherwise be one person's) |

A withheld group is `hidden` with `hiddenReason: "smallGroup"` and every number `null`. The data coverage shows the **count of usable issues** of
a type to the team lead whatever the group (every member already sees it in the forecast form). Neither `calibration` nor `by-type` has a
time window, on purpose: the difference of two windows would give the numbers of one type in one month.

**Nested groups (checked in plan 14, nothing to do):** a rule such as "hide a group that differs from a wider group by fewer than `k` people" is **not implemented and not needed here**:
the only groupings are flat. A Jira project has components and types, not a tree; the groups of one grouping do not contain each other, there is no total next to them
(team analytics) and the trust page's `overall` is made of the shown months only. The groups of `component` overlap (an issue is in each of its components), but two groups that overlap
are never shown as "a group and its subset" with a number for the difference. If a tracker with nested areas is added, the rule must be added with it. Flags added in plan 14
(`systematicUnderestimation` of the team) follow the same bar as the numbers they come from.

## The accepted risk: a tracker account is claimed, not proved

A user says which account is theirs; nothing checks it (matching an e-mail address or an invitation from the tracker are not done: the e-mail
is deliberately not read from the tracker). Whoever claims an account first sees the profile **built from that account's issues** as
their own. What limits the damage:

- an account belongs to **one user** at a time (the first to claim it; `409 tracker_link.account_taken` for the others);
- a team lead sees **which members** have claimed an account and can take a claim away
  (`DELETE /projects/{id}/tracker-links/{userId}`, recorded as `byTeamLead`), after which the real owner can claim it;
- the profile shows aggregates only (medians and shares, from 5 samples), never an issue or a key;
- after claiming, the account id is shown to nobody, and a bot cannot be claimed;
- every confirmation and every removal is in the audit log (project id only), which the team lead cannot read, but which is kept.

## Known limits

- **A total must not give a hidden part away (differencing).** A page that shows a total and its parts would let `total − Σ shown parts`
  reveal a hidden one. So **the total is made of the shown parts only**: on the trust page `overall` is computed from the forecasts of the
  shown months, and the forecasts of a hidden month are not in it (the SQL does it; the use case checks the bar again). The answer says so:
  `overallExcludesHiddenGroups` and `hiddenGroupCount`. `overall − Σ shown months` is then zero, and a forecast more or less in a hidden month
  changes not one byte of the answer (a test makes one and compares the bodies). The team analytics has no total at all (a list of groups
  only), so there is nothing to subtract in it. See also the next point for what is **not** closed.
- **Across pages and counts of the project.** The rule works inside one answer. The count of usable issues of the project (readiness, data
  quality) is shown to members; `usable − Σ issueCount of the shown groups` therefore gives the combined size of the hidden groups together with
  the issues that have no estimate or no type, and the trust page's hidden months are visible as names. The first is blurred by the issues
  without an estimate but not removed; the project's `kMinGroup` raises the bar. Hiding those project counts is outside plan 10.
- **Across the pages of the forecasts (plan 18).** Calibration and accuracy by type are made of the months the trust page shows, so neither
  gives away a hidden month by subtraction, and what is left of the calibration after the shown types is a group of at least `g` authors.
  **Not closed:** two readings of a live page at different moments differ by the forecasts that came in between (a forecast of a hidden type
  changes the calibration and no shown type); a member who knows their own forecasts can take them out of any group, leaving fewer than `g`
  others; and combinations of several pages (months against types, the forecast counts of the data coverage against the forecasts with a fact)
  were not analysed beyond the pairs above ([open-questions.md](open-questions.md)).
- **Bots are known from imports.** `bot_account` is refused for an account that an import has flagged as a bot. An account that no import
  has met yet is created as a person when it is claimed; if it turns out to be a bot later, its row is not corrected by the import.
- **Two users claiming one account at the same instant.** The rule "first one wins" is checked in the use case; the database enforces only one
  account per user and connection. The window is a few milliseconds and a team lead can revoke.
- **The search shows names.** `searchTrackerPersons` returns the names and account ids of the people of the tracker to any member of the
  project: that is what it is for. Names are not kept.
- **Tracker accounts are per connection**, not per project: a user who has claimed an account has claimed it for every project that uses
  the same connection (and a team lead only sees and revokes the links of the members of their own project).

## What the interface says on purpose

Two answers disclose a little, knowingly, and are rate limited so that they cannot be used to search:

- **`auth.locked_out` (403)** is different from `auth.invalid_credentials` (401). After five wrong passwords the account of an **existing**
  address is locked for 15 minutes and says so (a deliberate disclosure: the owner needs to know why even the right password fails). So an
  attacker who tries an address five times learns whether it exists. Everything before that is the same answer for an unknown address, a wrong
  password and a deactivated account, and the time of the answer is evened out. The `auth` limit (10 a minute per address) and the lock itself bound
  how many addresses can be tried.
- **`member.user_not_found` (404)** tells a team lead whether an address is registered (access without invitations, [ADR 0010](adr/0010-access-without-invitations.md)).
  Only a team lead can ask, and `addMember` is limited to 30 a hour per user.

## Known limits of plans 09 and 10 (carried here so that they are in one place)

- A project can be deleted at the very moment an import is queued for it (no lock); see [projects-admin.md](projects-admin.md).
- The counts of the project (readiness, data quality) are shown to members, so `usable issues − Σ issueCount of the shown groups` gives the
  combined size of the hidden groups together with issues that have no estimate or no type; the names of hidden months are visible. The
  project's `kMinGroup` raises the bar. The detailed analysis is under *Known limits* above and in [analytics.md](analytics.md).
- A tracker account is claimed, not proved (*The accepted risk* above, [ADR 0011](adr/0011-analytics-privacy.md)).
- The Data Protection key ring that encrypts the tracker credentials is not encrypted at rest ([operations.md](operations.md)).

## The demo forecasts (plan 12)

With `Seed:DemoFeedback=true` the demo project `DEMO` gets forecasts of `g + 2` authors, `g = max(3, kMinGroup)` of the project
([ADR 0013](adr/0013-demo-feedback-seed.md); seven authors with the default `kMinGroup` of 5). All but the team lead and the developer
are **invented** (`*.demo.local`; names that are not those of the demo tracker's directory) and **cannot sign in**: each is created with a
random password that is kept nowhere and never logged. Their forecasts follow the same rules as everybody's: only the author sees a forecast, the
pages show k-anonymous groups, and no answer, log line or journal entry carries a name, an address, a key of an issue or the text of a forecast (the seed
logs numbers only; a test searches the log of the whole start for the names, addresses and titles). The journal of the project shows the adding of the
invented authors as members (`member.added`) and nothing of their forecasts. The flag is refused in Production.

## Deleting data

- A **project** is deleted by `DELETE /projects/{id}` (team lead, plan 09): its issues, history, forecasts, runs and members go with it. The
  people of the connection (`tracker_person`) stay with the connection.
- A **user's link** is deleted by `DELETE /me/tracker-links/{projectId}` (or by a team lead).
- A **forecast** is not deleted by users (there is no endpoint); it goes with its project, and its link goes with `DELETE .../link`.
- A **sprint plan** is deleted by its owner (`DELETE /projects/{id}/sprint-plans/{planId}`); the forecasts stay. It also goes with its project.
- **Not implemented:** erasing a tracker account after a report that it was closed. The design is one row (the account id becomes a hash and the
  link to a user is cut, `TrackerPerson.Anonymize`; docs/DATABASE.md, section 7), but nothing in the running system calls it: there is no handler of
  such a report ([open-questions.md](open-questions.md), row 74). Today such a row has to be changed by the operator in the database.

## Whose time it is (plan 13, [ADR 0014](adr/0014-target-time-from-worklog.md))

The system takes only the **total** logged time of an issue; Jira does not tell it who logged how much, and the system does not ask (an entry of a
worklog names its author, which this system never reads). The profile of accuracy ("my accuracy") compares the estimate with the logged time of
the issues whose **assignee at completion** is the caller's confirmed account. The total of an issue may include time logged by other people
(a colleague helped, the assignee changed), so the profile can be biased toward or away from the person; it is not a measurement of one person's
work, and the interface must not present it as one. The profile stays private to its owner, and the team analytics keep their group size.

## The final features of issues (plan 20)

`issue_features_final` holds a second copy of the current title, description, components and labels of every imported issue (inside the same database,
removed with its issue and its project). It is the same data the table `issue` already holds, no person is in it, and it is shown nowhere. Which variant a
forecast used (`prediction.feature_variant`, "confident in the task") is part of the forecast, private to its author like the rest of it; no analytics
group by it.

## The concept service (plan 14, [ADR 0015](adr/0015-cluster-forecast-engine.md))

By default a forecast compares the **words** of issues, entirely inside the system. A project may switch the text mode to `claude` (`PATCH
/projects/{id}/forecast-parameters`, `textMode: "claude"`, a team lead's explicit action; it is refused with `project.text_mode_unavailable` while the
server has no key). Then **the title and the description of the project's issues** (the description cut at 1 500 characters) and **of every new issue a user
forecasts** are sent to Anthropic's Messages API to extract up to eight normalized concepts per issue. What that means:

- It is a third party. The text leaves the system in a request to `api.anthropic.com` (or the configured `Anthropic:BaseUrl`). Whatever the project's own agreement with that
  vendor allows or forbids applies; the team lead should decide with that in mind. Nothing is sent while the mode is `words`.
- **Only the title and the description** are sent, with a position in a batch as the id: no issue key, no tracker id, no person, no project name, no component or label, no estimate.
- **Both texts of an issue (plan 20, [ADR 0017](adr/0017-feature-variants.md)).** Besides the text at creation, the **current (final) title and description**
  of every usable issue whose text differs from it are sent too, for the concepts of the variant `final`. An unchanged text is not sent twice: the concepts
  are copied. So switching to `claude` may send up to two versions of an issue's text, and a later edit of a completed issue is sent after the next sync.
- What comes back (the concepts) is stored in `issue_features.concepts`, `issue_features_final.concepts` and, for a new issue, in `prediction.concepts`: eight short words, never the text.
- **The key** (`Anthropic__ApiKey`, an environment variable or user secrets) is never in a settings file, a log, a response or an audit entry. The client logs the status code and the attempt number
  and nothing else: no text, no answer, no header (`ClaudeConceptExtractorTests` searches every log it writes for the key and the text).
- A failure of the service never fails a sync or a forecast: the forecast is made by words and says why (`textMode.fallbackReason`).
- Switching back to `words` stops sending anything; the stored concepts stay (they are short and carry no text) and are used again if the mode is switched on again.
