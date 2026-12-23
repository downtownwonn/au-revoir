"""Empty-cushion overlays for the house rooms (2026-12-13, owner's art).

The owner painted the room once more with no dog on the cushion ('빈쿠션낮.png' / '빈쿠션밤.png' in the main folder's
자료/집 그림/, local only). Its wall frame and album show a different dog, so the whole picture is never used: only the
cushion and the rug are cut out, aligned to each breed's room (ORB features + RANSAC similarity on the furniture and
floor, the dog area left out), colour-matched to that room (a 3 x 4 colour transform fitted on the pixels the two
pictures share round the cushion) and saved with a feathered alpha edge as one overlay per room picture:

    app/house/rooms/empty-cushion-<room>-<day|night>.webp   (+ the box in the room's 670 x 1190 space in
                                                              empty-cushion.json, read by room-art.js)

The edge is opaque over everything that differs (the old dog and a margin round it), falls off over the rug, and
never reaches the wall. Re-run when a room picture or the owner's empty-cushion art changes:

    python app/house/rooms/make-empty-cushion.py "<main folder>/자료/집 그림" [--sheet out.png]
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
HOUSE = HERE.parent
ROOMS = {   # room id -> (day picture, night picture), as in room-art.js
    'poodle': (HOUSE / 'day-corrected.jpg', HOUSE / 'night.webp'),
    'jindo': (HERE / 'jindo-day.webp', HERE / 'jindo-night.webp'),
    'corgi': (HERE / 'corgi-day.webp', HERE / 'corgi-night.webp'),
    'border-collie': (HERE / 'border-collie-day.webp', HERE / 'border-collie-night.webp'),
}
W, H = 670, 1190   # the room's overlay space (before the mirror)
# in that space: the region the cut may use (cushion + rug), and the dog area left out of the alignment
ROI = (0, 700, 470, 1040)
DOG = (80, 700, 400, 900)


def read(path):
    data = np.fromfile(str(path), np.uint8)   # Korean paths: imdecode, not imread
    image = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if image is None:
        raise SystemExit(f'cannot read {path}')
    return image


def align(src, dst):
    """Similarity transform taking src pixels onto dst pixels, from features outside the dog area."""
    sx, sy = dst.shape[1] / W, dst.shape[0] / H
    mask_d = np.full(dst.shape[:2], 255, np.uint8)
    x0, y0, x1, y1 = DOG
    mask_d[int(y0 * sy):int(y1 * sy), int(x0 * sx):int(x1 * sx)] = 0
    mask_d[:int(470 * sy), :int(240 * sx)] = 0   # the wall picture and the album differ
    mask_d[int(400 * sy):int(640 * sy), :int(290 * sx)] = 0
    k = dst.shape[1] / src.shape[1]
    src_k = cv2.resize(src, (dst.shape[1], round(src.shape[0] * k)), interpolation=cv2.INTER_AREA)
    mask_s = cv2.resize(mask_d, (src_k.shape[1], src_k.shape[0]), interpolation=cv2.INTER_NEAREST)
    orb = cv2.ORB_create(6000)
    ka, da = orb.detectAndCompute(cv2.cvtColor(src_k, cv2.COLOR_BGR2GRAY), mask_s)
    kb, db = orb.detectAndCompute(cv2.cvtColor(dst, cv2.COLOR_BGR2GRAY), mask_d)
    matches = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(da, db, k=2)
    good = [m for m, n in (p for p in matches if len(p) == 2) if m.distance < .75 * n.distance]
    a = np.float32([ka[m.queryIdx].pt for m in good])
    b = np.float32([kb[m.trainIdx].pt for m in good])
    M, inliers = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=3, maxIters=5000)
    M = M @ np.array([[k, 0, 0], [0, k, 0], [0, 0, 1]])   # from the original src pixels
    return M, int(inliers.sum()), len(good)


def colour_fit(src, dst, weight):
    """3 x 4 colour transform src -> dst, fitted where weight > 0 (robust: two passes, the worst 20 % dropped)."""
    ys, xs = np.nonzero(weight)
    s = src[ys, xs].astype(np.float64)
    d = dst[ys, xs].astype(np.float64)
    A = np.hstack([s, np.ones((len(s), 1))])
    keep = np.ones(len(s), bool)
    for _ in range(2):
        T, *_ = np.linalg.lstsq(A[keep], d[keep], rcond=None)
        err = np.abs(A @ T - d).sum(1)
        keep = err < np.quantile(err, .8)
    return T


def build(room, time, src_path, dst_path):
    dst = read(dst_path)
    src = read(src_path)
    M, inl, good = align(src, dst)
    h, w = dst.shape[:2]
    sx, sy = w / W, h / H
    warped = cv2.warpAffine(src, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

    x0, y0, x1, y1 = (int(ROI[0] * sx), int(ROI[1] * sy), int(ROI[2] * sx), int(ROI[3] * sy))
    roi = np.zeros((h, w), np.uint8)
    roi[y0:y1, x0:x1] = 1
    # the rug + cushion: an ellipse round the cushion, inside the rug's scalloped edge
    region = np.zeros((h, w), np.uint8)
    cv2.ellipse(region, (int(232 * sx), int(880 * sy)), (int(196 * sx), int(108 * sy)), 0, 0, 360, 255, -1)
    cv2.ellipse(region, (int(232 * sx), int(812 * sy)), (int(132 * sx), int(78 * sy)), 0, 0, 360, 255, -1)

    # colour: fitted on the rug ring round the cushion (both pictures show the same rug there)
    ring = np.zeros((h, w), np.uint8)
    cv2.ellipse(ring, (int(232 * sx), int(890 * sy)), (int(205 * sx), int(112 * sy)), 0, 0, 360, 255, -1)
    cv2.ellipse(ring, (int(232 * sx), int(850 * sy)), (int(150 * sx), int(80 * sy)), 0, 0, 360, 0, -1)
    T = colour_fit(warped, dst, ring)
    flat = warped.reshape(-1, 3).astype(np.float64)
    matched = np.clip(np.hstack([flat, np.ones((len(flat), 1))]) @ T, 0, 255).reshape(h, w, 3).astype(np.uint8)

    # everything that differs inside the region (the old dog) must be covered, with a margin
    diff = cv2.GaussianBlur(np.abs(matched.astype(np.int16) - dst.astype(np.int16)).sum(2).astype(np.float32), (0, 0), 2 * sx)
    differs = ((diff > 60) & (region > 0) & (roi > 0)).astype(np.uint8) * 255
    differs = cv2.morphologyEx(differs, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    core = cv2.dilate(differs, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(26 * sx) | 1, int(26 * sx) | 1)))
    # alpha: the region feathered softly, the core (dog + margin) solid
    soft = cv2.GaussianBlur(cv2.erode(region, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(18 * sx) | 1,) * 2)).astype(np.float32),
                            (0, 0), 9 * sx) / 255
    hard = cv2.GaussianBlur(core.astype(np.float32), (0, 0), 3 * sx) / 255
    alpha = np.clip(np.maximum(soft, hard), 0, 1) * (roi > 0)
    alpha[alpha < .01] = 0

    ys, xs = np.nonzero(alpha)
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    rgba = np.dstack([matched, (alpha * 255).astype(np.uint8)])[by0:by1, bx0:bx1]
    name = f'empty-cushion-{room}-{time}.webp'
    ok, data = cv2.imencode('.webp', rgba, [cv2.IMWRITE_WEBP_QUALITY, 88])
    (HERE / name).write_bytes(data.tobytes())

    # the composite, for the check sheet; how much of the old dog still differs after the overlay
    a3 = alpha[..., None]
    out = (matched * a3 + dst * (1 - a3)).astype(np.uint8)
    left = float(((diff > 60) & (region > 0) & (roi > 0) & (alpha < .9)).sum()) / max(1, int((region > 0).sum()))
    box = [round(bx0 / sx, 2), round(by0 / sy, 2), round((bx1 - bx0) / sx, 2), round((by1 - by0) / sy, 2)]
    print(f'{room:14s} {time:5s} inliers {inl}/{good} scale {np.hypot(*M[0, :2]):.3f} box {box} uncovered {left:.4f} {len(data) // 1024} KB')
    return name, box, out


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    art = Path(sys.argv[1])
    sources = {'day': art / '빈쿠션낮.png', 'night': art / '빈쿠션밤.png'}
    boxes, sheet = {}, []
    for room, pics in ROOMS.items():
        for time, path in zip(('day', 'night'), pics):
            name, box, out = build(room, time, sources[time], path)
            boxes.setdefault(room, {})[time] = {'file': f'rooms/{name}', 'box': box}
            h, w = out.shape[:2]
            crop = out[int(680 * h / H):int(1060 * h / H), 0:int(500 * w / W)]
            sheet.append(cv2.resize(crop, (500, 380)))
    (HERE / 'empty-cushion.json').write_text(json.dumps(boxes, indent=1) + '\n', encoding='utf-8')
    if '--sheet' in sys.argv:
        rows = [np.hstack(sheet[i:i + 4]) for i in range(0, len(sheet), 4)]
        cv2.imencode('.png', np.vstack(rows))[1].tofile(sys.argv[sys.argv.index('--sheet') + 1])


if __name__ == '__main__':
    main()
