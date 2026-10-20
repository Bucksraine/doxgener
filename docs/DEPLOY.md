# Выкладка на сервер

Как это устроено: один сервер с Ubuntu, на нём в Docker четыре части.

| Часть | Что делает |
| --- | --- |
| `web` (Caddy) | HTTPS-сертификаты, сайт на `doxgener.ru`, CRM на `app.doxgener.ru`, установщик на `doxgener.ru/download/` |
| `api` | Сервер CRM; при каждом запуске сам обновляет структуру базы (миграции) |
| `db` | PostgreSQL 16, данные на диске сервера |
| `backup` | Раз в сутки копия базы в `~/doxgener/backups`, хранятся 14 последних |

Файлы: `Dockerfile`, `docker-compose.prod.yml`, `deploy/Caddyfile`, `deploy/env.example`, `deploy/upload.sh`.

## Первый запуск

### 1. Сервер

Любой российский хостинг (данные клиентов по 152-ФЗ хранятся в России): Timeweb Cloud, Selectel, REG.RU, Яндекс Облако.
Конфигурация на старт: **Ubuntu 24.04, 2 ядра, 2 ГБ памяти, 40 ГБ диска** (≈900–1000 ₽/мес); при росте — 4 ГБ
без переустановки. При создании добавьте свой SSH-ключ
(на компьютере: `ssh-keygen`, затем содержимое файла `~/.ssh/id_ed25519.pub` вставить в панели хостинга).

Запишите IP-адрес сервера.

### 2. Домен → сервер (REG.RU → DNS-серверы и управление зоной)

Записи `A` для `@` и `www` замените на IP сервера и добавьте ещё одну:

| Тип | Поддомен | Значение |
| --- | --- | --- |
| A | `@` | IP сервера |
| A | `www` | IP сервера |
| A | `app` | IP сервера |

Записи почты (`MX`, `TXT mailru-domain` и др.) не трогайте.

### 3. Docker на сервере

```bash
ssh root@IP-сервера
curl -fsSL https://get.docker.com | sh
mkdir -p ~/doxgener
```

На сервере с 2 ГБ памяти добавьте файл подкачки — иначе сборка может не уместиться в память:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### 4. Настройки на сервере

На сервере создайте файл `~/doxgener/.env` по образцу `deploy/env.example`:

```bash
nano ~/doxgener/.env
```

Обязательно: `DOMAIN=doxgener.ru` и длинный `DB_PASSWORD`. Telegram и DaData — по желанию.
Сохранить в nano: Ctrl+O, Enter, Ctrl+X.

### 5. Выкладка (с вашего компьютера, в Git Bash в папке проекта)

```bash
pnpm run deploy:server root@IP-сервера
```

Первая сборка идёт 5–10 минут. Затем откройте `https://doxgener.ru` и `https://app.doxgener.ru`
(сертификат HTTPS появляется в первую минуту после того, как DNS указывает на сервер).

### 6. Первый вход

```bash
ssh root@IP-сервера
cd ~/doxgener
docker compose -f docker-compose.prod.yml exec api npx tsx scripts/admin.ts create-admin --email ваша@почта
```

Команда покажет пароль суперадмина один раз — сохраните его.

## Подключить новую фирму

```bash
docker compose -f docker-compose.prod.yml exec api npx tsx scripts/admin.ts create-firm --org "ООО «Баланс»" --owner anna@balans.ru --plan start
```

`--plan`: `start`, `business` или `own`. Команда выдаст ссылку-приглашение — отправьте её владельцу фирмы,
по ней он задаст пароль (ссылка действует 7 дней). Сотрудников владелец приглашает сам в настройках.

## Обновление (CRM дорабатывается — это основной сценарий)

1. Закоммитьте изменения (на сервер уходит только последний коммит).
2. `pnpm run deploy:server root@IP-сервера`

Сборка идёт на сервере, данные и резервные копии не трогаются, изменения базы применяются автоматически.
Перерыв в работе — несколько секунд, пока перезапускается API.

## Программа для Windows

Когда `app.doxgener.ru` открывается в браузере:

```bash
cd apps/desktop
DOXGENER_URL=https://app.doxgener.ru pnpm dist:win
scp dist/Doxgener-Setup-*.exe root@IP-сервера:~/doxgener/deploy/downloads/Doxgener-Setup.exe
```

После этого кнопка «Скачать» на сайте отдаёт установщик.

## Полезное

```bash
cd ~/doxgener
docker compose -f docker-compose.prod.yml ps            # что запущено
docker compose -f docker-compose.prod.yml logs -f api   # журнал сервера CRM
ls backups/                                             # резервные копии базы
```

Восстановить базу из копии (осторожно: заменит текущие данные):

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_restore -U postgres -d doxgener --clean < backups/doxgener-ГГГГ-ММ-ДД.dump
```

Копии лежат на том же сервере — раз в неделю скачивайте свежую к себе:
`scp root@IP-сервера:~/doxgener/backups/doxgener-*.dump .`
