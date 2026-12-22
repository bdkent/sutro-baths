"""Shrink a downloaded archive image for the in-world photo viewer (src/sources/img/).

usage: python3 tools/prepare_source_image.py ORIGINAL.jpg src/sources/img/ID.jpg [--trim PCT] [--half left] [--crop X0,Y0,X1,Y1] [--long 1400]

--trim PCT   crop PCT percent off every edge (scan margins, negative borders)
--half left  keep only the left image of a stereograph card
--crop ...   keep only this box, in fractions of the width and height (0.05,0.1,0.95,0.9)
--long N     longest side in pixels after resizing (default 1200)
Monochrome scans are saved as grayscale JPEGs to keep the bundle small.
"""
import argparse
from PIL import Image, ImageOps, ImageStat

p = argparse.ArgumentParser()
p.add_argument('src'); p.add_argument('dst')
p.add_argument('--trim', type=float, default=1.5)
p.add_argument('--half', choices=['left'])
p.add_argument('--crop', help='x0,y0,x1,y1 as fractions')
p.add_argument('--long', type=int, default=1200)
p.add_argument('--quality', type=int, default=80)
a = p.parse_args()

im = Image.open(a.src)
im = ImageOps.exif_transpose(im).convert('RGB')
if a.half == 'left':
    w, h = im.size
    # A stereo card: two photos side by side with the publisher's text below.
    im = im.crop((int(w * 0.08), int(h * 0.07), int(w * 0.485), int(h * 0.86)))
if a.crop:
    w, h = im.size
    x0, y0, x1, y1 = (float(v) for v in a.crop.split(','))
    im = im.crop((round(w * x0), round(h * y0), round(w * x1), round(h * y1)))
w, h = im.size
t = a.trim / 100
im = im.crop((int(w * t), int(h * t), int(w * (1 - t)), int(h * (1 - t))))
# Grayscale if the colour channels barely differ (toned prints keep their colour).
r, g, b = ImageStat.Stat(im).mean
if max(abs(r - g), abs(g - b), abs(r - b)) < 4:
    im = im.convert('L')
im.thumbnail((a.long, a.long), Image.LANCZOS)
im.save(a.dst, quality=a.quality, progressive=True)
print(a.dst, im.size, im.mode)
