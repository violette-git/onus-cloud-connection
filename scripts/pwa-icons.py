# Makes the install icons in public/icons/ from the white ONUS mark on press black (#0E0D0B).
#
#   python3 scripts/pwa-icons.py
#
# icon-192.png and icon-512.png (purpose "any"): mark at about 56% of the height.
# icon-maskable-512.png: mark at about 46% of the height, so it stays inside the 80% safe circle.
# shortcut-*.png (96px): the mark with a small acid dot, for the app shortcuts menu.
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
MARK = Image.open(ROOT / "public/brand/onus-mark-white.png").convert("RGBA")
OUT = ROOT / "public/icons"
BG = (0x0E, 0x0D, 0x0B, 255)
ACID = (0xD7, 0xFF, 0x3F, 255)


def icon(size: int, mark_frac: float, dot: bool = False) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BG)
    h = round(size * mark_frac)
    w = round(MARK.width * h / MARK.height)
    m = MARK.resize((w, h), Image.LANCZOS)
    canvas.alpha_composite(m, ((size - w) // 2, (size - h) // 2))
    if dot:
        r = round(size * 0.07)
        cx, cy = round(size * 0.80), round(size * 0.20)
        ImageDraw.Draw(canvas).ellipse((cx - r, cy - r, cx + r, cy + r), fill=ACID)
    return canvas.convert("RGB")


OUT.mkdir(parents=True, exist_ok=True)
icon(192, 0.56).save(OUT / "icon-192.png", optimize=True)
icon(512, 0.56).save(OUT / "icon-512.png", optimize=True)
icon(512, 0.46).save(OUT / "icon-maskable-512.png", optimize=True)
icon(96, 0.56).save(OUT / "shortcut-96.png", optimize=True)
icon(96, 0.56, dot=True).save(OUT / "shortcut-radio-96.png", optimize=True)
print("wrote", ", ".join(sorted(p.name for p in OUT.glob("*.png"))))
