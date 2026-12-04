"""Au revoir - house: an end-to-end check in a real browser (Playwright).
  node house/server/server.mjs 8300 &            (AUREVOIR_AI=off for the rule composer only)
  python house/test/make-samples.py /tmp/samples
  python house/test/e2e.py http://127.0.0.1:8300 /tmp/samples /tmp/shots [house|app|all]
house: the room, a first import (12 photos), the album, a locked title, a later import (4 new + 1 duplicate), a letter,
       the frame, and the store surviving a reload.   app: the garden still starts, the cottage tap walks the dog to
       the door, the house opens, the world waits, and it runs again after leaving.
Prints one line per check and exits 1 if any failed."""
import glob, json, os, sys
from playwright.sync_api import sync_playwright

BASE, SAMPLES, SHOTS = sys.argv[1], sys.argv[2], sys.argv[3]
WHAT = sys.argv[4] if len(sys.argv) > 4 else 'all'
os.makedirs(SHOTS, exist_ok=True)
fails, errors = [], []


def check(name, ok, detail=''):
    print(('ok   ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail else ''), flush=True)
    if not ok: fails.append(name)


def new_page(browser):
    page = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=False).new_page()
    # a plain static server has no /api: the 404 of that probe is expected (the rule composer takes over)
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '/api/health' not in (m.location or {}).get('url', '') else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    return page


STATE = '''() => { const S = window.__house.memory.state; return { ai: S.ai, assets: S.assets.size, letters: S.letters.length,
  moments: S.moments.map((m) => ({ id: m.id, n: m.assetIds.length, trip: m.trip, albumId: m.albumId })),
  albums: S.albums.map((a) => ({ id: a.id, title: a.title, theme: a.theme, source: a.source, locks: a.locks, questions: a.questions.map((q) => q.text),
    pages: a.pages.map((p) => ({ id: p.id, momentId: p.momentId, template: p.template, photoIds: p.photoIds, caption: p.caption, captionBy: p.captionBy, decor: p.decor })) })) }; }'''


def upload(page, files, timeout):
    before = page.get_attribute('.hs-status', 'data-report')
    page.set_input_files('.hs-add input[type=file]', files)
    page.wait_for_function('(b) => { const r = document.querySelector(".hs-status")?.dataset.report; return r && r !== b; }', arg=before, timeout=timeout)
    return json.loads(page.get_attribute('.hs-status', 'data-report')), page.inner_text('.hs-status')


def house(browser):
    page = new_page(browser)
    page.goto(f'{BASE}/house/?reset=1&name=%EC%9A%B0%EC%9C%A0'); page.wait_for_function('window.__house'); page.wait_for_timeout(1500)
    page.screenshot(path=f'{SHOTS}/01-room-empty.png')
    check('room: four pieces of furniture are buttons with names', page.locator('.hs-piece[data-open]').count() == 4)

    page.click('[data-open=shelf]')
    r, text = upload(page, sorted(glob.glob(f'{SAMPLES}/set1/*.jpg')), 300000)
    s = page.evaluate(STATE); ids = [i for a in s['albums'] for p in a['pages'] for i in p['photoIds']]
    print('     ', text); print('     ', [(a['title'], a['theme'], len(a['pages']), a['source']) for a in s['albums']])
    check('first import: 12 photos read, none failed', r['added'] == 12 and not r['failed'], json.dumps(r, ensure_ascii=False))
    check('first import: EXIF time + GPS give 6 moments, the trip is one', [m['n'] for m in s['moments']] == [3, 2, 1, 1, 1, 4] and s['moments'][5]['trip'], str([(m['n'], m['trip']) for m in s['moments']]))
    check('first import: every photo is on exactly one page', sorted(ids) == sorted(set(ids)) and len(ids) == 12, f'{len(ids)} placed')
    check('first import: composer is the one the server offers', r['composer'] == (s['ai'] or 'rule') and not r['aiError'], f"composer={r['composer']} ai={s['ai']} err={r['aiError']}")
    page.wait_for_timeout(400); page.screenshot(path=f'{SHOTS}/02-shelf.png')

    page.locator('.hs-album').first.click(); page.wait_for_selector('.sb-page img'); page.wait_for_timeout(700)
    page.screenshot(path=f'{SHOTS}/03-album-top.png')
    page.locator('.sb-page').nth(1).scroll_into_view_if_needed(); page.wait_for_timeout(300); page.screenshot(path=f'{SHOTS}/04-album-page.png')
    if page.locator('.sb-qs').count(): page.locator('.sb-qs').scroll_into_view_if_needed(); page.wait_for_timeout(300); page.screenshot(path=f'{SHOTS}/05-album-questions.png')
    page.locator('.sb-cover h3').click(); page.keyboard.press('ControlOrMeta+A'); page.keyboard.type('우유의 봄'); page.keyboard.press('Enter'); page.wait_for_timeout(300)
    s1 = page.evaluate(STATE); first = s1['albums'][0]
    check('edit: a retitled album is locked', first['title'] == '우유의 봄' and first['locks'].get('title') is True, first['title'])

    page.click('.hs-back')
    r2, text2 = upload(page, sorted(glob.glob(f'{SAMPLES}/set2/*.jpg')), 300000)
    s2 = page.evaluate(STATE); ids2 = [i for a in s2['albums'] for p in a['pages'] for i in p['photoIds']]
    print('     ', text2); print('     ', [(a['title'], a['theme'], len(a['pages']), a['source']) for a in s2['albums']])
    check('later import: 4 new, 1 duplicate skipped', r2['added'] == 4 and r2['duplicates'] == 1, json.dumps(r2, ensure_ascii=False))
    check('later import: 2 existing moments grew, 1 new moment', r2['touched'] == 2 and r2['created'] == 1 and [m['n'] for m in s2['moments']] == [4, 2, 1, 1, 1, 5, 2], str([m['n'] for m in s2['moments']]))
    check('later import: every photo still on exactly one page', sorted(ids2) == sorted(set(ids2)) and len(ids2) == 16, f'{len(ids2)} placed')
    old = {p['id']: p for a in s1['albums'] for p in a['pages']}; now = {p['id']: p for a in s2['albums'] for p in a['pages']}
    check('later import: no existing page was rewritten', all(now.get(k) == v for k, v in old.items()))
    check('later import: the locked title was kept', any(a['id'] == first['id'] and a['title'] == '우유의 봄' for a in s2['albums']))
    page.screenshot(path=f'{SHOTS}/06-shelf-after-second-import.png')

    page.click('.hs-back'); page.click('[data-open=desk]'); page.fill('.hs-letter textarea', '오늘은 네가 좋아하던 공원에 다녀왔어.\n보고 싶다.'); page.screenshot(path=f'{SHOTS}/07-desk.png')
    page.click('.hs-row .hs-btn'); page.click('[data-open=letters]'); page.wait_for_selector('.hs-mail')
    check('letter: written at the desk, kept in the letter box', page.locator('.hs-mail').count() == 1 and page.inner_text('.hs-count') == '1')
    page.click('.hs-back'); page.click('[data-open=frame]'); page.wait_for_selector('.hs-viewer img'); page.wait_for_timeout(300); page.screenshot(path=f'{SHOTS}/08-frame.png')
    page.click('.hs-back'); page.wait_for_timeout(300); page.screenshot(path=f'{SHOTS}/09-room-filled.png')

    page.goto(f'{BASE}/house/?name=%EC%9A%B0%EC%9C%A0'); page.wait_for_function('window.__house')
    s3 = page.evaluate(STATE)
    check('reload: photos, albums and the letter are still there', s3['assets'] == 16 and len(s3['albums']) == len(s2['albums']) and s3['letters'] == 1, f"{s3['assets']} photos, {len(s3['albums'])} albums")
    with open(f'{SHOTS}/state.json', 'w', encoding='utf-8') as f: json.dump(s3, f, ensure_ascii=False, indent=1)


def app(browser):
    page = new_page(browser)
    page.goto(f'{BASE}/app/?intro=0', wait_until='commit'); page.wait_for_function('window.__ready === true', timeout=300000)   # a software-GL browser builds the world slowly
    check('app: the garden still starts with its own UI', page.locator('.dg-btn').count() == 1 and page.locator('.ia-call').count() == 1 and page.locator('.gt-gear').count() >= 1)
    page.evaluate('''() => { window.__steps = 0; __map.H.onStep(() => { window.__steps++; }); }''')
    # stand the dog a few steps from the door and keep it from wandering off (the camera follows the dog), then press
    # the cottage. The press point is worked out right before the press, from where the camera is at that moment.
    AIM = '''(place) => { const H = __map.H, T = H.THREE, d = __app.DOOR.door, dog = __map.dog, r = H.renderer.domElement.getBoundingClientRect(), o = __app.DOOR.target();
      if (!o) return null;
      if (place) { for (const [dx, dz] of [[2.8, 0], [3, 0.6], [2.6, -0.8], [3.4, 0], [2.4, 1.2]]) if (__map.teleport(d.x + dx, d.z + dz) !== false && Math.hypot(dog.position.x - d.x, dog.position.z - d.z) > 2.4) break;
        __app.LEAD.on = true; __app.LEAD.t = -60; }
      const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3()), from = Math.hypot(dog.position.x - d.x, dog.position.z - d.z);
      for (const k of [0, 0.25, 0.5]) {   // the cottage's middle, then points toward the dog's side of it
        const v = new T.Vector3(c.x + (dog.position.x - c.x) * k, 2.2, c.z + 2.4).project(H.camera), x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
        if (x > 14 && x < r.width - 14 && y > 110 && y < r.height - 220) return { x, y, from };
      } return null; }'''
    spot = page.evaluate(AIM, True)
    check('app: the cottage can be brought on screen', spot is not None)
    page.wait_for_timeout(2500); page.screenshot(path=f'{SHOTS}/10-garden-house.png')
    spot = page.evaluate(AIM, False) or {'x': 195, 'y': 300, 'from': None}
    check('app: the dog starts away from the door', spot['from'] is not None and spot['from'] > 2.3, str(spot['from']))
    page.mouse.click(spot['x'], spot['y'])
    try:
        page.wait_for_selector('.hs:not([hidden])', timeout=90000); opened = True
    except Exception: opened = False
    check('app: tapping the cottage walks the dog to the door and opens the house', opened, json.dumps(spot))
    if not opened: page.screenshot(path=f'{SHOTS}/11-tap-failed.png'); page.evaluate('__app.DOOR.enter()'); page.wait_for_selector('.hs:not([hidden])', timeout=30000)
    page.wait_for_timeout(1500); page.screenshot(path=f'{SHOTS}/11-house-from-garden.png')
    a = page.evaluate('window.__steps'); page.wait_for_timeout(1200); b = page.evaluate('window.__steps')
    check('app: the world waits while inside', a == b, f'{b - a} steps')
    page.click('.hs-exit'); page.wait_for_timeout(1500); c = page.evaluate('window.__steps')
    check('app: leaving closes the house and the world runs again', page.locator('.hs[hidden]').count() == 1 and c > b, f'{c - b} steps')
    page.screenshot(path=f'{SHOTS}/12-garden-after.png')


with sync_playwright() as pw:
    try: browser = pw.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    except Exception: browser = pw.chromium.launch()
    if WHAT in ('house', 'all'): house(browser)
    if WHAT in ('app', 'all'): app(browser)
    browser.close()
real = [e for e in errors if 'favicon' not in e]
check('no console errors', not real, ' | '.join(real[:4])[:600])
sys.exit(1 if fails else 0)
