# Builds test images (no downloads): a bold logo, a line drawing and a soft "photo".
import math, json, sys, os
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
# 1 logo: bold tooth + star + ring on white
im = Image.new('L', (800, 800), 255); d = ImageDraw.Draw(im)
d.ellipse((60, 60, 740, 740), outline=0, width=40)
d.polygon([(400,150),(450,320),(630,320),(485,420),(540,600),(400,490),(260,600),(315,420),(170,320),(350,320)], fill=0)
d.ellipse((360, 340, 440, 420), fill=255)
d.text((300, 640), "DUHOK", fill=0)
im.save(f'{out}/logo.png')
# 2 line art: hand-drawn style circles and lines
im = Image.new('L', (900, 600), 250); d = ImageDraw.Draw(im)
for k in range(7):
    d.arc((80+k*40, 60+k*20, 820-k*40, 540-k*20), 10*k, 300+5*k, fill=20, width=6)
d.line((100, 500, 800, 120), fill=10, width=8)
im = im.filter(ImageFilter.GaussianBlur(1.2)); im.save(f'{out}/lineart.png')
# 3 soft photo: shaded sphere and face-like blobs with noise-free gradients
im = Image.new('L', (600, 750), 230)
px = im.load()
for y in range(750):
    for x in range(600):
        v = 200 - 80 * (y / 750)
        dx, dy = (x - 300) / 210, (y - 330) / 260
        r = dx*dx + dy*dy
        if r < 1: v = 60 + 150 * (1 - math.sqrt(1 - r)) + 50 * (x - 300) / 300
        for ex in (230, 370):
            if (x-ex)**2 + (y-300)**2 < 30**2: v = 20
        if abs(y - 470) < 10 and abs(x - 300) < 80: v = 30
        px[x, y] = int(max(0, min(255, v)))
im.save(f'{out}/photo.png')
