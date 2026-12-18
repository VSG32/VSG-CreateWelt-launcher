# Карта переноса UI: launcher-main → VSG-CreateWelt

Документ фиксирует, что именно взято из референса
(`D:\website\createwiet-111\Лаунчер\Копирка\launcher-main`) и как это
переписано под стек VSG-Launcher (Electron + React + Tailwind, IPC `window.vsg`).

## 1. Что изучалось в референсе

| Файл референса | Что берём |
| --- | --- |
| `src/styles/pixel/login.css` | Каркас экрана входа: тёмная карточка слева, крупный заголовок и подзаголовок, большая основная кнопка, вторичная «офлайн»-кнопка с двумя строками, «trust»-строка внизу, артовая колонка справа. |
| `src/screens/Login.tsx` | Сценарий входа: сначала выбор «Лицензия / Офлайн», затем ник; отдельный блок «Играть без входа». Адаптировано к offline-авторизации VSG (ник + пароль). |
| `src/modals/AccountAdd.tsx`, `src/modals/AccountManager.tsx` | Структура мультиаккаунта: список сохранённых аккаунтов, переключение, добавление, удаление, смена пароля. |
| `src/styles/pixel/moddl.css` | Каркас окна скачивания модов в духе Prism: вертикальный рейл источников, средняя колонка поиска и списка, правая панель деталей, нижняя полоса очереди и прогресса. |
| `src/styles/pixel/catalog.css`, `catalog-item.css` | Язык каталога: строки вместо тяжёлых карточек, иконка 44–52 px, название/автор/описание, счётчик скачиваний, тег источника, кнопка одной ширины, «скелетоны», пустые состояния, «показать ещё». |
| `src/components/horizon/HorizonMods.tsx` | Сценарий строки мода: состояния «Установить / Удалить / Обновить / Скоро», бейдж «только контент», единая кнопка действия. |
| `src/components/catalog/*`, `src/screens/Mods.tsx` | Разделение «каталог / установленное / сборки», фильтры-пилюли, счётчики. |

Полный пиксельный арт-язык референса (спрайты, bbmodel, Milli) **не переносится**:
он завязан на ассеты и 3D-сцены, которых нет в VSG. Переносится структура,
сценарии и пропорции, а визуальные токены остаются фирменными VSG.

## 2. Что перерабатывается в VSG-Launcher

| Файл VSG | Было | Стало |
| --- | --- | --- |
| `src/renderer/src/pages/Mods.jsx` | Сетка карточек 2×N + отдельный список установленных + модалки версий. | Каталог в три колонки: рейл источников, список-строки с фильтрами и пагинацией, правая панель деталей с версиями и зависимостями. Вкладки «Каталог / Установленные / Сборки», нижняя полоса очереди с реальным прогрессом. |
| `src/renderer/src/components/AccountModal.jsx` | Компактная модалка с табами и формой. | Карточка в стиле login-экрана референса: логотип, крупный заголовок, шаги «Вход / Регистрация», большая primary-кнопка, trust-футер; список аккаунтов — строки каталога. |
| — (новый) `src/renderer/src/components/AuthForm.jsx` | — | Общая форма ника/пароля для модалки и onboarding-экрана. |
| — (новый) `src/renderer/src/components/AccountOnboarding.jsx` | — | Полноэкранный вход при первом запуске: карточка слева, артовая колонка VSG справа, «Продолжить без входа». |
| — (новый) `src/renderer/src/components/AccountHud.jsx` | Блок аккаунта внутри `Home.jsx`. | Отдельный HUD: аватар, ник, статус, UUID с копированием, даты, быстрые переключатели аккаунтов. |
| `src/renderer/src/index.css` | Базовые токены. | Добавлен слой `.cat-*`, `.acct-*`, `.mod-row` с тёмной темой VSG и сине-фиолетовыми акцентами. |
| `src/renderer/src/App.jsx` | — | Подключены онбординг-вход и проброс `mods:progress`. |

## 3. Какие данные VSG подставляются

| Референс | VSG |
| --- | --- |
| Аккаунты Millida (Microsoft/Telegram) | Offline-аккаунты VSG: ник 3–16 `[A-Za-z0-9_]`, bcrypt-пароль, offline-UUID (`OfflinePlayer:<nick>`). |
| Сборки/профили `.minecraft` | Инстансы `instances/<name>` (по умолчанию `CreateWelt`), `modlist.json`. |
| Каталог millida.net | Modrinth + CurseForge API, фильтр 1.21.1 / NeoForge. |
| «Только контент», Premium, магазин | Не переносится: в VSG нет магазина и платных сборок. |
| Лобби, друзья, рубины | Не переносится. |

## 4. Какие Tauri-вызовы заменены на наши IPC

| Референс (`src/ipc/commands.ts` и др.) | VSG (`window.vsg`) |
| --- | --- |
| `searchProjects`, `projectVersions` | `mods.search`, `mods.details` |
| `installProject`, `installDependencies` | `mods.install` (зависимости ставит main-процесс) |
| `removeMod`, `updateMod` | `mods.remove`, `mods.update`, `mods.updateAll` |
| `listMods` | `mods.list`, `mods.updates` |
| `createProfile`, `deleteProfile`, `setActiveProfile` | `instances.create`, `instances.remove`, `instances.switch` |
| `listAccounts`, `addAccount`, `removeAccount`, `login` | `auth.list`, `auth.register/login`, `auth.switch`, `auth.remove`, `auth.changePassword` |
| События прогресса из Rust | IPC-события `mods:progress` (новое), `install:progress` |

## 5. Что сохранено без изменений

- offline-авторизация, bcrypt, offline UUID, `accounts.json`;
- античит + Defender + Ed25519-подписи и blocklist;
- автообновление через GitHub Releases (`latest.json` + подпись);
- загрузка античита и сборки с GitHub;
- буст клиента (JVM, `options.txt`, приоритет процесса);
- автоподключение к `createwelt.play.ski:25565`;
- `updater.exe` и релизный пайплайн.

## 6. Проверка

- `npm test` — схема аккаунтов, UUID, подписи, blocklist.
- `npm run build:renderer` — новые компоненты обязаны быть в бандле.
- `npm run dist:dir` — UI попадает в `dist/win-unpacked`.
- Ручной сценарий: запуск → онбординг входа → «Моды» (каталог, детали,
  установка с прогрессом, вкладка «Установленные», «Сборки»).
