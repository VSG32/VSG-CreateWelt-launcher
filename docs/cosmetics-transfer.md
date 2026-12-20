# Изменения в 1.5.7

«Бездна» создана заново. Исходник модели и атласа — `scripts/abyss-wings.mjs`.
Плечевое крепление соединяет спину с шарниром, на котором держатся семь объёмных
кристаллов. Обе стороны имеют свои кости, анимация внешнего сегмента следует
за взмахом плеча. Взмах демонических и неоновых крыльев привязан к двум отдельным
креплениям. Оригинальный цикл ангельских крыльев сохранён. Период составляет 2.12 с.

В игре CrownMotion считывает движение игрока, спринт, отрыв от земли и приземление,
интерполирует положение и наклон короны между тиками. В лаунчере доступны
демонстрации четырёх состояний. Рендер и клиентский мод получают один и тот же
атлас, координаты и ключевые кадры крыльев. Примерка короны имитирует шаг и прыжок,
а в игре фактическая амплитуда зависит от движения.

# Изменения в 1.5.6

В этой версии переработаны модели и эффекты по новым снимкам пользователя.
Описание ниже относится к предыдущей версии.

- «Бездна» получила новые точки крепления, углы, размеры и развёртку обеих сторон.
  Внутренний и внешний сегменты сходятся у лопаток. Исходный атлас сохранён.
- У ангельских крыльев удалены внешние боковые грани с неверным участком атласа.
- Для короны использован новый атлас 128 × 64 с зубцами, рубинами и бирюзой.
  Четыре стороны, кант и накладные камни вращаются вместе с головой.
- «Звёздный след» использует новую текстуру 32 × 32. В гардеробе шаги имитируются,
  в игре след остаётся в мире и затухает за 22 тика. В покое новые частицы не создаются.
- Клиент VSG-Cosmetics 1.0.4 не требует изменений игрового сервера.
  Для обмена выбранными образами между клиентами доступен [отдельный сервис](../services/cosmetics/README.md).
  Публикация привязывается к выбранному профилю и адресу сервиса. Общий список обновляется
  перед запуском и каждые 45 секунд, пока запущены игра и лаунчер.

# Косметика CreateWelt 1.5.5

## Аудит до переноса

Проверены соседняя папка `Копирка/launcher-main`, каталог `моды`, модпак и архив
[Millida NeoForge 1.21.1 0.3.35](https://cdn.millida.net/mod/millida-mod-neoforge-1.21.1-0.3.35.jar).
SHA-256 архива проверен, `c3f8433ed221aa5be410e89d96b8bb98a806b1371c55d833f41ee08972ca0fef`.
В проекте референса нет локальной библиотеки носимых BBModel. Четыре BBModel в
`src/components/daily/chests` описывают сундуки. Dev-сервер читает
`MILLIDA_COSMETICS_DIR` или `~/dev/millida-mod-telemetry/bridges/assets-common/src/main/resources/assets/millida/cosmetics`.
Этот каталог отсутствует. Серверный каталог `/v2/cosmetics/models/:id` требует сессию.
Онлайн-каталог в аудит не входит.

## Файлы рендера, проверок и локальные ассеты референса

```text
public/capes/millida.png
public/mr-icons/categories/crown.svg
public/ny-cal/NY26_ANGEL_WINGS.png
public/ny-cal/NY26_BULLFINCH.png
public/ny-cal/NY26_FIREWORKS_AURA.png
public/ny-cal/NY26_FROST_CLOAK.png
public/ny-cal/NY26_GARLAND.png
public/ny-cal/NY26_NUTCRACKER_SUIT.png
public/skins/mannequin.png
scripts/dev-cosmetic-models.d.mts
scripts/dev-cosmetic-models.mjs
src/components/SkinBody.tsx
src/components/character/Outfits.tsx
src/components/lobby/LobbyCharacter.tsx
src/components/shop/fx/fxAura.ts
src/lib/characterStage.test.ts
src/lib/characterStage.ts
src/lib/cosmeticAnimation.test.ts
src/lib/cosmeticAnimation.ts
src/lib/cosmeticBoundingBox.test.ts
src/lib/cosmeticCover.test.ts
src/lib/cosmeticCover.ts
src/lib/cosmeticEmote.test.ts
src/lib/cosmeticEmote.ts
src/lib/cosmeticEmoteCape.test.ts
src/lib/cosmeticFit.test.ts
src/lib/cosmeticGeometry.parity.test.ts
src/lib/cosmeticGeometry.test.ts
src/lib/cosmeticGeometry.ts
src/lib/cosmeticGlow.ts
src/lib/cosmeticGlowAlpha.test.ts
src/lib/cosmeticGlowAtlas.test.ts
src/lib/cosmeticIsolation.test.ts
src/lib/cosmeticModel.test.ts
src/lib/cosmeticModel.ts
src/lib/cosmeticParticleData.test.ts
src/lib/cosmeticParticleData.ts
src/lib/cosmeticParticles.json
src/lib/cosmeticParticles.test.ts
src/lib/cosmeticParticles.ts
src/lib/cosmeticPlacement.test.ts
src/lib/cosmeticPlacement.ts
src/lib/cosmeticSlots.test.ts
src/lib/cosmeticSlots.ts
src/lib/cosmeticTimeline.test.ts
src/lib/cosmeticVariants.test.ts
src/lib/cosmeticVariants.ts
src/lib/devCosmeticModels.test.ts
src/lib/duoModel.ts
src/lib/emoteSkeleton.mod.test.ts
src/lib/emoteSkeleton.parity.test.ts
src/lib/emoteSkeleton.test.ts
src/lib/emoteSkeleton.ts
src/lib/maskedSkin.ts
src/lib/mine3d.ts
src/lib/molang.test.ts
src/lib/molang.ts
src/lib/skinBody.ts
src/lib/skinShowcase.ts
src/screens/Skins.tsx
src/state/cosmeticStars.test.ts
src/state/cosmeticStars.ts
src/vendor/mine3d/LICENSE
src/vendor/mine3d/core/camera-framing.ts
src/vendor/mine3d/core/pixel-particles.ts
src/vendor/mine3d/core/product-visuals.ts
src/vendor/mine3d/core/scene-loop.ts
src/vendor/mine3d/core/skin-animations.test.ts
src/vendor/mine3d/core/skin-animations.ts
src/vendor/mine3d/core/skin-image.ts
src/vendor/mine3d/core/skin-leg-stock.ts
src/vendor/mine3d/core/skin-legacy.test.ts
src/vendor/mine3d/core/skin-legacy.ts
src/vendor/mine3d/core/skin-outer-voxel.ts
src/vendor/mine3d/core/skin-texture.test.ts
src/vendor/mine3d/core/skin-texture.ts
src/vendor/mine3d/core/skin-uv-inset.ts
src/vendor/mine3d/core/studio-atmosphere.ts
src/vendor/mine3d/core/studio-postfx.ts
src/vendor/mine3d/index.ts
src/vendor/mine3d/types.ts
```

Наборы частиц в cosmeticParticles.json — astral_magic, aurora_borealis, burning_blaze, cherry_blossom_particles, deep_dark_dust, demonic_aura, enderman, ender_glimmer, falling_flowers, fireflies, firework_particles, ice_magic, lightning_charged, mage_magic, magma, nature_aura, necromancy_magic, ocean_aura, portal, rising_souls, rose_petal_particles, snow_particles, soul_void, sparkle_trail, style_stars, war_embers, wind.

## Модели и атласы архива

```text
assets/millida/cosmetics/backpack.bbmodel
assets/millida/cosmetics/backpack_amber.bbmodel
assets/millida/textures/cosmetics/backpack_amber.png
assets/millida/cosmetics/backpack_dark.bbmodel
assets/millida/textures/cosmetics/backpack_dark.png
assets/millida/cosmetics/boombox.bbmodel
assets/millida/textures/cosmetics/boombox.png
assets/millida/cosmetics/crown.json
assets/millida/textures/cosmetics/crown.png
assets/millida/cosmetics/effect_blossom.json
assets/millida/textures/cosmetics/effect_blossom.png
assets/millida/cosmetics/emote_dab.json
assets/millida/cosmetics/pet_bunny.json
assets/millida/textures/cosmetics/pet_bunny.png
assets/millida/cosmetics/water_glasses.bbmodel
assets/millida/textures/cosmetics/water_glasses.png
assets/millida/cosmetics/weapon_balisong.bbmodel
assets/millida/cosmetics/weapon_bayonet.bbmodel
assets/millida/cosmetics/weapon_karambit.bbmodel
assets/millida/cosmetics/weapon_katana.bbmodel
assets/millida/cosmetics/weapon_neon_sword.bbmodel
assets/millida/cosmetics/weapon_sakura_katana.bbmodel
assets/millida/cosmetics/wings.json
assets/millida/textures/cosmetics/wings.png
assets/millida/cosmetics/wings_angel.json
assets/millida/textures/cosmetics/wings_angel.png
assets/millida/cosmetics/wings_demon.bbmodel
assets/millida/cosmetics/wings_neon.bbmodel
assets/millida/cosmetics/wings_violet.bbmodel
```

## Перенос в 1.5.5

Все пути назначения моделей и PNG даны относительно `src/renderer/src/assets/cosmetics/`.
В архиве модели лежат в `assets/millida/cosmetics/`, отдельные PNG в
`assets/millida/textures/cosmetics/`. Исходные текстуры уже были в проекте.
Проверены байты встроенных PNG трёх BBModel, crown.png и wings_angel.png,
а также содержимое двух JSON с анимациями.

| В интерфейсе | Источник | Файлы проекта | Крепление и движение |
| --- | --- | --- | --- |
| Крылья демона | wings_demon.bbmodel | wings_demon.geo.json и wings_demon.png | Body, шарниры (±2, 20.5, 2), два наклонных элемента. Рама и шипы нарисованы на атласе. |
| Бездна | wings_violet.bbmodel | wings_violet.geo.json и wings_violet.png | Body, две группы с поворотами ±35°, четыре элемента |
| Неон | wings_neon.bbmodel | wings_neon.geo.json и wings_neon.png | Body, 17 групп, 28 элементов с локальными поворотами |
| Ангельские крылья | wings_angel.json и wings_angel.png | wings_angel.geo.json и wings_angel.png | body, по два сегмента с каждой стороны, цикл 2.12 с |
| Золотая корона | crown.json и crown.png | crown.geo.json и crown.png | head, пять деталей, поворот на 360° и подъём на 0.3 пикселя за цикл 4 с |
| Фейерверк | public/ny-cal/NY26_FIREWORKS_AURA.png | aura.png | Сезонная иллюстрация на подиуме, 20 × 20 пикселей у ног. Отдельной модели этого эффекта нет. |

Для трёх BBModel восстановлены списки родительских групп, pivot и rotation из
outliner по UUID элементов. Сохранены исходные размеры, UV, углы и встроенные
текстуры. Красная модель имеет толщину 0.01 до технической прибавки.
Утолщение мембран, отдельная броня и новая текстура изменили бы исходник.
Гирлянда NY26_GARLAND.png и иконка crown.svg не являются моделями нимба.
В доступном архиве нет отдельного нимба. Старые halo_* сопоставлены с короной,
как в 1.5.4, с единым слотом головы. Старый wings_emerald выбирает демоническую
модель. Невидимых дубликатов в каталоге нет. Карточка «Фейерверк» сохраняет
прежний рисунок, это не симуляция частиц из серверного каталога.

## Общая геометрия и сборка

В `src/renderer/src/lib/cosmeticMesh.mjs` геометрия переводится в локальные
координаты каждой кости относительно шеи (Y = 24). Сохраняются зеркальные UV.
Порядок углов ZYX, прибавка WINGS 0.01, HAT 0.04. Three.js использует
масштаб (1, −1, −1) и смещение body на 6 пикселей в skinview3d. Материал
MeshLambertMaterial, обе стороны, alphaTest 0.05, NearestFilter без mipmap,
обычное смешивание, без перекраски. SkinViewer отключает управление цветом,
поэтому атласы используют тот же цветовой режим, что и скин.
Рисунок подиума рисуется после непрозрачных объектов с отключённой записью глубины.

Сборка Gradle вызывает `scripts/export-cosmetics.mjs`. Нужны Node.js и JDK 21.
Каталог `src/shared/cosmetics.mjs`, локальные вершины, нормализованные UV и
ключевые кадры экспортируются в `assets/vsgcosmetics/wardrobe.json` внутри JAR,
шесть PNG без перекодирования в `assets/vsgcosmetics/textures/cosmetic/`.
В NeoForge 21.1.268 слой PlayerRenderer использует позы головы и торса, масштаб
1/16, entityTranslucent и entityTranslucentEmissive для подиума. Точное освещение
зависит от мира. Поворот и движение по Y берутся из тех же кадров.
Для проверки собранного интерфейса после `npm run build:renderer` запустить
`npx electron scripts/smoke-renderer.cjs`. Тест использует отдельный профиль
и сохраняет кадры в `dist/smoke/`.
