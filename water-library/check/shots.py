"""python water-library/check/shots.py -> water-library/check/sheet.png (stream / pond / sea x B D E, High, day)
Top row of each place: the module; the experiment's own pictures (water-experiment/results) sit beside for stream / sea."""
import os
from playwright.sync_api import sync_playwright
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); EXP = os.path.join(D, '..', '..', 'water-experiment', 'results')
ims = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=False, args=['--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_context(viewport={'width': 405, 'height': 720}, device_scale_factor=2).new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    for place in ('stream', 'pond', 'sea'):
        for st, old in (('shallow', 'B'), ('surface', 'D'), ('carved', 'E')):
            pg.goto(f'http://127.0.0.1:8200/water-library/check/?place={place}&style={st}'); pg.wait_for_function('window.__wtReady === true', timeout=120000)
            pg.evaluate("document.getElementById('wt').style.visibility='hidden'"); pg.wait_for_timeout(2500)
            f = os.path.join(D, f'{place}-{st}.png'); pg.screenshot(path=f); ims.append(Image.open(f).resize((270, 480)))
            e = os.path.join(EXP, f'{place}-{old}.png'); ims.append(Image.open(e).resize((270, 480)) if os.path.exists(e) else Image.new('RGB', (270, 480), 'white'))
    b.close()
W = Image.new('RGB', (270 * 6, 480 * 3), 'white')
for i, im in enumerate(ims): W.paste(im, ((i % 6) * 270, (i // 6) * 480))
W.save(os.path.join(D, 'sheet.png')); print('saved'); [print('ERR', e) for e in errs[:8]]
