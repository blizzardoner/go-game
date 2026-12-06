from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(r"D:\storm\go-game\public\icons")
OUT.mkdir(parents=True, exist_ok=True)


def icon(size: int, name: str) -> None:
    image = Image.new("RGB", (size, size), "#0B0D0C")
    draw = ImageDraw.Draw(image)
    pad = round(size * .16)
    board = (pad, pad, size - pad, size - pad)
    draw.rounded_rectangle(board, radius=round(size * .07), fill="#D6A251", outline="#E0C27B", width=max(2, round(size * .012)))
    inner = round(size * .09)
    left, top, right, bottom = pad + inner, pad + inner, size - pad - inner, size - pad - inner
    width = max(1, round(size * .008))
    for i in range(5):
        x = round(left + (right - left) * i / 4)
        y = round(top + (bottom - top) * i / 4)
        draw.line((x, top, x, bottom), fill="#472A12", width=width)
        draw.line((left, y, right, y), fill="#472A12", width=width)
    r = round(size * .105)
    cx, cy = round(size * .5), round(size * .5)
    draw.ellipse((cx-r, cy-r, cx+r, cy+r), fill="#080A0C", outline="#39424A", width=max(1, round(size*.008)))
    shine = round(r * .28)
    draw.ellipse((cx-r*.52-shine, cy-r*.55-shine, cx-r*.52+shine, cy-r*.55+shine), fill="#65707A")
    image.save(OUT / name, optimize=True)


icon(192, "icon-192.png")
icon(512, "icon-512.png")
icon(180, "apple-touch-icon.png")
