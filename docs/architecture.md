# Архитектура

## Модули

```
electron/main.js            окно, жизненный цикл, загрузка renderer
electron/preload.js         contextBridge API (whitelisted IPC-каналы)
src/main/paths.js           каталоги %APPDATA%\VSG-CreateWelt
src/main/store.js           launcher.json (атомарная запись, deep merge)
src/main/defaults.js        дефолты + проверка обязательных полей безопасности
src/main/auth.js            аккаунты, bcrypt, сессии (offlineauth.js — UUID/валидация)
src/main/http.js            fetch с retry/backoff, потоковая загрузка, SHA-1/SHA-256, конкурентность
src/main/java.js            Temurin → Corretto fallback, определение версии 21
src/main/vanilla.js         манифест Mojang, client.jar, libraries, natives, assets
src/main/neoforge.js        maven-metadata, installer --installClient, version json
src/main/mclib.js           правила rules, maven paths, natives, merge версий, аргументы
src/main/launcher.js        classpath, placeholders, JVM/game args, spawn, приоритет
src/main/modpack.js         инстансы, копирование сборки, modlist, целостность
src/main/boost.js           пресеты, options.txt, очистка кэша, JVM-флаги (в launcher.js)
src/main/modsapi.js         Modrinth/CurseForge, кэш 1 ч, зависимости, установка
src/main/anticheat.js       Defender, self-test, scan, blocklist-подпись, restore
src/main/installer.js       первый запуск/проверка/переустановка
src/main/ipc.js             IPC-контракты и пайплайн play
src/main/serverping.js      пинг createwelt.play.ski (minecraft-server-util)
```

## Поток данных UI

React `App.jsx` получает состояние через `vsg.getState()` и подписывается на события:

- `install:progress` — сплэш/установка;
- `play:progress` — этапы Defender/scan/boost/launch;
- `play:state`, `game:exit` — запуск/выход игры.

Все изменения настроек идут через `settings:save` (main-процесс), затем UI делает refresh.

## Пайплайн запуска

```
play:start
 ├─ аккаунт есть?
 ├─ settings.installed && raw launcher.json содержит anticheat.required/enabled=true
 ├─ Defender: файл + SHA-256 + Ed25519 + blocklist-подпись + self-test nonce
 ├─ VSG-Anticheat.exe --scan mods --report ... --nonce ...
 │    ├─ critical → удалить
 │    ├─ warning → quarantine
 │    └─ эвристика → suspicious (спросить пользователя)
 ├─ Defender: report.nonce, "OK nonce" в last_run.log, exe SHA-256 не изменился
 ├─ boost.applyBeforeLaunch (options.txt, lastServer, очистка кэша)
 ├─ spawn java ... BootstrapLauncher ... --quickPlayMultiplayer host:port
 └─ свернуть/оставить окно, вернуть после выхода
```

## Первый запуск

```
ensureJava      0–15%   (Temurin, при медленной сети Corretto; проверка major=21)
ensureVanilla   15–60%  (manifest → client.jar → libraries/natives → assets objects)
ensureNeoForge  60–85%  (metadata → installer.jar → --installClient → version json)
ensureModpack   85–95%  (mods + config → instances\CreateWelt\game)
anticheat      95–100% (копирование подписанного exe + manifest + blocklist)
installed=true, neoforgeVersion=<id>
```

Повторные запуски проверяют маркеры (`cache\minecraft\versions\.vsg-installed.json`, `cache\neoforge.json`, `.vsg-modpack.json`, хэш античита) и ничего не перекачивают.

## Форматы

- `launcher.json` — `DEFAULT_SETTINGS` + пользовательские значения.
- `accounts.json` — `{ accounts: [{nick, passwordHash, createdAt, lastLoginAt}], active, session }`.
- `modlist.json` — `{ name, version, minecraft, loader, mods: [{filename, sha1, size, source, projectId?, versionId?}] }`.
- `report_<ts>.json` — см. docs/anticheat.md.
