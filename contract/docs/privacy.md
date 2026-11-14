# Privacy

What Planner collects about people, what it keeps, who can see what, and the one risk that is accepted on purpose. The reasons are in
[ADR 0011](adr/0011-analytics-privacy.md); the definitions of the numbers are in [analytics.md](analytics.md).

## What is collected and what is stored

| Data | Source | Stored as | Never stored or logged |
|---|---|---|---|
| Who worked on an issue (assignee, authors of changes) | the tracker, at import | `tracker_person` rows: the tracker's **account id** (an opaque string, no name, no e-mail), a bot flag; issues point to the row (`primary_person_id`, intervals, raw history) | names, e-mail addresses |
| Which tracker account is which user | the user, by hand (`PUT /me/tracker-links/{projectId}`) | `tracker_person.linked_user_id` | the proof of identity (there is none, see below) |
| People found by the search "pick yourself" | the tracker, on request (`GET /me/tracker-links/{projectId}/candidates`) | **nothing**: the names are passed to the user and forgotten | the names, and the text that was typed (the request is logged by path only) |
| Forecasts of a user and what they linked them to | the user | `prediction`: the text of the new issue, the result, the key of the linked issue, the actual time | — |
| Actual time of a linked issue | the import (it is the active time of the issue, already stored) | `prediction.actual_active_minutes` | — |
| What users did | the application | `audit_log` | the text of forecasts, notes, names, accounts, secrets |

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

## Small groups

`kMinGroup` is a forecast parameter of the project (3 to 20, 3 by default). Both anonymous pages use `max(3, kMinGroup)`:

- **trust:** a group (a month, or the whole window) is shown when at least that many **different authors** made its forecasts;
- **team analytics:** a group (a type, a component) is shown when at least that many **different people** worked on its issues.

A group below the bar is `hidden` and comes back **without a single number**: not the counts, not the shares. The count of people or issues
would tell that the group was small, which is what the rule hides. A total next to the groups (the trust page's `overall`) is made of the
shown groups only, and says how many groups were left out (`hiddenGroupCount`). In the profile, fewer than 5 samples gives
`insufficientData` and no numbers.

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

## Deleting data

- A **project** is deleted by `DELETE /projects/{id}` (team lead, plan 09): its issues, history, forecasts, runs and members go with it. The
  people of the connection (`tracker_person`) stay with the connection.
- A **user's link** is deleted by `DELETE /me/tracker-links/{projectId}` (or by a team lead).
- A **forecast** is not deleted by users (there is no endpoint); it goes with its project, and its link goes with `DELETE .../link`.
- A tracker account that must be erased (a report that an account was closed) is anonymized in one row: the account id becomes a hash and the
  link to a user is cut (`TrackerPerson.Anonymize`; docs/DATABASE.md, section 7).
