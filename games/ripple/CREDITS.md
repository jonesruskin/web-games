# Ripple — Credits

Every outside asset used in the game is listed here with its source and licence (studio rule:
all art is made in code or from CC0 packs; all audio is CC0 or synthesised).

## Art

All geometry (terrain, sea, river, trees, grass, wheat, cottages, mill, bakery, pier, dam, ruins,
rocks) is generated in code. Surface textures are CC0 scans from [Poly Haven](https://polyhaven.com),
downloaded by `tools/assets/fetch_textures.py` at 512 px and recorded in
`public/textures/SOURCES.json`.

| Poly Haven asset | Licence | Files in `public/textures/` |
| --- | --- | --- |
| [leafy_grass](https://polyhaven.com/a/leafy_grass) | CC0 | grass_diff.jpg, grass_nor.jpg |
| [coast_sand_01](https://polyhaven.com/a/coast_sand_01) | CC0 | sand_diff.jpg, sand_nor.jpg |
| [aerial_rocks_02](https://polyhaven.com/a/aerial_rocks_02) | CC0 | rock_diff.jpg, rock_nor.jpg |
| [farm_soil](https://polyhaven.com/a/farm_soil) | CC0 | soil_diff.jpg, soil_nor.jpg |
| [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01) | CC0 | forestfloor_diff.jpg, forestfloor_nor.jpg |
| [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02) | CC0 | roof_diff.jpg, roof_nor.jpg |
| [thatch_roof_angled](https://polyhaven.com/a/thatch_roof_angled) | CC0 | thatch_diff.jpg, thatch_nor.jpg |
| [painted_plaster_wall](https://polyhaven.com/a/painted_plaster_wall) | CC0 | plaster_diff.jpg, plaster_nor.jpg |
| [old_stone_wall](https://polyhaven.com/a/old_stone_wall) | CC0 | stone_diff.jpg, stone_nor.jpg |
| [brown_planks_03](https://polyhaven.com/a/brown_planks_03) | CC0 | planks_diff.jpg, planks_nor.jpg |
| [bark_brown_02](https://polyhaven.com/a/bark_brown_02) | CC0 | bark_diff.jpg, bark_nor.jpg |
| [fir_tree_01](https://polyhaven.com/a/fir_tree_01) (twig texture only) | CC0 | needles_diff.jpg, needles_alpha.jpg |

## Audio

All sound is synthesised in code with the Web Audio API (`src/audio/synth.ts`). No audio files.

## Fonts

None bundled. The UI uses the player's system fonts.

## Code libraries

| Library | Licence | Use |
| --- | --- | --- |
| [three.js](https://threejs.org) | MIT | 3D rendering, including its `Sky` addon (physical sky model) and `BufferGeometryUtils` |
| [Preact](https://preactjs.com) | MIT | HUD |
