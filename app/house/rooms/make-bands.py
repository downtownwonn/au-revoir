"""The table round the pop-up room, continued above and below each 9:16 room picture, so tall phones show no empty bands.
Run: python app/house/rooms/make-bands.py   -> rooms/band-<room>-<day|night>-<top|bottom>.webp (1080 wide)
The colours start exactly at the picture's own edge row and soften with distance; at the bottom the book's spine, which
touches the edge, is closed with its own rounded rim and a soft contact shadow."""
from pathlib import Path
import numpy as np, cv2
here = Path(__file__).parent
ART = {'poodle-day': '../day-corrected.jpg', 'poodle-night': '../night.webp', **{f'{b}-{t}': f'{b}-{t}.webp' for b in ('jindo', 'corgi', 'border-collie') for t in ('day', 'night')}}
W, H = 1080, 420
rng = np.random.default_rng(7)

def read(path): return cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)
def grow(edge):   # rows away from the edge row: softer and softer
    out, mean = np.empty((H, W, 3), np.float32), cv2.GaussianBlur(edge[None], (0, 0), 260, borderType=cv2.BORDER_REPLICATE)[0]
    for d in range(H):
        row = cv2.GaussianBlur(edge[None], (0, 0), 1 + .55 * d, borderType=cv2.BORDER_REPLICATE)[0]
        k = min(1, d / H) ** 1.2 * .8
        out[d] = row * (1 - k) + mean * k
    return out
def grain(shape, amount):
    fine = cv2.GaussianBlur(rng.normal(0, 1, shape).astype(np.float32), (0, 0), 1.1); soft = cv2.GaussianBlur(rng.normal(0, 1, shape).astype(np.float32), (0, 0), 14)
    return (fine / fine.std() * .55 + soft / soft.std() * .8)[..., None] * amount
def save(name, image): cv2.imencode('.webp', np.clip(image, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])[1].tofile(here / name)

for name, file in ART.items():
    art = read(here / file); art = cv2.resize(art, (W, round(art.shape[0] * W / art.shape[1])), interpolation=cv2.INTER_AREA if art.shape[1] > W else cv2.INTER_CUBIC).astype(np.float32)
    amount = 1.6 if name.endswith('day') else .9
    save(f'band-{name}-top.webp', (grow(art[:3].mean(0)) + grain((H, W), amount))[::-1])
    edge = art[-3:].mean(0); x = np.arange(W)
    left, right = edge[int(.22 * W):int(.27 * W)].mean(0), edge[int(.72 * W):int(.77 * W)].mean(0)
    table = left + (right - left) * np.clip((x / W - .25) / .5, 0, 1)[:, None]
    spine = np.where((np.abs(edge - table).sum(1) > 60) & (x > .25 * W) & (x < .75 * W))[0]; a, b = spine.min() - 7, spine.max() + 7
    clean = edge.copy(); clean[a:b] = edge[a - 6:a].mean(0) + (edge[b:b + 6].mean(0) - edge[a - 6:a].mean(0)) * np.linspace(0, 1, b - a)[:, None]
    band = grow(clean); y = np.arange(H)[:, None]; mid, half = (a + b) / 2, (b - a) / 2; t = np.clip(1 - ((x - mid) / half) ** 2, 0, None)
    shade = np.exp(-np.clip(y - 6, 0, None) / 13.) * np.clip(1.15 - ((x - mid) / (half * 1.12)) ** 2, 0, 1) * np.clip((y + 1) / 10, 0, 1) * .3
    band *= 1 - shade[..., None]
    rim = 10 * np.sqrt(t); cover = np.clip(rim - y + .5, 0, 1)[..., None]
    band = band * (1 - cover) + edge[None] * (1 - .035 * np.minimum(y, 12))[..., None] * cover
    save(f'band-{name}-bottom.webp', band + grain((H, W), amount))
print(sum(f.stat().st_size for f in here.glob('band-*.webp')) // 1024, 'KB')
