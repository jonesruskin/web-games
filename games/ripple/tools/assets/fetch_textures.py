#!/usr/bin/env python3
"""
Download Ripple's CC0 textures from Poly Haven, resize them and save them as JPEGs in
public/textures/. The output is committed, so this only needs re-running to change the set.
Every asset used is listed in CREDITS.md (all Poly Haven assets are CC0).

Usage (from games/ripple/):  python3 tools/assets/fetch_textures.py
Needs Python 3 with Pillow.
"""
import io
import json
import pathlib
import urllib.request

from PIL import Image

OUT = pathlib.Path(__file__).resolve().parents[2] / "public" / "textures"
API = "https://api.polyhaven.com/files/"

# name -> (poly haven asset, [(map key in the API, output suffix, size px, jpeg quality)])
GROUND = [("Diffuse", "diff", 1024, 82), ("nor_gl", "nor", 512, 85)]
SMALL = [("Diffuse", "diff", 512, 82), ("nor_gl", "nor", 512, 85)]
SET = {
    "grass": ("leafy_grass", GROUND),
    "sand": ("coast_sand_01", GROUND),
    "rock": ("aerial_rocks_02", GROUND),
    "soil": ("farm_soil", GROUND),
    "forestfloor": ("brown_mud_leaves_01", GROUND),
    "roof": ("clay_roof_tiles_02", SMALL),
    "thatch": ("thatch_roof_angled", SMALL),
    "plaster": ("painted_plaster_wall", SMALL),
    "stone": ("old_stone_wall", SMALL),
    "planks": ("brown_planks_03", SMALL),
    "bark": ("bark_brown_02", SMALL),
    "needles": ("fir_tree_01", [("twig_diff", "diff", 512, 85), ("twig_alpha", "alpha", 512, 90)]),
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "studio-asset-fetch"})
    with urllib.request.urlopen(req) as r:
        return r.read()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    sources = {}
    for name, (asset, maps) in SET.items():
        files = json.loads(fetch(API + asset))
        for key, suffix, size, quality in maps:
            entry = files[key]["1k"]
            url = (entry.get("jpg") or entry.get("png"))["url"]
            img = Image.open(io.BytesIO(fetch(url)))
            img = img.convert("L" if suffix == "alpha" else "RGB").resize((size, size), Image.LANCZOS)
            path = OUT / f"{name}_{suffix}.jpg"
            img.save(path, "JPEG", quality=quality, optimize=True, progressive=True)
            sources[path.name] = {"asset": asset, "map": key, "url": f"https://polyhaven.com/a/{asset}", "license": "CC0"}
            print(f"{path.name:24} {path.stat().st_size // 1024:5} KB  <- {asset}/{key}")
    (OUT / "SOURCES.json").write_text(json.dumps(sources, indent=2) + "\n")


if __name__ == "__main__":
    main()
