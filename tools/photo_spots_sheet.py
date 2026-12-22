# Photo next to the model's view from its camera spot (output of tools/photo-spots.cjs), 4 per sheet.
# usage: python3 tools/photo_spots_sheet.py OUTDIR OUTDIR/sheet [id,id,...]
import json, os, sys
from PIL import Image, ImageDraw
d = sys.argv[1]; out = sys.argv[2]; ids = sys.argv[3].split(',') if len(sys.argv) > 3 else None
L = json.load(open(d + '/list.json'))
if ids: L = [s for s in L if s['id'] in ids]
rows = []
for s in L:
    ph = Image.open(os.path.join(os.path.dirname(__file__), '..', 'src', 'sources', 'img', '%s.jpg') % s['id']).convert('RGB')
    try: r = Image.open('%s/%s.jpg' % (d, s['id'])).convert('RGB')
    except FileNotFoundError: continue
    pa = ph.width / ph.height; W, H = r.size
    if W / H > pa: cw = int(H * pa); r = r.crop(((W - cw)//2, 0, (W - cw)//2 + cw, H))
    else: ch = int(W / pa); r = r.crop((0, (H - ch)//2, W, (H - ch)//2 + ch))
    h = 300; ph = ph.resize((int(h * pa), h)); r = r.resize((int(h * pa), h))
    row = Image.new('RGB', (ph.width * 2 + 10, h + 18), 'white'); row.paste(ph, (0, 18)); row.paste(r, (ph.width + 10, 18))
    f = s['from']; ImageDraw.Draw(row).text((4, 3), '%s  x%s y%s z%s yaw%.2f p%s fov%s' % (s['id'], f['x'], f['y'], f['z'], f['yaw'], f.get('pitch'), f.get('fov')), fill='red')
    rows.append(row)
per = 4
for k in range(0, len(rows), per):
    grp = rows[k:k+per]; W = max(r.width for r in grp); H = sum(r.height for r in grp)
    S = Image.new('RGB', (W, H), 'white'); y = 0
    for r in grp: S.paste(r, (0, y)); y += r.height
    S.save('%s-%d.jpg' % (out, k // per), quality=80)
print(len(rows))
