# planner-web

Веб-інтерфейс до Planner API: прогноз часу виконання задачі, аналоги, перерахунок, «Мої прогнози», аналітика довіри та керування проєктом. Frontend на Angular із шаровою архітектурою. Тести — `npm test` (юніт і компонентні) та `npm run test:e2e` (наскрізні й доступність).

## Вимоги

- **Node.js LTS** (версія в `.nvmrc`, зараз 26; Angular 22 вимагає `^22.22.3 || ^24.15.0 || >=26`) і npm. Перевірка: `node -v`.
- **.NET 8 runtime** — потрібен лише NSwag для генерації API-клієнта (`npm run api:gen`, `npm run contract:update`). Для збірки й запуску застосунку не потрібен.
- Бекенд `planner-api` лежить поруч (`../planner-api`) і запускається автором на `http://localhost:5080` (перевірка: `GET /api/v1/system/ping` → 200).
- Docker — лише для режиму контейнера.
- Глобальний `ng` не використовується (може бути застарілим): усе йде через npm-скрипти.

## Перший запуск

```bash
npm install
npm start
```

Застосунок: `http://localhost:4200/` (відкриє `/login`); публічна сторінка «Стан API» (відповідь `meta` реального бекенду) — `/status`.

## Режими запуску

| Режим | Команда | Що відбувається |
|---|---|---|
| Dev із бекендом | `npm start` | `ng serve` на `:4200`, `/api` проксіюється на `http://localhost:5080` (`proxy.conf.json`) |
| Dev із моком | `npm run start:mock` | Prism піднімає мок за контрактом на `:4010`, `ng serve` проксіює на нього (`proxy.mock.conf.json`); бекенд не потрібен. Мок повертає **випадкові** дані (`-d`) |
| Docker | `docker compose up --build` | багатоетапна збірка, nginx на `http://localhost:8080/`, `/api/` → `API_UPSTREAM` (за замовчуванням `http://host.docker.internal:5080`) |

API завжди same-origin за префіксом `/api/v1` (причини — `docs/adr/0003-same-origin-proxy-cookie.md`).

## Команди

| Команда | Що робить |
|---|---|
| `npm start` | dev-сервер `http://localhost:4200`, `/api` → `:5080` |
| `npm run start:mock` | dev-сервер + Prism-мок за контрактом |
| `npm run build` | продакшн-збірка з перевіркою бюджетів |
| `npm test` / `npm run test:coverage` | юніт- і компонентні тести (Vitest); друга команда пише звіт покриття в `coverage/` |
| `npm run test:e2e` | наскрізні тести й axe (Playwright) на чистій демо-БД: окремий compose-проєкт `planner-e2e`; потрібні Docker, зібраний образ `planner-api` і `E2E_PASSWORD` |
| `npm run traceability` | матриця «сценарій → тести» в `docs/traceability-frontend.md` |
| `npm run lint` | ESLint (TS і шаблони) |
| `npm run lint:arch` | межі шарів (`dependency-cruiser`) |
| `npm run lint:arch:selftest` | перевірка, що `lint:arch` справді ловить порушення |
| `npm run lint:i18n` | кирилиця поза `uk.json`, наявність ключів, переклади кодів помилок контракту |
| `npm run contract:update` | копіює контракт і документи з `../planner-api`, перегенеровує клієнт |
| `npm run api:gen` | лише перегенерація клієнта з `contract/planner.v1.json`: NSwag пише один `api.ts`, `scripts/split-generated-client.mjs` розкладає його на файли (клієнт на тег, файл на DTO) |
| `npm run check:tokens` | кольори лише в `src/styles/_tokens.scss` |
| `npm run screenshots` | знімки екрана для диплома в `docs/screenshots/light/` і `dark/` |
| `npm run format` | Prettier для коду |

## Як оновити контракт

```bash
npm run contract:update
```

Скрипт копіює `../planner-api/openapi/planner.v1.json` у `contract/` і наявні `error-codes.md`, `forecasting.md`, `analytics.md`, `privacy.md`, `api.md`, `trackers.md`, `projects-admin.md`, `api-changelog.md` у `contract/docs/` (якщо якогось файлу в бекенді немає, його пропускають із повідомленням), потім запускає NSwag. Папки `contract/` і `src/app/infrastructure/api/generated/` вручну не редагуються. Якщо після оновлення не компілюється код — правки робляться в адаптерах і мапері `infrastructure/api/adapters/`.

## Docker і заголовки безпеки (CSP)

```bash
docker compose up --build -d
```

Застосунок: `http://localhost:8080`. nginx шле CSP (`script-src 'self'`, `'unsafe-inline'` лише для стилів), `nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy`; HSTS закоментовано (вмикати лише за TLS). Як перевірити заголовки — `docs/build-and-checks.md`.

Зупинити й видалити контейнер (без `-v`):

```bash
docker compose down
```

Ліміти бекенду рахуються за IP, а за nginx усі користувачі мають одну адресу: `docs/open-questions.md`, розд. 5.

## Знімки екрана для диплома

```bash
npm run screenshots
```

Скрипт `scripts/screenshots.mjs` робить 36 знімків з послідовними іменами `01…36` (`22` і `23` — низ форми з вимкненим і ввімкненим «Я впевнений у задачі», `24` — виключені аналоги після перезавантаження сторінки, `25`–`29` — планування спринту: вибір із беклогу, редактор, задачі з межею рекомендації, результат, список планів; `30`–`36` — «Огляд», «Калібрування» (два кадри), «Дані», «Система проти людини», розклад синхронізації й «Огляд» у світлій темі) (1440×900, `deviceScaleFactor: 2`; кожен кадр у двох темах, `36` світлий в обох; локаль `uk-UA`, пояс `Europe/Kiev`; запускається встановлений Chrome, інакше Edge, з `--lang=uk`, щоб поля дати були `дд.мм.рррр`) у `docs/screenshots/light/` і `docs/screenshots/dark/` лише з демо-даних (`lead@demo.local`, пароль — змінна середовища `E2E_PASSWORD`; знімок `18-profile-accuracy-insufficient` — від `dev@demo.local` в окремому контексті браузера, тобто другий вхід): форма й результат прогнозу, група схожих задач і розбивка схожості, аналоги, діалог виключення, «Було → стало», відмова на `SMALL`, «Мої прогнози», профіль точності (з даними й без), «Чи можна довіряти», «Оцінювання в команді» (також `SMALL` з прихованими групами), параметри прогнозу («Основні», «Додатково», режим тексту), журнал змін, а також «Підключення» з перемикачем створення задач (`19`), блок «Фактичний результат» (`20`) і діалог створення задачі (`21`). Для `20` і `21` скрипт **підставляє** `capabilities.supportsIssueCreation: true` у відповідь, яку отримує сторінка (дозвіл у демо-даних не вмикається), і блокує запит створення задачі. Створює лише прогнози (також із відкритих задач беклогу `DEMO`) та один план спринту, який сам і видаляє; більше нічого не видаляє й не зберігає; режим тексту лише показує, не перемикає. Вибраний проєкт живе лише в контексті браузера прогону й нічого не зберігає в застосунку. Після входу скрипт чекає «Огляд» і на кожному знімку за входом перевіряє, що в меню є «Огляд» і «Планування спринту». Прапорець: `--base-url <адреса>` (наприклад, `-- --base-url http://localhost:8080` проти контейнера, тоді на знімках продакшн-збірка). У підсумку скрипт попереджає про знімки, порожні через брак демо-даних (`docs/open-questions.md`, розд. 7). Бекенд має працювати; скрипт сам стежить за лімітами бекенду на `/auth/*` і прогнози.

## Питання до бекенду

Бракує поля чи ендпоінта — рядок у `docs/backend-requests.md` (дата, план, що потрібно, тимчасове рішення) і питання в доповідь. Бекенд із цього проєкту не змінюється.

## Документація

Карта документів — [`docs/README.md`](docs/README.md). Головне: [`docs/architecture.md`](docs/architecture.md) (шари, потік даних, сесія, помилки, приватність), [`docs/user-guide.md`](docs/user-guide.md) (як користуватися), [`docs/build-and-checks.md`](docs/build-and-checks.md) (перевірки, Docker і CSP, розміри збірки), [`docs/open-questions.md`](docs/open-questions.md) (обмеження й відкриті питання), [`docs/demo-script.md`](docs/demo-script.md) (сценарій демонстрації), [`docs/acceptance.md`](docs/acceptance.md) (приймальна перевірка), [`docs/adr/`](docs/adr/) (ADR 0001–0016), [`plans/00-architecture.md`](plans/00-architecture.md) (повний опис архітектури).
