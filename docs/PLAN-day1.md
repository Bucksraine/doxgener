# План дня 1 — фундамент (утверждён 2026-10-18)

Основа — раздел 13 ТЗ, «День 1». Один пункт — один коммит, после каждого: тесты + проверка руками.

## 0. Принятые решения

- Окружение без Docker: PostgreSQL 16 локально, тестовая БД — отдельная база (`doxgener_test`) в том же сервере. docker-compose.yml всё равно кладём — для VPS и тех, у кого Docker есть.
- В день 1 — API, страница входа и минимальные экраны клиентов и шаблонов (пункт 9, режется первым).
- Отличия схемы от ТЗ (раздел 2 ниже) утверждены; ИНН в карточке клиента обязателен.
- `{N}` сбрасывается каждый год: в `organizations` добавлено `numbering_year`; при генерации, если год сменился, `next_number` = 1.
- Кэш DaData и счётчик неудачных входов — в памяти процесса за интерфейсом (позже можно заменить на Postgres/Redis).
- Приглашения и сброс пароля — ссылкой, которую владелец/суперадмин пересылает сам; почта — позже.

## 1. Структура репозитория

```
doxgener/
├─ CLAUDE.md
├─ docs/TZ.md, docs/PLAN-day1.md, docs/img/
├─ docker-compose.yml          # postgres:16 — опционально (локально Docker нет)
├─ .env.example                # DATABASE_URL, TEST_DATABASE_URL, SESSION_SECRET, DADATA_API_KEY, DADATA_SECRET, STORAGE_DIR
├─ pnpm-workspace.yaml, package.json, tsconfig.base.json, .editorconfig, .gitignore
├─ packages/core/              # чистый TS, без I/O
│  └─ src/
│     ├─ variables.ts          # системный словарь (раздел 8)
│     ├─ validate/             # inn, kpp, ogrn, bik, account
│     ├─ decline/              # ФИО (petrovich) + словарь должностей, инициалы
│     ├─ money.ts              # сумма прописью
│     ├─ date.ts               # дата текстом
│     ├─ merge.ts              # manual > client_db > dadata
│     └─ index.ts
│  └─ test/*.test.ts
├─ apps/api/
│  ├─ prisma/schema.prisma, prisma/migrations/, prisma/seed.ts
│  └─ src/
│     ├─ app.ts (createApp без listen — для supertest), server.ts
│     ├─ db.ts, config.ts
│     ├─ middleware/  session.ts, requireAuth.ts, requireRole.ts, orgScope.ts, errors.ts
│     ├─ modules/     auth/, users/, clients/, templates/, lookup/ (DaData)
│     ├─ lib/         audit.ts, storage.ts (диск), rateLimit.ts, cache.ts
│     └─ test/        helpers (makeDocx, loginAs, resetDb), *.test.ts
└─ apps/web/
   └─ src/  main.tsx, api.ts, pages/Login.tsx (+ экраны — см. вопрос 1)
```

`packages/core` подключается в api и web как workspace-пакет (`"main": "src/index.ts"`; api в dev — через tsx, сборка api — tsup).

## 2. Prisma-схема (таблицы раздела 9, snake_case через @map/@@map, uuid)

| Таблица | Поля (кратко) | Ключи / индексы |
| --- | --- | --- |
| organizations | id, name, plan (start/business/own), limits JSONB {users, templates}, exec_details JSONB, numbering_mask (деф. `{YYYY}/{N}`), next_number, **numbering_year**, created_at | — |
| users | id, organization_id **NULL у суперадмина**, email, password_hash (пользователь создаётся только при принятии приглашения, поэтому NOT NULL), name, role (owner/staff/superadmin), status (active/disabled), last_login_at, created_at | unique(email) |
| invites | id, organization_id, email, role, **kind (invite/password_reset)**, token_hash, expires_at, used_at, created_by, created_at | index(token_hash) |
| clients | id, organization_id, type (ooo/ip), inn, name, **search** (нижний регистр, ё→е — поиск без зависимости от локали Postgres), data JSONB, sources JSONB, created_at, updated_at | **unique(organization_id, inn)**, index(organization_id, name) |
| custom_fields | id, organization_id, key, label, type (text/number/date/money), created_at | unique(organization_id, key) |
| templates | id, organization_id, name, doc_kind, client_type (ooo/ip/any), current_version_id, field_settings JSONB, archived, created_at | — |
| template_versions | id, template_id, **organization_id**, file_path, tags JSONB, uploaded_by, uploaded_at | index(template_id) |
| documents | id, organization_id, template_version_id (Restrict), client_id (**SetNull**), number, doc_date, data JSONB, file_path, created_by, created_at | **index(organization_id, number), НЕ unique** |
| audit_log | id, organization_id **NULL для действий суперадмина/неудачного входа**, user_id NULL, action, entity, entity_id, meta JSONB, created_at | index(organization_id, created_at) |
| **sessions** (10-я) | id (sha256 токена), user_id, acting_organization_id NULL (вход «от имени», F-20), expires_at, last_seen_at, ip, user_agent, created_at | index(user_id) |

Таблица documents создаётся в день 1 (миграция одна на всю схему), эндпоинты к ней — в день 2.

## 3. Порядок задач (коммиты)

1. **Каркас**: pnpm-монорепо, tsconfig, docker-compose (dev+test БД), Vitest во всех пакетах, `apps/api` с `/api/health`, `apps/web` со страницей входа (пока без логики).
2. **Схема + seed**: schema.prisma, первая миграция, seed: суперадмин; «Демо-Бухгалтерия» (тариф Старт, реквизиты exec_*, owner + staff); «Фирма Б» (owner + 1 клиент + 1 шаблон — для тестов изоляции); 5 клиентов Демо (3 ООО, 2 ИП, валидные реквизиты). Шаблоны-демо — день 2.
3. **packages/core по TDD** (тесты — раздел 4).
4. **Авторизация F-1**: сессии в Postgres, cookie httpOnly + SameSite=Lax (+Secure в prod), argon2; `POST /api/auth/login|logout|invite/accept`, `POST /api/auth/password-reset/accept`, `GET /api/me`; лимит 5 неудачных входов за 15 мин (email+IP); отключённый пользователь — сессии гасятся; `requireRole`; `orgScope` — orgId только из сессии, чужая запись → 404; audit (login, login_failed, logout, invite_*, password_reset). Веб: страница входа и «задать пароль по ссылке» работают.
5. **Сотрудники F-3**: `GET/POST /api/org/users`, `PATCH /api/org/users/:id` (роль, отключение), приглашение возвращает ссылку; сброс пароля сотруднику — owner создаёт ссылку `kind=password_reset`. Лимит тарифа: активные + неистёкшие приглашения ≤ limits.users → 409/422.
6. **DaData F-19**: `GET /api/lookup/inn/:inn`, `GET /api/lookup/bik/:bik`; таймаут 3 с, кэш 24 ч, без ключа/ошибка → `{available:false}`; маппинг ответа в ключи словаря (`client_*`), статус ликвидации → warning.
7. **Клиенты F-4/F-5/F-6**: список (поиск по названию и ИНН, фильтр ooo/ip), карточка (data + sources), создание, изменение, удаление (только owner); повторный ИНН (POST и PATCH) → 409 `{existingClientId}`; sources пересчитываются через `merge` из core.
8. **Шаблоны F-8/F-9/F-10**: `POST /api/templates/inspect` (без сохранения; docxtemplater + InspectModule → знакомые/новые/ошибки с фрагментом текста), `GET/POST /api/templates`, `GET/PATCH /api/templates/:id` (настройки, archived = «удалить»), `POST /api/templates/:id/versions` (новый файл, настройки сохраняются, старые версии остаются), custom_fields для новых переменных, лимит limits.templates. Загрузка: multer, ≤10 МБ, только .docx. Файлы — `STORAGE_DIR/{orgId}/templates/{uuid}.docx`, наружу только через API.
9. *(если утвердишь, вопрос 1)* **Веб-экраны клиентов и шаблонов** минимально: список, карточка, загрузка с результатом разбора.

## 4. Тесты

**packages/core (юнит):**
- ИНН 10/12 с контрольными разрядами (валид/невалид/буквы/длина), КПП 9 символов, ОГРН 13 / ОГРНИП 15 с контрольным разрядом, БИК 9 цифр, р/с 20 цифр + ключ с БИК, к/с 20 цифр, начинается с 301, + ключ с БИК.
- Сумма прописью: 0; 1/2/5 рублей; 11–19; 21; 1000 (одна тысяча); 2000 (две тысячи); 1 000 000; 150 000,50 → «150 000 (Сто пятьдесят тысяч) рублей 50 копеек»; копейки 01/00.
- Дата текстом: 2026-10-18 → «18» октября 2026 г.; все 12 месяцев в родительном.
- Склонение: «Генеральный директор Иванов Иван Иванович» → «Генерального директора Иванова Ивана Ивановича»; женское ФИО (Петрова Анна Сергеевна → Петровой Анны Сергеевны); «Индивидуальный предприниматель» → «Индивидуального предпринимателя»; незнакомая должность — без изменений; инициалы «И.И. Иванов».
- Словарь: ключи уникальны; у каждого есть группа и подпись; вычисляемые помечены и не попадают в форму.
- merge: manual > client_db > dadata; пустая строка в manual = «не введено»; sources отражают победителя.

**apps/api (Vitest + supertest, отдельная тестовая БД):**
- auth: успешный вход/выход, неверный пароль, 6-я попытка → 429, отключённый пользователь, просроченное/использованное приглашение, сброс пароля, `/api/me` без сессии → 401.
- **isolation.test.ts** (параметрический): пользователь фирмы А получает 404 на GET/PATCH/DELETE клиента, шаблона и версии шаблона фирмы Б; `organizationId` в теле игнорируется (клиент создаётся в своей фирме). Документы и файлы документов добавляются в эту же таблицу в день 2, когда появятся эндпоинты.
- роли: staff → 403 на приглашение, удаление клиента, загрузку/правку шаблона; суперадмин без «входа от имени» → 403 на данные фирм.
- лимиты тарифа: 4-й пользователь и 6-й шаблон на «Старте» → отказ.
- дубль ИНН → 409 с id существующего клиента.
- DaData с моками fetch: успех, таймаут > 3 с → available:false, нет ключа → available:false, второй запрос берётся из кэша.
- шаблоны: незакрытый тег → 422 с фрагментом; знакомые/новые разделяются верно; новая версия не меняет field_settings и не трогает старые версии.
- Тестовые .docx собирает хелпер `makeDocx(xmlBody)` через PizZip.
