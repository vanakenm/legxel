"""Extract pixel-art models from input/ into src/data/models.json.

    pip install pillow numpy
    python scripts/extract.py [--sheet DIR]   # --sheet also writes check images

To add an image: drop it in input/ and describe its grid in SOURCES.
Names live in src/data/names.json, which this script never overwrites
(it only adds a placeholder for models that have no name yet).
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/data/models.json"
NAMES = ROOT / "src/data/names.json"

# credit: artist to name in the app (optional)
# origin: top-left corner of the first model, in image pixels
# cell:   size of one art pixel, in image pixels
# size:   width/height of a model, in art pixels
# gap:    space between two models, in art pixels
# count:  number of models, when the last row is not full
# background: colours to treat as empty, with the matching tolerance
# merge:  colours of the image closer than this (RGB distance) become one
# palette: exact colours of the image, when known (replaces merge/max_colors)
# keep_enclosed: background-coloured areas surrounded by the model are real
#         bricks (e.g. black eyes on a black background)
# max_colors: known colour limit per model (used to clean up lossy images)
PICO8 = ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f",
         "#c2c3c7", "#fff1e8", "#ff004d", "#ffa300", "#ffec27", "#00e436",
         "#29adff", "#83769c", "#ff77a8", "#ffccaa"]

SOURCES = [
    dict(id="kirby", title="Kirby", file="kirby.png",
         origin=0, cell=554 / 8, size=8, cols=1, rows=1, gap=0,
         background=["#00bcd4"], tolerance=30, merge=10),
    dict(id="marvel", title="Marvel heads", file="marvel-heads.webp",
         origin=75.15, cell=1240 / 66, size=8, cols=6, rows=6, gap=2,
         background=["#3e3c66"], tolerance=12, merge=30),
    dict(id="chars", title="Characters", file="chars.jpg", credit="@johanvinet",
         origin=36, cell=6, size=8, cols=16, rows=16, gap=4,
         background=["#000000"], tolerance=45, palette=PICO8, keep_enclosed=True),
    dict(id="mini", title="Mini sprites",
         file="cute-8x8-pixel-art-with-max-3-colours-per-sprite-with-the-v0-4apd2lzlv1c61.webp",
         origin=14.2, cell=7.105, size=8, cols=15, rows=8, gap=2, count=113,
         background=["#170217", "#2b152a"], tolerance=36, merge=26, max_colors=3),
]

# Colours commonly sold as 1x1 plates/tiles (approximate RGB values)
LEGO = {
    "White": "#ffffff", "Black": "#05131d", "Light Bluish Gray": "#a0a5a9",
    "Dark Bluish Gray": "#6c6e68", "Red": "#c91a09", "Dark Red": "#720e0f",
    "Blue": "#0055bf", "Dark Blue": "#0a3463", "Medium Blue": "#5a93db",
    "Bright Light Blue": "#9fc3e9", "Dark Azure": "#078bc9",
    "Medium Azure": "#36aebf", "Light Aqua": "#adc3c0",
    "Dark Turquoise": "#008f9b", "Green": "#237841", "Dark Green": "#184632",
    "Bright Green": "#4b9f4a", "Lime": "#bbe90b", "Yellowish Green": "#dfeea5",
    "Sand Green": "#a0bcac", "Olive Green": "#9b9a5a", "Yellow": "#f2cd37",
    "Bright Light Yellow": "#fff03a", "Bright Light Orange": "#f8bb3d",
    "Orange": "#fe8a18", "Dark Orange": "#a95500", "Reddish Brown": "#582a12",
    "Dark Brown": "#352100", "Tan": "#e4cd9e", "Dark Tan": "#958a73",
    "Medium Nougat": "#aa7d55", "Nougat": "#d09168", "Light Nougat": "#f6d7b3",
    "Coral": "#ff698f", "Bright Pink": "#e4adc8", "Dark Pink": "#c870a0",
    "Magenta": "#923978", "Dark Purple": "#3f3691",
    "Medium Lavender": "#ac78ba", "Lavender": "#e1d5ed", "Sand Blue": "#6074a1",
}

# Hand-picked matches where the nearest colour looks wrong (neon shades), or
# would turn two shades of the same model into the same brick
LEGO_OVERRIDES = {
    "#ab5336": "Dark Orange", "#ab5236": "Dark Orange", "#752f29": "Reddish Brown", "#422135": "Dark Brown",
    "#7e2553": "Dark Red", "#a41208": "Dark Red", "#ff004d": "Red",
    "#1ce7d7": "Medium Azure", "#3fbbf7": "Medium Azure", "#0604f3": "Blue",
    "#6b44f4": "Dark Purple", "#d508ca": "Dark Pink", "#fc7eac": "Dark Pink",
    "#db0a5c": "Magenta", "#59d758": "Lime", "#d81b60": "Red",
}


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def hexa(c):
    return "#%02x%02x%02x" % tuple(int(round(v)) for v in c)


def lab(c):
    c = np.asarray(c, float) / 255
    c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92)
    xyz = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722],
                    [.0193, .1192, .9505]]) @ c / [.9505, 1, 1.089]
    f = np.where(xyz > .008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return 116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])


def delta_e(c1, c2):
    """CIEDE2000 perceptual distance between two RGB colours."""
    (l1, a1, b1), (l2, a2, b2) = lab(c1), lab(c2)
    cm = (math.hypot(a1, b1) + math.hypot(a2, b2)) / 2
    g = 1.5 - .5 * math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7))
    a1, a2 = a1 * g, a2 * g
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    h1, h2 = (math.degrees(math.atan2(b, a)) % 360 for a, b in ((a1, b1), (a2, b2)))
    dh = (h2 - h1 + 180) % 360 - 180 if C1 * C2 else 0
    hm = (h1 + dh / 2) % 360 if C1 * C2 else h1 + h2
    lm, cm = (l1 + l2) / 2, (C1 + C2) / 2
    dH = 2 * math.sqrt(C1 * C2) * math.sin(math.radians(dh / 2))
    cos = lambda d: math.cos(math.radians(d))
    t = 1 - .17 * cos(hm - 30) + .24 * cos(2 * hm) + .32 * cos(3 * hm + 6) - .2 * cos(4 * hm - 63)
    sl = 1 + .015 * (lm - 50) ** 2 / math.sqrt(20 + (lm - 50) ** 2)
    sc, sh = 1 + .045 * cm, 1 + .015 * cm * t
    rt = (-2 * math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7))
          * math.sin(math.radians(60 * math.exp(-((hm - 275) / 25) ** 2))))
    L, C, H = (l2 - l1) / sl, (C2 - C1) / sc, dH / sh
    return math.sqrt(L * L + C * C + H * H + rt * C * H)


def nearest_lego(color):
    if color in LEGO_OVERRIDES:
        return LEGO_OVERRIDES[color]
    return min(LEGO, key=lambda n: delta_e(rgb(color), rgb(LEGO[n])))


def sample(img, x0, y0, cell, size):
    """Median colour of the centre of each art pixel."""
    m = cell * .3
    out = np.zeros((size, size, 3))
    for y in range(size):
        for x in range(size):
            X, Y = x0 + x * cell, y0 + y * cell
            block = img[round(Y + m):round(Y + cell - m) + 1,
                        round(X + m):round(X + cell - m) + 1]
            out[y, x] = np.median(block.reshape(-1, 3), axis=0)
    return out


def cluster(points, limit, k=None):
    """Merge closest groups while they are nearer than `limit` or there are more than k."""
    groups = [[p] for p in points]
    while len(groups) > 1:
        centers = np.array([np.mean(g, axis=0) for g in groups])
        sizes = np.array([len(g) for g in groups])
        d = np.linalg.norm(centers[:, None] - centers[None], axis=2)
        # Ward-like weight: absorb small noisy groups first
        w = np.sqrt(2 * sizes[:, None] * sizes[None] / (sizes[:, None] + sizes[None]))
        np.fill_diagonal(d, np.inf)
        if k is not None and len(groups) > k:
            i, j = np.unravel_index(np.argmin(d * w), d.shape)
        else:
            i, j = np.unravel_index(np.argmin(d), d.shape)
            if d[i, j] > limit:
                break
        i, j = sorted((i, j))
        groups[i] += groups.pop(j)
    return [np.median(g, axis=0) for g in groups]


def snap(points, centers):
    d = np.linalg.norm(points[:, None] - np.array(centers)[None], axis=2)
    return d.argmin(axis=1)


def outside(empty):
    """Empty cells reachable from the border (sideways or up/down)."""
    n = len(empty)
    seen = np.zeros_like(empty)
    todo = [(y, x) for y in range(n) for x in range(n) if {y, x} & {0, n - 1}]
    while todo:
        y, x = todo.pop()
        if 0 <= y < n and 0 <= x < n and empty[y, x] and not seen[y, x]:
            seen[y, x] = True
            todo += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    return seen


def extract(src):
    img = np.array(Image.open(ROOT / "input" / src["file"]).convert("RGB")).astype(float)
    n, step = src["size"], (src["size"] + src["gap"]) * src["cell"]
    bg = np.array([rgb(b) for b in src["background"]])
    sprites = []
    for i in range(src.get("count", src["cols"] * src["rows"])):
        r, c = divmod(i, src["cols"])
        px = sample(img, src["origin"] + c * step, src["origin"] + r * step, src["cell"], n).reshape(-1, 3)
        filled = np.linalg.norm(px[:, None] - bg[None], axis=2).min(axis=1) > src["tolerance"]
        if src.get("keep_enclosed"):
            filled = ~outside(~filled.reshape(n, n)).ravel()
        k = src.get("max_colors")
        if "palette" in src:
            centers = [rgb(c) for c in src["palette"]]
        else:
            centers = cluster(px[filled], 40 if k else 10, k)
        idx = np.full(n * n, -1)
        idx[filled] = snap(px[filled], centers)
        sprites.append((idx, centers))

    # Share one palette across the image so equal colours are really equal
    every = [c for _, cs in sprites for c in cs]
    palette = [rgb(c) for c in src["palette"]] if "palette" in src else cluster(every, src["merge"])
    models = []
    for i, (idx, centers) in enumerate(sprites):
        to = snap(np.array(centers), palette)
        if len(set(to)) < len(to):
            print(f"  note: {src['id']}-{i + 1:03} lost a shade in the shared palette")
        colors = [hexa(palette[t]) for t in to]
        cells = [colors[v] if v >= 0 else None for v in idx]
        models.append(dict(id=f"{src['id']}-{i + 1:03}", source=src["id"], width=n, height=n,
                           cells=cells))
    print(f"{src['id']}: {len(models)} models, {len(palette)} colours")
    return models


def sheet(models, path, cols, scale=16):
    """Contact sheet used to compare the result with the original image."""
    n = 10 * scale
    out = Image.new("RGB", (cols * n, -(-len(models) // cols) * n), "#555")
    for i, m in enumerate(models):
        for j, c in enumerate(m["cells"]):
            y, x = divmod(j, m["width"])
            box = (i % cols * n + (x + 1) * scale, i // cols * n + (y + 1) * scale)
            out.paste(c or "#222", (*box, box[0] + scale, box[1] + scale))
    out.save(path)


def main():
    models, sources = [], []
    for src in SOURCES:
        found = extract(src)
        models += found
        sources.append(dict(id=src["id"], title=src["title"], credit=src.get("credit"),
                            background=src["background"][0]))
        if "--sheet" in sys.argv:
            folder = Path(sys.argv[sys.argv.index("--sheet") + 1])
            for p in range(0, len(found), 40):
                sheet(found[p:p + 40], folder / f"{src['id']}-{p // 40}.png", 8)

    colors = {c for m in models for c in m["cells"] if c} | {s["background"] for s in sources}
    lego = {c: dict(name=(n := nearest_lego(c)), hex=LEGO[n]) for c in sorted(colors)}
    for unused in LEGO_OVERRIDES.keys() - lego.keys():
        print(f"  note: LEGO override {unused} matches no extracted colour")
    for m in models:
        used = {c for c in m["cells"] if c}
        bricks = [lego[c]["name"] for c in used]
        shared = sorted((lego[c]["name"], c) for c in used if bricks.count(lego[c]["name"]) > 1)
        if shared:
            print(f"  note: {m['id']} has shades sharing a LEGO colour:", shared)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(sources=sources, lego=lego, models=models)), encoding="utf-8")

    names = json.loads(NAMES.read_text(encoding="utf-8")) if NAMES.exists() else {}
    for m in models:
        names.setdefault(m["id"], f"Unnamed {m['id']}")
    NAMES.write_text(json.dumps(names, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
