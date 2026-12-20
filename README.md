## Обновление 1.5.7

В модпак 1.1.6 входит VSG-Cosmetics 1.0.5. В гардеробе появились режимы движения.
«Бездна» получила кристаллическую модель с отдельными плечевыми креплениями.
Все четыре пары крыльев анимированы. Корона реагирует на шаги, бег, прыжок и приземление.

## Обновление 1.5.6

Входит модпак 1.1.5 с VSG Menu 1.0.2 и VSG-Cosmetics 1.0.4.
Лаунчер подключается к `createwelt.play.ski` после закрытия экрана загрузки и обратного отсчёта.
Esc отменяет подключение. При сетевом тайм-ауте до входа возможен один повтор.
[Сервис обмена косметикой](services/cosmetics/README.md) разворачивается отдельно.
[Изменения моделей](docs/cosmetics-transfer.md) и [проверка сборки](scripts/verify-pack.mjs).

Источник базовых модов — соседняя папка `моды`. Из 59 JAR 57 совпадают побайтово.
Для Sable 2.0.6 исправлены разделители путей ZIP. Содержимое всех 915 файлов сохранено.
Клиентский VSG-Cosmetics обновлён с 1.0.2. Дополнительно включены только VSG Menu,
BadOptimizations, EntityCulling и ImmediatelyFast. Команда `node scripts/verify-pack.mjs`
проверяет набор, контрольные суммы и структуру Sable.
Обновление сохраняет предыдущие управляемые файлы в `game/backup` и не удаляет моды,
которые игрок установил вручную.

# VSG-CreateWelt Launcher

Десктопный лаунчер для Minecraft **1.21.1 / NeoForge** с offline-авторизацией, сборкой CreateWelt, встроенным бустом, поиском модов (Modrinth + CurseForge) и клиентским античитом с Ed25519-подписью.

- Сервер по умолчанию: `createwelt.play.ski:25565`
- Платформа: Windows x64
- Режим авторизации: offline (Mojang/Microsoft не используются)
- Язык интерфейса: русский

## Почему Electron + Node.js

Выбран **Electron + React + Node.js**, античит собран отдельным **C#/.NET 8** исполняемым файлом.

Причины:

1. **Скорость и качество UI.** Требуется современный тёмный интерфейс с анимациями, фонами, карточками модов и кастомным заголовком окна. React/Tailwind даёт это быстрее и предсказуемее, чем WPF, и без бинарной зависимости от установленного .NET.
2. **Один язык для всей логики лаунчера** (загрузка Java/Minecraft/NeoForge, bcrypt, Modrinth/CurseForge, IPC). Node 20+ внутри Electron имеет `fetch`, `crypto` с Ed25519 и удобную работу с файлами.
3. **Упаковка.** `electron-builder` собирает NSIS-инсталлятор и portable `.exe` одной командой; при необходимости portable-сборка дополнительно архивируется в `.zip`.
4. **Античит отдельным процессом.** Требование «отдельный исполняемый файл + самопроверка» выполнено отдельной программой на C#. Она публикуется как self-contained single-file `.exe`, не требует установленного .NET и не зависит от Node/Electron.
5. **Альтернативы.** Tauri требует Rust-тулчейн (не установлен), WPF усложняет анимации и кроссплатформенный рендер, Python/PyQt6 требует Python-рантайма и хуже упаковывается.

## Возможности

- Первый запуск: сплэш с прогрессом и фоновым артом, скачивание Java 21, Minecraft 1.21.1, NeoForge, ассетов, сборки и античита. Повторные запуски используют кэш.
- Главное окно: тёмный UI, HUD аккаунта с аватаром, ником, offline-UUID (копирование), датами входа и быстрым переключением аккаунтов, RAM-слайдер, сервер, статус сервера, античит, кнопка «ИГРАТЬ».
- Первый вход: полноэкранный экран аккаунта (карточка входа + арт VSG), регистрация ника и пароля, быстрый вход в сохранённые аккаунты, «Продолжить без входа».
- Offline-аккаунты: ник + bcrypt-пароль, несколько аккаунтов, автологин, offline-UUID (`UUID.nameUUIDFromBytes("OfflinePlayer:<nick>")`). Менеджер аккаунтов: профиль, аватар по нику, копирование UUID, даты входа, смена пароля, переключение и удаление.
- Автоподключение: `--quickPlayMultiplayer createwelt.play.ski:25565` + `lastServer` в `options.txt` (главное меню пропускается).
- Вкладка «Моды»: каталог в три колонки (источники / список-строки / панель деталей), вкладки «Каталог», «Установленные», «Сборки». Источник «Все» с дедупликацией, поиск, фильтры 1.21.1 / NeoForge и категории, сортировка, версии с выбором, зависимости (обязательные/необязательные), установка с реальным прогрессом в нижней полосе, проверка и установка обновлений, конфликты (Sodium/Embeddium + Sable/Veil), удаление, сборки/инстансы, рекомендуемые оптимизаторы. Ключ CurseForge вводится маскированно, проверяется и хранится локально; Modrinth работает без ключа.
- Вкладка «Буст»: JVM-флаги G1GC, render distance, частицы/облака/графика/анимации/VSync, высокий приоритет процесса, очистка кэша, авто-ОЗУ, пресеты «Максимум FPS / Баланс / Качество».
- Античит: Defender (проверка файла, SHA-256, Ed25519, self-test, challenge-response) + сканирование модов, удаление/карантин, отчёт, whitelist.
- Настройки: ОЗУ, JVM-аргументы, Java, папка игры, адрес сервера, окно, CurseForge-ключ, обновление blocklist, проверка целостности, переустановка сборки.
- Раздел «Обновления»: история версий из `changelog.json`, бейдж New и попап «Что нового» после обновления.
- Раздел «Стиль»: 3D-превью официального Стива с вторым слоем и объёмной косметикой (skinview3d), загрузка скина/плаща (CustomSkinLoader), клиентская косметика VSG-Cosmetics и управление совместимыми шейдерами (Sable + Veil 4.6.0 + Sodium + Iris).
- Палитра v1.5.4: холодный графит, циан/бирюза, кастомный SVG-курсор и микроанимации.
- Логи: `%APPDATA%\VSG-CreateWelt\logs\launcher.log`, `error.log`, `game-<timestamp>.log`.

## FPS-буст: что реально применяется

Буст проверен на запущенном клиенте: параметры присутствуют в командной строке Java, в `options.txt` и применяются до старта.

**JVM:** G1GC-набор, отключение явного GC, `G1NewSizePercent`/`G1MaxNewSizePercent`, `G1HeapRegionSize=8M`, `G1ReservePercent=20`, `MaxTenuringThreshold=1`, `PerfDisableSharedMem`, `-Dsun.java2d.nodedraw`-не требуется; процесс Java получает `HIGH_PRIORITY_CLASS`.

**Графика (`Максимум FPS`):** render distance 6, simulation distance 8, entity distance 0.5, AO off, particles minimal, clouds off, fast graphics, entity shadows off, biome blend 0, mipmap 0, VSync off, maxFps 260, GUI scale 2.

**Оптимизаторы (7 клиентских модов, уже в сборке):** EntityCulling, ModernFix, ImmediatelyFast, BadOptimizations, Clumps, Saturn, FerriteCore. Кнопка «Установить оптимизаторы» на вкладке «Буст» доустанавливает их из Modrinth, если пользователь удалил файлы.



JVM-флаги сами по себе дают умеренный прирост; основной эффект — от связки «render/simulation distance + AO/particles/clouds + отсечение сущностей + ImmediatelyFast/ModernFix + high priority». Название «сильный буст» не означает магию: тяжёлая сборка Create по-прежнему нагружает CPU.

## Кастомное главное меню Minecraft

Клиентский мод `mods-src/vsg-menu` (NeoForge 1.21.1, modId `vsgmenu`) заменяет ванильный `TitleScreen`:

- 4 фоновых арта из `resources/backgrounds`, смена каждые 15 секунд с плавным кроссфейдом и эффектом появления;
- тёмная glass-панель справа и кнопки справа: «Одиночная игра», «Сетевая игра», «Настройки», «Моды», «Выйти из игры»;
- кастомные кнопки с hover-свечением, акцентными полосами и анимацией;
- логотип VSG, ник из лаунчера, адрес сервера, текущий FPS, render distance и выбранный пресет буста (передаются через `-Dvsg.*`);
- анимированные частицы, градиенты, виньетка и адаптивная вёрстка (compact-режим для маленьких окон);
- кнопка «Моды» открывает NeoForge ModListScreen, «Выйти» — подтверждение.

Скриншот: `docs/menu-preview.png`.

![Кастомное главное меню](docs/menu-preview.png)

Сборка мода (Gradle wrapper уже в проекте):

```bat
npm run build:menu
```

Скрипт конвертирует фоны в PNG, собирает jar и копирует его в `resources/modpack/mods` и в текущий инстанс. Требуется JDK 21: скрипт автоматически использует `%APPDATA%\VSG-CreateWelt\runtime\jre21`.

## Быстрый старт (разработка)

Требования: Windows 10/11 x64, Node.js 20+ (проверено на 26), .NET 8 SDK (для античита), интернет.

```bat
cd "D:\website\createwiet-111\Лаунчер\VSG-Launcher"
npm install
npm run keys:init          :: создать локальную пару Ed25519 (один раз)
npm run build:anticheat    :: dotnet publish -> build\anticheat\VSG-Anticheat.exe
npm run sign               :: подписать античит и blocklist
npm run build:renderer
npm start
```

Режим с горячей перезагрузкой:

```bat
npm run dev
```

Полная сборка инсталлятора и portable:

```bat
npm run dist
```

Результат: `dist\VSG-CreateWelt-1.5.6-x64.exe` (NSIS-инсталлятор), `dist\VSG-CreateWelt-1.5.6-portable.exe` (portable).

`npm run dist` выполняет: подготовку ресурсов → сборку renderer → генерацию ключей (если их нет) → сборку и подпись античита → сборку updater.exe → electron-builder.

## Данные пользователя

Всё хранится в `%APPDATA%\VSG-CreateWelt\`:

```
launcher.json            настройки (ОЗУ, Java, server, boost, anticheat.signature)
accounts.json            аккаунты (bcrypt-хэши)
instances\CreateWelt\game\   папка игры: mods\, config\, options.txt, modlist.json
runtime\jre21\           портативная Java 21
cache\assets\            ассеты Minecraft (objects/indexes)
cache\minecraft\         versions\, libraries\ (установка NeoForge)
cache
atives\           распакованные нативы LWJGL
cache\downloads\         временные загрузки (Java zip, установщик NeoForge)
anticheat\               VSG-Anticheat.exe, подписи, blocklist, whitelist, quarantine\, отчёты
logs\                    launcher.log, error.log, game-*.log
```

Папку игры можно сменить в настройках (поле «Папка игры»).

## Как поменять сервер

В интерфейсе: **Настройки → Игра → Адрес сервера / Порт**. Значения сразу используются для пинга, `lastServer` и `--quickPlayMultiplayer`. Пересборка не нужна.

## Как обновлять blocklist

1. На сервере обновлений разместите `blocklist.json` формата:

```json
{
  "version": 2,
  "updatedAt": "2026-12-17T00:00:00Z",
  "entries": [
    {
      "sha256": "…",
      "sha1": "…",
      "filename": "xray-1.21.1-neoforge.jar",
      "modid": "xray",
      "platform": "neoforge",
      "version": "1.21.1",
      "category": "xray",
      "reason": "X-Ray",
      "severity": "critical"
    }
  ]
}
```

2. Подпишите его приватным ключом сборки (тем же, что подписывает античит) и положите рядом `blocklist.json.sig` (base64 Ed25519-подпись байт JSON). Скрипт подписи: `scripts/sign-anticheat.mjs` (подписывает `resources/anticheat/blocklist.json`).
3. В лаунчере: **Настройки → Безопасность → URL blocklist (JSON + .sig)** и кнопка «Обновить blocklist». Лаунчер скачает оба файла, проверит Ed25519-подпись встроенным публичным ключом и только затем заменит список.

Записи с `severity: critical` удаляются сразу; `warning` — перемещаются в карантин; пустые хэши означают сопоставление по имени файла/modid (карантин). Стартовый список содержит 60+ записей по категориям, но **без реальных SHA-256** — их нужно добавлять с сервера обновлений, чтобы включить мгновенное удаление по хэшу.

## Подпись античита (Ed25519)

```bat
npm run keys:init   :: keys\launcher-private.pem + launcher-public.pem
npm run build:anticheat
npm run sign
```

- Приватный ключ: `keys\launcher-private.pem` — **никогда не распространяйте**. В репозиторий он не входит (см. `.gitignore`).
- Публичный ключ вшивается в лаунчер: `src/main/keys.js` (генерируется `keys:init`).
- `npm run sign` создаёт `resources/anticheat/anticheat.json` (`sha256`, `signature`, `version`) и `VSG-Anticheat.exe.sig`, копирует подписанный `.exe` в `resources/anticheat`, а также подписывает `blocklist.json`.

Подробности и модель угроз — в [docs/anticheat.md](docs/anticheat.md).

## Тесты

```bat
npm test
```

Покрытие:

- offline-UUID (совпадение с Java `nameUUIDFromBytes`), валидация ника;
- Ed25519 подпись/проверка, подмена данных;
- токенизация JVM-аргументов;
- схема `blocklist.json` (60+ записей, категории) и `modlist.json`;
- подпись `anticheat.json` и совпадение SHA-256 с `.exe`;
- интеграционные тесты античита: self-test с nonce, блокировка при неверном SHA-256, карантин читерского файла по имени и сохранность легитимного мода;
- дефолты (сервер, порт, RAM, обязательный Defender).

## Приёмка (ручной сценарий)

1. Чистая машина → установка → первый запуск → сплэш 0–100% → Java/Minecraft/NeoForge/сборка скачаны.
2. Регистрация ника/пароля.
3. Настройка ОЗУ.
4. Установка мода из Modrinth (например, JEI).
5. Включение буста «Баланс».
6. «ИГРАТЬ» → Defender → сканирование → Minecraft 1.21.1 NeoForge → автоподключение к `createwelt.play.ski:25565`.
7. Негативные проверки: удалить `VSG-Anticheat.exe` → запуск заблокирован; подменить бинарник → блок; пустой файл с тем же именем → блок; подделать `last_run.log` → блок (nonce одноразовый); положить `xray-1.21.1-neoforge.jar` в `mods/` → карантин, запуск продолжается.

## Ограничения и принятые решения

- **Java.** Промпт требует Temurin. Лаунчер сначала пробует Temurin/Adoptium API, но при скорости ниже 100 КБ/с после 20 секунд переключается на Amazon Corretto 21 (тоже OpenJDK 21, совместим). Это защищает пользователей от «зависшей» загрузки. В тестовой среде Adoptium отдавал ~50 КБ/с, Corretto — ~1.3 МБ/с.
- **Автоподключение.** В 1.21.1 у клиента больше нет `--server/--port`; используется поддерживаемый `--quickPlayMultiplayer host:port` + `lastServer` в `options.txt`.
- **Blocklist.** Реальные SHA-256 читов недоступны офлайн, поэтому стартовый список использует имена файлов/modid и `severity: warning` (карантин). Обновление с сервера добавляет хэши и `critical`.
- **Whitelist.** Пользовательские записи требуют явного подтверждения в UI (`confirmed: true`); серверные whitelist-файлы могут быть подписаны тем же ключом и проверяются по подписи. Полноценная подпись whitelist на стороне пользователя невозможна без приватного ключа — это осознанное ограничение.

- **CurseForge.** Без API-ключа поиск недоступен (показывается предупреждение), работает только Modrinth. При `downloadUrl == null` выводится предложение скачать вручную.
- **Автообновление лаунчера.** При старте и по расписанию проверяется подписанный latest.json. Параметры `updates.auto_check` и `updates.check_interval_minutes` задают фоновые проверки (по умолчанию раз в час). В поле адреса можно указать GitHub owner/repo, ссылку на репозиторий или адрес манифеста. Если прямая ссылка на релиз недоступна, лаунчер запрашивает файл через GitHub API. После подтверждения скачивается NSIS или portable для текущего способа запуска. Подпись Ed25519 и SHA-256 обязательны. Для portable обновляется исходный EXE, включая переименованные файлы.

- **Античит — только клиентская защита.** Серверные плагины не затрагиваются.
- **Пути.** `C:\Users\Миша\...` нигде не хардкодится; используется `%APPDATA%`.

## Структура проекта

```
electron\            main/preload Electron
src\main\            модули Node: paths, store, auth, http, java, vanilla, neoforge,
                     modpack, boost, launcher, anticheat, modsapi, installer, ipc
src\renderer\        React + Tailwind UI
anticheat\VSG-Anticheat\  C# исходники античита
resources\modpack\   сборка (mods, modlist.json)
resources\backgrounds\ арты
resources\anticheat\ подписанный античит, blocklist
scripts\             prepare-resources, keygen, build-anticheat, sign
i18n\ru.json         строки интерфейса
tests\               node:test
```

## Лицензия

Внутренний проект VSG/CreateWelt. Сторонние моды и ассеты принадлежат их авторам.
