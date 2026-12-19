# Перенос косметики из референса (v1.5.4)

Источник: `D:\website\createwiet-111\Лаунчер\Копирка\launcher-main` и фактический
клиентский jar Millida `millida-mod-neoforge-1.21.1-0.3.35.jar`
(`https://cdn.millida.net/mod/millida-mod-neoforge-1.21.1-0.3.35.jar`,
SHA-256 `c3f8433ed221aa5be410e89d96b8bb98a806b1371c55d833f41ee08972ca0fef`).

## Найденные файлы референса

- `src/lib/cosmeticGeometry.ts` — чтение Bedrock-геометрии, cube/pivot/rotation/face UV, DoubleSide-поведение.
- `src/lib/cosmeticPlacement.ts` — якоря `head/body/legs`, pivots, масштаб и смещения.
- `src/lib/cosmeticModel.ts` — сборка Three.js-мешей, NearestFilter, `alphaTest`, материалы.
- `src/components/SkinBody.tsx`, `src/screens/Skins.tsx`, `src/vendor/mine3d` — 3D-сцена и позиционирование.
- `public/ny-cal/NY26_ANGEL_WINGS.png`, `NY26_FIREWORKS_AURA.png`, `NY26_GARLAND.png` — сезонные 2D-ассеты.
- `public/mr-icons/categories/crown.svg` — исходник иконки короны.
- `millida-mod-neoforge-1.21.1-0.3.35.jar`:
  - `assets/millida/cosmetics/wings_demon.bbmodel`
  - `assets/millida/cosmetics/wings_violet.bbmodel`
  - `assets/millida/cosmetics/wings_angel.json`
  - `assets/millida/cosmetics/crown.json`
  - `assets/millida/textures/cosmetics/wings.png`
  - `assets/millida/textures/cosmetics/wings_angel.png`
  - `assets/millida/textures/cosmetics/crown.png`

## Что перенесено без перерисовки

| Референс | Наш проект |
| --- | --- |
| `wings_demon.bbmodel` (элементы + встроенная 64×64 текстура) | `src/renderer/src/assets/cosmetics/wings_demon.geo.json`, `wings_demon.png` |
| `wings_violet.bbmodel` (элементы + встроенная 64×64 текстура) | `src/renderer/src/assets/cosmetics/wings_violet.geo.json`, `wings_violet.png` |
| `wings_angel.json` + `wings_angel.png` | `src/renderer/src/assets/cosmetics/wings_angel.geo.json`, `wings_angel.png` |
| `crown.json` + `crown.png` | `src/renderer/src/assets/cosmetics/crown.geo.json`, `crown.png` |
| `NY26_GARLAND.png` | `src/renderer/src/assets/cosmetics/halo.png` |
| `NY26_FIREWORKS_AURA.png` | `src/renderer/src/assets/cosmetics/aura.png` |
| `crown.svg` (reference icon) | `src/renderer/src/assets/cosmetics/crown.png` (резервный вариант) |

Модели wings_demon/wings_violet сконвертированы из Blockbench-элементов в
Bedrock `minecraft:geometry` без изменения координат, pivot, rotation и face UV.
Текстуры извлечены из встроенных `data:image/png;base64` этих моделей.

## Предметы

| Предмет лаунчера | Модель/текстура |
| --- | --- |
| `wings_cyan`, `wings_emerald` | `wings_demon` (тёмно-красные мембраны, серо-фиолетовая рама) |
| `wings_void` | `wings_violet` |
| `hat_crown` | `crown` (3D-корона из `crown.json`) |
| `halo_cyan/emerald/amber` | `crown` + уменьшенный масштаб (референсная корона/обод) |
| `aura_cyan` | `NY26_FIREWORKS_AURA.png` |

Мод `VSG-Cosmetics` получает те же `.geo.json`/PNG в
`mods-src/vsg-cosmetics/src/main/resources/assets/vsgcosmetics/` и рендерит их
теми же quads/материалами (`entityTranslucent`, `DoubleSide`, alpha).
