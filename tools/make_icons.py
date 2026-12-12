"""Generates the app icons (PNG, maskable PNG, ICO). Run: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw
import math, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')
N = 1024

def gradient(size, c1, c2):
    img = Image.new('RGB', (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x * 0.35 + y * 0.65) / size
            px[x, y] = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))
    return img

def master(maskable=False):
    bg = gradient(N, (79, 70, 229), (14, 165, 164))
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    if maskable:
        img.paste(bg, (0, 0))
    else:
        mask = Image.new('L', (N, N), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, N - 1, N - 1), radius=int(N * 0.225), fill=255)
        img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    s = 0.74 if maskable else 1.0           # keep content inside the maskable safe zone
    cx = cy = N / 2
    R = N * 0.30 * s
    w = int(N * 0.05 * s)
    # clock face
    d.ellipse((cx - R, cy - R, cx + R, cy + R), fill=(255, 255, 255, 245))
    # ticks
    for i in range(12):
        a = math.radians(i * 30 - 90)
        r1, r2 = R * (0.80 if i % 3 else 0.72), R * 0.90
        d.line((cx + r1 * math.cos(a), cy + r1 * math.sin(a), cx + r2 * math.cos(a), cy + r2 * math.sin(a)),
               fill=(79, 70, 229, 255), width=max(2, int(w * (0.45 if i % 3 else 0.7))))
    # hands (~ 3:40 position feel)
    def hand(deg, L, wd, col):
        a = math.radians(deg - 90)
        d.line((cx, cy, cx + L * math.cos(a), cy + L * math.sin(a)), fill=col, width=wd)
        r = wd / 2
        ex, ey = cx + L * math.cos(a), cy + L * math.sin(a)
        d.ellipse((ex - r, ey - r, ex + r, ey + r), fill=col)
    hand(110, R * 0.50, w, (31, 41, 90, 255))
    hand(0, R * 0.72, int(w * 0.8), (31, 41, 90, 255))
    d.ellipse((cx - w * .7, cy - w * .7, cx + w * .7, cy + w * .7), fill=(14, 165, 164, 255))
    # coin badge (earnings)
    br = R * 0.42
    bx, by = cx + R * 0.80, cy + R * 0.80
    d.ellipse((bx - br - w * .35, by - br - w * .35, bx + br + w * .35, by + br + w * .35), fill=(255, 255, 255, 255))
    d.ellipse((bx - br, by - br, bx + br, by + br), fill=(251, 191, 36, 255))
    # simple "$"-less coin mark: inner ring + bar
    d.ellipse((bx - br * .62, by - br * .62, bx + br * .62, by + br * .62), outline=(180, 110, 10, 255), width=max(3, int(w * .5)))
    d.rounded_rectangle((bx - br * .09, by - br * .38, bx + br * .09, by + br * .38), radius=int(br * .06), fill=(180, 110, 10, 255))
    return img

def save(img, name, size):
    img.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name))

os.makedirs(OUT, exist_ok=True)
m = master()
for sz in (512, 192):
    save(m, f'icon-{sz}.png', sz)
save(master(True), 'icon-maskable-512.png', 512)
m.save(os.path.join(OUT, 'app.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('icons written to', os.path.abspath(OUT))
