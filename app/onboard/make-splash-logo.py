# [ob6] (2026-12-15) makes app/onboard/splash-logo.png (the owner's logo, grey surround cleared, 2x Lanczos) and splash-dog.png (the poodle
# alone, for the first welcome page). Needs Pillow + numpy. Usage:
#   python app/onboard/make-splash-logo.py docs/feedback/2026-12-14/logo-original.png app/onboard/splash-logo.png app/onboard/splash-dog.png
import sys, numpy as np
from PIL import Image, ImageFilter
from collections import deque
src, out, outdog = sys.argv[1:4]
im = Image.open(src).convert('RGB')
im = im.resize((im.width*2, im.height*2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
a = np.asarray(im).astype(np.float32)
H, W, _ = a.shape
grey = np.array([231,225,219], np.float32)
d = np.abs(a - grey).max(axis=2)
def flood(cand, seeds):
    m = np.zeros((H,W), bool); q = deque()
    for y,x in seeds:
        if cand[y,x] and not m[y,x]: m[y,x]=True; q.append((y,x))
    while q:
        y,x = q.popleft()
        for yy,xx in ((y-1,x),(y+1,x),(y,x-1),(y,x+1)):
            if 0<=yy<H and 0<=xx<W and cand[yy,xx] and not m[yy,xx]: m[yy,xx]=True; q.append((yy,xx))
    return m
edges = [(0,x) for x in range(W)]+[(H-1,x) for x in range(W)]+[(y,0) for y in range(H)]+[(y,W-1) for y in range(H)]
bg = flood(d < 10, edges) | (d < 7)   # plus grey enclosed by the outline (the ear tuft): the background shows there too
# band: non-bg pixels within 3 px of bg -> unmix against grey, foreground = ink or yellow
def dil(m, n):
    for _ in range(n):
        m2 = m.copy(); m2[1:]|=m[:-1]; m2[:-1]|=m[1:]; m2[:,1:]|=m[:,:-1]; m2[:,:-1]|=m[:,1:]; m = m2
    return m
band = dil(bg, 3) & ~bg
alpha = np.where(bg, 0.0, 1.0)
rgb = a.copy()
ink = np.zeros(3, np.float32); yel = np.array([254,239,197], np.float32)
ys, xs = np.nonzero(band)
for y, x in zip(ys, xs):
    p = a[y,x]; best=None
    for f in (ink, yel):
        v = f - grey; t = float(np.dot(p-grey, v)/np.dot(v,v)); t = min(1,max(0,t))
        err = np.linalg.norm(grey + t*v - p)
        if best is None or err < best[0]: best=(err,t,f)
    err,t,f = best
    if err > 18: t = 1.0; f = p   # something else (should not happen): keep
    alpha[y,x] = t; rgb[y,x] = f if t < 1 else p
out_im = np.dstack([np.clip(rgb,0,255), np.clip(alpha*255,0,255)]).astype(np.uint8)
Image.fromarray(out_im, 'RGBA').save(out, optimize=True)
print('saved', out, W, H)
# the poodle alone: crop past the R, paint the R's corner with the blob, fade the blob's cut edge on the left (the ink stays)
x0 = 668; dog = out_im[:, x0:].copy().astype(np.float32)
hh, ww = dog.shape[:2]
yel4 = np.array([254,239,197,255], np.float32)
dog[150:248, :50] = yel4        # under the R (no dog lines there)
isyel = (np.abs(dog[:,:,:3]-yel4[:3]).max(axis=2) < 30) & (dog[:,:,3] > 0)
xs = np.arange(ww)[None,:].repeat(hh,0)
fade = np.clip((xs - 4) / 90.0, 0, 1) ** 1.4
ink = (dog[:,:,:3].max(axis=2) < 120) & (dog[:,:,3] > 128)
first = np.where(ink.any(axis=1), ink.argmax(axis=1), ww)
fade = np.where(xs < first[:,None], fade, 1.0)   # only the blob left of the dog's outline fades
dog[:,:,3] = np.where(isyel, dog[:,:,3]*fade, dog[:,:,3])
Image.fromarray(np.clip(dog,0,255).astype(np.uint8),'RGBA').save(outdog)
print('dog', ww, hh)
