# API endpoints

<!-- Generated from the OpenAPI document by `ApiDocumentTests` (tests/Planner.WebApi.IntegrationTests/Contract). Do not edit by hand: change the code, run the test with UPDATE_SNAPSHOT=1, commit the result. -->

All paths are under `/api/v1`. The contract itself is `openapi/planner.v1.json`; errors are problem details with a stable `code` ([error-codes.md](error-codes.md)). *Role* is who may call the operation (membership and role are checked in the use case; anybody else gets `404`, or `403` when they are a member without the role). *Limit* is the rate-limit policy ([operations.md](operations.md)).

| Method | Path | operationId | Role | Plan | Limit |
|---|---|---|---|---|---|
| POST | `/auth/login` | `login` | anyone | 02 | auth (by address) |
| POST | `/auth/logout` | `logout` | anyone | 02 | auth (by address) |
| POST | `/auth/refresh` | `refreshSession` | anyone | 02 | auth (by address) |
| POST | `/auth/register` | `register` | anyone | 02 | auth (by address) |
| GET | `/connections` | `listConnections` | owner of the connection | 03 | global |
| POST | `/connections` | `createConnection` | signed-in user | 03 | global |
| DELETE | `/connections/{id}` | `deleteConnection` | owner of the connection | 03 | global |
| PUT | `/connections/{id}/credentials` | `replaceConnectionCredentials` | owner of the connection | 03 | global |
| GET | `/connections/{id}/projects` | `listConnectionProjects` | owner of the connection | 03 | global |
| PUT | `/connections/{id}/settings` | `updateConnectionSettings` | owner of the connection | 15 | global |
| POST | `/connections/{id}/test` | `testConnection` | owner of the connection | 03 | global |
| GET | `/me` | `getMe` | signed-in user | 02 | global |
| GET | `/me/accuracy` | `getMyAccuracy` | signed-in user | 10 | global |
| GET | `/me/tracker-links/{projectId}` | `getTrackerLink` | project member | 10 | global |
| PUT | `/me/tracker-links/{projectId}` | `putTrackerLink` | project member | 10 | global |
| DELETE | `/me/tracker-links/{projectId}` | `deleteTrackerLink` | project member | 10 | global |
| GET | `/me/tracker-links/{projectId}/candidates` | `searchTrackerPersons` | project member | 10 | forecast (by user) |
| GET | `/meta` | `getMeta` | anyone | 02 | global |
| GET | `/projects` | `listProjects` | signed-in user | 03 | global |
| POST | `/projects` | `createProject` | owner of the connection | 03 | global |
| GET | `/projects/{id}` | `getProject` | project member | 03 | global |
| DELETE | `/projects/{id}` | `deleteProject` | team lead | 09 | global |
| GET | `/projects/{id}/data-quality` | `getDataQuality` | team lead | 06 | global |
| GET | `/projects/{id}/facets` | `getFacets` | project member | 06 | global |
| GET | `/projects/{id}/forecast-parameters` | `getForecastParameters` | team lead | 09 | global |
| PATCH | `/projects/{id}/forecast-parameters` | `updateForecastParameters` | team lead | 09 | global |
| POST | `/projects/{id}/sync` | `startSync` | team lead | 06 | sync (by user) |
| GET | `/projects/{id}/sync-runs` | `listSyncRuns` | team lead | 06 | global |
| GET | `/projects/{id}/sync-schedule` | `getSyncSchedule` | team lead | 18 | global |
| PUT | `/projects/{id}/sync-schedule` | `updateSyncSchedule` | team lead | 18 | global |
| GET | `/projects/{projectId}/analytics/by-type` | `getTypeAnalytics` | project member | 18 | global |
| GET | `/projects/{projectId}/analytics/calibration` | `getCalibrationAnalytics` | project member | 18 | global |
| GET | `/projects/{projectId}/analytics/data-coverage` | `getDataCoverageAnalytics` | team lead | 18 | global |
| GET | `/projects/{projectId}/analytics/estimation` | `getEstimationAnalytics` | team lead | 10 | global |
| GET | `/projects/{projectId}/analytics/system-vs-human` | `getSystemVsHumanAnalytics` | team lead | 18 | global |
| GET | `/projects/{projectId}/audit` | `listAuditEntries` | team lead | 09 | global |
| GET | `/projects/{projectId}/backlog` | `getBacklog` | project member | 17 | forecast (by user) |
| GET | `/projects/{projectId}/forecast-input-options` | `getForecastInputOptions` | project member | 07 | global |
| GET | `/projects/{projectId}/forecasts` | `listForecasts` | author of the forecast | 07 | global |
| POST | `/projects/{projectId}/forecasts` | `createForecast` | project member | 07 | forecast (by user) |
| GET | `/projects/{projectId}/forecasts/export` | `exportForecasts` | author of the forecast | 18 | global |
| POST | `/projects/{projectId}/forecasts/from-backlog` | `createForecastFromBacklog` | project member | 17 | forecast (by user) |
| POST | `/projects/{projectId}/forecasts/from-backlog/batch` | `createForecastsFromBacklog` | project member | 17 | forecast (by user) |
| GET | `/projects/{projectId}/forecasts/{forecastId}` | `getForecast` | author of the forecast | 07 | global |
| PUT | `/projects/{projectId}/forecasts/{forecastId}/link` | `linkForecast` | author of the forecast | 10 | forecast (by user) |
| DELETE | `/projects/{projectId}/forecasts/{forecastId}/link` | `unlinkForecast` | author of the forecast | 10 | global |
| POST | `/projects/{projectId}/forecasts/{forecastId}/recalculate` | `recalculateForecast` | author of the forecast | 07 | forecast (by user) |
| POST | `/projects/{projectId}/forecasts/{forecastId}/tracker-issue` | `createForecastTrackerIssue` | author of the forecast | 15 | forecast (by user) |
| GET | `/projects/{projectId}/issues/search` | `searchIssues` | project member | 07 | forecast (by user) |
| GET | `/projects/{projectId}/issues/{issueId}` | `getIssue` | project member | 07 | global |
| GET | `/projects/{projectId}/members` | `listMembers` | team lead | 09 | global |
| POST | `/projects/{projectId}/members` | `addMember` | team lead | 09 | admin (by user) |
| PUT | `/projects/{projectId}/members/{userId}` | `changeMemberRole` | team lead | 09 | global |
| DELETE | `/projects/{projectId}/members/{userId}` | `removeMember` | team lead | 09 | global |
| GET | `/projects/{projectId}/overview` | `getProjectOverview` | project member | 18 | global |
| GET | `/projects/{projectId}/sprint-plans` | `listSprintPlans` | owner of the plan | 16 | global |
| POST | `/projects/{projectId}/sprint-plans` | `createSprintPlan` | project member | 16 | global |
| POST | `/projects/{projectId}/sprint-plans/preview` | `previewSprintPlan` | project member | 16 | sprintPreview (by user) |
| GET | `/projects/{projectId}/sprint-plans/{planId}` | `getSprintPlan` | owner of the plan | 16 | global |
| PUT | `/projects/{projectId}/sprint-plans/{planId}` | `updateSprintPlan` | owner of the plan | 16 | global |
| DELETE | `/projects/{projectId}/sprint-plans/{planId}` | `deleteSprintPlan` | owner of the plan | 16 | global |
| POST | `/projects/{projectId}/sprint-plans/{planId}/recompute` | `recomputeSprintPlan` | owner of the plan | 16 | global |
| GET | `/projects/{projectId}/tracker-links` | `listProjectTrackerLinks` | team lead | 10 | global |
| DELETE | `/projects/{projectId}/tracker-links/{userId}` | `revokeTrackerLink` | team lead | 10 | global |
| GET | `/projects/{projectId}/trust` | `getTrust` | project member | 10 | global |
| GET | `/system/ping` | `getSystemPing` | anyone | 01 | global |

66 operations.
