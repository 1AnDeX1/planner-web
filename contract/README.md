# contract/

Тут лежить **копія контракту бекенду**; вручну нічого не редагувати.

- `planner.v1.json` — OpenAPI з `../planner-api/openapi/planner.v1.json`.
- `docs/` — `error-codes.md`, `forecasting.md`, `analytics.md`, `privacy.md`, `api.md`, `trackers.md`, `projects-admin.md` з `../planner-api/docs/` (які існують).

Оновлення: `npm run contract:update` (копіює файли й перегенеровує клієнт у `src/app/infrastructure/api/generated/`).

Якщо в контракті бракує поля чи ендпоінта — рядок у `docs/backend-requests.md` і питання в доповідь; бекенд із цього проєкту не змінюється.

До першого запуску `contract:update` ця тека містить лише цей файл.
