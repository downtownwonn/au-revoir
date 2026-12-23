"""dog-library preservation check.
For each breed, render the source (rt=src: the runtime + data the breed was confirmed with) and the library (rt=lib)
through the same fixed-step action script and compare every frame pixel by pixel.
  python dog-library/check/run_check.py [port] [breed ...]      (a static server on the project root at that port)
Writes dog-library/check/result.txt; frames that differ are saved to dog-library/check/out/."""
import sys, io, base64, os
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

port = sys.argv[1] if len(sys.argv) > 1 else '8190'
dogs = sys.argv[2:] or ['milk', 'dachshund', 'corgi', 'pom', 'jindo', 'border-collie']
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, 'out'); os.makedirs(out, exist_ok=True)
img = lambda u: Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB')
lines = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    for dog in dogs:
        res = {}
        for rt in ('src', 'lib'):   # one page at a time (two heavy pages at once time out)
            pg = b.new_page(viewport={'width': 480, 'height': 480})
            errs = []
            pg.on('pageerror', lambda e, errs=errs: errs.append(str(e)))
            pg.goto(f'http://127.0.0.1:{port}/dog-library/check/compare.html?dog={dog}&rt={rt}')
            pg.wait_for_function('window.__done === true', timeout=900000)
            res[rt] = (pg.evaluate('window.__info'), pg.evaluate('window.__shots'), errs)
            pg.close()
        (isrc, ssrc, esrc), (ilib, slib, elib) = res['src'], res['lib']
        worst, diffs = 0, []
        for a, c in zip(ssrc, slib):
            ia, ic = img(a['png']), img(c['png'])
            n = sum(1 for px in ImageChops.difference(ia, ic).getdata() if max(px) > 2)
            if n:
                diffs.append(f"{a['name']}:{n}px")
                w = Image.new('RGB', (960, 480)); w.paste(ia, (0, 0)); w.paste(ic, (480, 0)); w.save(os.path.join(out, f"diff-{dog}-{a['name']}.png"))
            worst = max(worst, n)
        ok = len(ssrc) == len(slib) and not diffs and not esrc and not elib
        lines.append(f"{'SAME' if ok else 'DIFF'} {dog}: frames {len(ssrc)}/{len(slib)}, differing {len(diffs)}, worst {worst}px | "
                     f"mouth src={isrc['mouthKind']} lib={ilib['mouthKind']} | errors src={esrc} lib={elib} | {' '.join(diffs[:12])}")
        print(lines[-1], flush=True)
        for sh in slib:
            if sh['name'].split('-')[0] in ('sit', 'sleep', 'standup'):
                img(sh['png']).save(os.path.join(out, f"lib-{dog}-{sh['name']}.png"))
    b.close()
open(os.path.join(here, 'result.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
