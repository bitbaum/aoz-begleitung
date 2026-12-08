"""
Regenerate public/favicon.ico from the geometry of public/icon.svg.

Browsers ask for /favicon.ico whatever <link rel=icon> says; it 404ed until
2026-12-08. The colour is --color-brand-primary (230 57 70) from
src/app/globals.css; src/app/__tests__/favicon.test.ts fails if the token, the
SVG icons and this .ico drift apart. Needs Pillow and the Inter font:

  python3 -I scripts/icons/favicon.py public/favicon.ico
"""
import sys
from PIL import Image, ImageDraw, ImageFont
out = sys.argv[1]
S = 512
# Same geometry and colour as public/icon.svg: brand-primary (230 57 70, the
# --color-brand-primary token) rounded square, white bold "A".
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, S - 1, S - 1], radius=96, fill=(230, 57, 70, 255))
font = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf', 280)
d.text((256, 340), 'A', font=font, fill=(255, 255, 255, 255), anchor='ms')
img.save(out, sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
