# Античит и Defender VSG-CreateWelt

## Состав

| Компонент | Где | Роль |
|---|---|---|
| `VSG-Anticheat.exe` | `%APPDATA%\VSG-CreateWelt\anticheat\` | отдельный процесс: self-test, сканирование `mods/`, удаление/карантин, отчёт |
| `VSG-Anticheat.exe.sig` | рядом | отсоединённая Ed25519-подпись байт `.exe` (base64) |
| `anticheat.json` | рядом | `{version, sha256, signature, signedAt, keyId}` |
| `blocklist.json` + `.sig` | рядом | список читов и его Ed25519-подпись |
| `whitelist.json` | рядом | исключения, добавленные пользователем с подтверждением |
| `quarantine\<ts>\` | рядом | перемещённые `warning`-моды |
| `report_<ts>.json` | рядом | отчёт каждого сканирования |
| `last_run.log` | рядом | строки `OK <nonce> <timestamp> <sha256>`, `REMOVED`, `QUARANTINED`, `DONE` |
| Defender | внутри лаунчера | проверяет всё выше перед запуском |

Публичный ключ Ed25519 вшит в лаунчер (`src/main/keys.js`) и является единственным якорем доверия. Приватный ключ существует только на машине сборки (`keys/launcher-private.pem`) и не поставляется пользователям.

## Пайплайн «ИГРАТЬ»

```
аккаунт → launcher.json (required/enabled) → Defender:
  1. файл существует
  2. SHA-256 == launcher.json.anticheat.sha256
  3. Ed25519-подпись валидна публичным ключом
  4. blocklist.json подписан
  5. self-test: запуск --selftest --nonce N, ожидание "OK N" ≤ 15 с
→ VSG-Anticheat.exe --nonce N2 --scan <mods> --report … --blocklist … --whitelist …
→ Defender: exit 0, отчёт создан, report.nonce == N2, "OK N2" в last_run.log, SHA-256 .exe не изменился
→ буст → запуск Minecraft
```

Любой провал шагов 1–5 или проверки отчёта блокирует запуск и показывает причину; доступна кнопка «Восстановить античит».

## Модель защиты от подмены

| Атака | Результат |
|---|---|
| Удалить `VSG-Anticheat.exe` | Defender: файл отсутствует → блок |
| Создать пустой файл с тем же именем | SHA-256 не совпадёт с `launcher.json`/манифестом → блок |
| Подменить `.exe` другим файлом | подпись Ed25519 не сойдётся → блок |
| Подделать `last_run.log` | nonce генерируется случайно на каждый запуск, старые строки не подходят → блок |
| Изменить `launcher.json` (anticheat.sha256/signature) | подпись проверяется вшитым публичным ключом; подделать нельзя → блок |
| Отключить `anticheat.required/enabled` | проверка сырого `launcher.json` + `requiredSecurityValid` → блок |
| Подменить `blocklist.json` | подпись не сойдётся, активируется встроенная копия/блок |
| Подменить античит во время сканирования | SHA-256 после скана не совпадёт → блок |

Ограничения: клиентский античит не может защитить от ядра ОС/отладчика/подмены памяти; это барьер против типового читерства и редактирования файлов, а не DRM.

## Сборка и подпись

```bat
npm run keys:init          :: один раз; создаёт keys\launcher-private.pem, keys\launcher-public.pem, src\main\keys.js
npm run build:anticheat    :: dotnet publish -c Release -r win-x64 --self-contained -p:PublishSingleFile=true
npm run sign               :: подписать exe и blocklist, заполнить resources\anticheat\anticheat.json
```

`scripts/sign-anticheat.mjs`:

1. читает `build\anticheat\VSG-Anticheat.exe`;
2. считает SHA-256 и подписывает байты приватным ключом (Ed25519, detached);
3. копирует `.exe` и `.sig` в `resources\anticheat`;
4. пишет `anticheat.json` и подписывает `blocklist.json` → `blocklist.json.sig`;
5. проверяет обе подписи публичным ключом и падает с ошибкой при несовпадении.

**Приватный ключ нельзя терять**: смена ключа делает старые подписи недействительными и требует пересборки лаунчера с новым `keys.js`. Храните его вне репозитория и бэкапьте.

## Формат blocklist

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

- Совпадение по `sha256`/`sha1` или `filename` (без учёта регистра) или `modid` из `META-INF/neoforge.mods.toml`/`mods.toml`/`fabric.mod.json`.
- `severity: critical` — удалить файл сразу.
- `severity: warning` — переместить в `quarantine/<timestamp>/`.
- Пустые хэши допустимы: срабатывание только по имени/modid → рекомендуется `warning`.
- Дополнительно античит эвристически ищет подозрительные имена классов и modid; такие моды **не удаляются**, а попадают в `suspicious` отчёта, и пользователю предлагается подтвердить whitelist.

Встроенная копия blocklist компилируется в `.exe` как `EmbeddedResource`; внешний `blocklist.json` используется только если его SHA-256 совпал с переданным `--blocklist-sha256` (иначе — встроенная копия).

## Whitelist

`whitelist.json`:

```json
{
  "entries": [
    {
      "sha256": "…",
      "filename": "my-mod.jar",
      "modid": "mymod",
      "reason": "Подтверждено пользователем",
      "addedAt": "2026-12-17T00:00:00Z",
      "confirmed": true
    }
  ]
}
```

Defender передаёт античиту только записи с `confirmed: true`; пользовательский UI требует явного чекбокса «Я понимаю…». Серверные whitelist-файлы можно дополнительно подписать ключом сборки (поле `signature`) — в этом случае распространяйте их вместе с подписью.

## Восстановление

1. Если в комплекте лаунчера есть файлы античита — кнопка «Восстановить античит» копирует их в `%APPDATA%\VSG-CreateWelt\anticheat`, заново проверяет SHA-256 и Ed25519, обновляет `launcher.json`.
2. Если комплект повреждён, но в настройках задан `anticheat.updateUrl` (манифест), лаунчер скачает `anticheat.json`, `.exe` и проверит подпись вшитым публичным ключом. Без валидной подписи установка запрещена.

## Диагностика

- `logs\launcher.log` — шаги Defender, причины блокировки, вывод установщика NeoForge.
- `anticheat\last_run.log` — nonce/self-test/удаления/карантин.
- `anticheat\report_<ts>.json` — полный отчёт: `scanned`, `removed`, `quarantined`, `suspicious`, `whitelisted`, `errors`.
- Лаунчер блокирует запуск, если `launcher.json` потерял обязательные поля: `anticheat.required === true` и `anticheat.enabled === true`.
