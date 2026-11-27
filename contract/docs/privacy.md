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
| Actual time of a linked issue | the import: the **total** logged time of the issue (`timespent`), already stored; an estimate is never taken for it | `prediction.actual_effort_minutes` | — |
| Time logged by people | the tracker, at import | only the **total** of the issue (`issue.time_spent_minutes`) and the estimate (`issue.original_estimate_minutes`); **no entry of a worklog** (who logged what, when) is requested, stored or logged: the adapter never reads `worklog` or `aggregate*` | per-person logged time |
| What users did | the application | `audit_log` | the text of forecasts, notes, names, accounts, secrets |
| Creating an issue from a forecast (plan 15) | the author, on request | the key of the new issue on the forecast and in the audit entry | the texts sent, and what the tracker answered about them |

The logs of the application (Serilog) contain no names, accounts, texts of issues or forecasts, tokens or passwords. The logging decorators
of the use cases print the name of the use case and the outcome, never what was sent. A test (`FeedbackPrivacyTests`) searches the log of a whole
scenario for the names the search returned, the text typed, account ids, the title of a forecast and an e-mail address.

## Who sees what

| Data | The person | Another developer | A team lead | Anybody outside the project |
|---|:-:|:-:|:-:|:-:|
| A forecast, its analogs, the link and the actual time | yes (author) | no | **no** | no |
| The list of one's own forecasts | yes | — | — | no |
| The profile of accuracy (`GET /me/accuracy`) | yes, own only | own only | own only | no |
| That a member has confirmed a tracker account | yes | no | yes (`GET /projects/{id}/tracker-links`, by member, never the account) | no |
| The tracker account itself, after it was confirmed | no | no | no | no |
| People of the tracker (names and account ids), while picking | yes, to pick from | yes, when picking | yes, when picking | no |
| "Can I trust it" (`GET /projects/{id}/trust`), without names | yes | yes | yes | no |
| Team analytics by type or component (`GET /projects/{id}/analytics/estimation`) | no | no | yes, groups of at least `max(3, kMinGroup)` people | no |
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

## Small groups

`kMinGroup` is a forecast parameter of the project (3 to 20, **5 by default** since plan 14; a project made earlier keeps the value it has). Both anonymous pages use `max(3, kMinGroup)`, so 3 is a floor that no setting goes below:

- **trust:** a group (a month, or the whole window) is shown when at least that many **different authors** made its forecasts;
- **team analytics:** a group (a type, a component) is shown when at least that many **different people** worked on its issues.

A group below the bar is `hidden` and comes back **without a single number**: not the counts, not the shares. The count of people or issues
would tell that the group was small, which is what the rule hides. A total next to the groups (the trust page's `overall`) is made of the
shown groups only, and says how many groups were left out (`hiddenGroupCount`). In the profile, fewer than 5 samples gives
`insufficientData` and no numbers.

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

With `Seed:DemoFeedback=true` the demo project `DEMO` gets forecasts of five authors ([ADR 0013](adr/0013-demo-feedback-seed.md)). Three of the
authors are **invented** (`*.demo.local`; names that are not those of the demo tracker's directory) and **cannot sign in**: each is created with a
random password that is kept nowhere and never logged. Their forecasts follow the same rules as everybody's: only the author sees a forecast, the
pages show k-anonymous groups, and no answer, log line or journal entry carries a name, an address, a key of an issue or the text of a forecast (the seed
logs numbers only; a test searches the log of the whole start for the names, addresses and titles). The journal of the project shows the adding of the
invented authors as members (`member.added`) and nothing of their forecasts. The flag is refused in Production.

## Deleting data

- A **project** is deleted by `DELETE /projects/{id}` (team lead, plan 09): its issues, history, forecasts, runs and members go with it. The
  people of the connection (`tracker_person`) stay with the connection.
- A **user's link** is deleted by `DELETE /me/tracker-links/{projectId}` (or by a team lead).
- A **forecast** is not deleted by users (there is no endpoint); it goes with its project, and its link goes with `DELETE .../link`.
- A tracker account that must be erased (a report that an account was closed) is anonymized in one row: the account id becomes a hash and the
  link to a user is cut (`TrackerPerson.Anonymize`; docs/DATABASE.md, section 7).

## Whose time it is (plan 13, [ADR 0014](adr/0014-target-time-from-worklog.md))

The system takes only the **total** logged time of an issue; Jira does not tell it who logged how much, and the system does not ask (an entry of a
worklog names its author, which this system never reads). The profile of accuracy ("my accuracy") compares the estimate with the logged time of
the issues whose **assignee at completion** is the caller's confirmed account. The total of an issue may include time logged by other people
(a colleague helped, the assignee changed), so the profile can be biased toward or away from the person; it is not a measurement of one person's
work, and the interface must not present it as one. The profile stays private to its owner, and the team analytics keep their group size.

## The concept service (plan 14, [ADR 0015](adr/0015-cluster-forecast-engine.md))

By default a forecast compares the **words** of issues, entirely inside the system. A project may switch the text mode to `claude` (`PATCH
/projects/{id}/forecast-parameters`, `textMode: "claude"`, a team lead's explicit action; it is refused with `project.text_mode_unavailable` while the
server has no key). Then **the title and the description of the project's issues** (the description cut at 1 500 characters) and **of every new issue a user
forecasts** are sent to Anthropic's Messages API to extract up to eight normalized concepts per issue. What that means:

- It is a third party. The text leaves the system in a request to `api.anthropic.com` (or the configured `Anthropic:BaseUrl`). Whatever the project's own agreement with that
  vendor allows or forbids applies; the team lead should decide with that in mind. Nothing is sent while the mode is `words`.
- **Only the title and the description** are sent, with a position in a batch as the id: no issue key, no tracker id, no person, no project name, no component or label, no estimate.
- What comes back (the concepts) is stored in `issue_features.concepts` and, for a new issue, in `prediction.concepts`: eight short words, never the text.
- **The key** (`Anthropic__ApiKey`, an environment variable or user secrets) is never in a settings file, a log, a response or an audit entry. The client logs the status code and the attempt number
  and nothing else: no text, no answer, no header (`ClaudeConceptExtractorTests` searches every log it writes for the key and the text).
- A failure of the service never fails a sync or a forecast: the forecast is made by words and says why (`textMode.fallbackReason`).
- Switching back to `words` stops sending anything; the stored concepts stay (they are short and carry no text) and are used again if the mode is switched on again.
