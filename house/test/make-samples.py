"""Au revoir - house: sample photos for checking the album pipeline without anyone's real pictures.
  python house/test/make-samples.py <out-dir>
Writes <out>/set1 (a first import: a morning walk, an evening at home, three mornings, a three-day trip) and
<out>/set2 (a later import: one more shot of that walk, one more of the trip, a new autumn day, and a copy of a
set1 file). Every JPEG carries EXIF DateTimeOriginal and GPS, which is what house/memory/ingest.js reads.
`stamp(path, when, place)` is also used to give real test photos a date and a place."""
import os, random, shutil, sys
from PIL import Image, ImageDraw

HOME, PARK, JEJU, JEJU2 = (37.5665, 126.9780), (37.5710, 126.9900), (33.4996, 126.5312), (33.2541, 126.5601)


def dms(v):
    v = abs(v); d = int(v); m = int((v - d) * 60); s = round(((v - d) * 60 - m) * 60, 2)
    return (float(d), float(m), float(s))


def stamp(path, when, place=None, image=None):
    im = image or Image.open(path)
    exif = Image.Exif()
    exif[0x0132] = when                                   # DateTime
    exif.get_ifd(0x8769)[0x9003] = when                   # Exif IFD: DateTimeOriginal
    if place:
        gps = exif.get_ifd(0x8825)
        gps[1], gps[2], gps[3], gps[4] = ('N' if place[0] >= 0 else 'S'), dms(place[0]), ('E' if place[1] >= 0 else 'W'), dms(place[1])
    im.convert('RGB').save(path, 'JPEG', quality=88, exif=exif)


def dog(d, x, y, k, coat):
    d.ellipse([x - 60 * k, y - 34 * k, x + 60 * k, y + 30 * k], fill=coat)                                 # body
    for lx in (-42, -20, 22, 44): d.rounded_rectangle([x + lx * k - 9 * k, y + 10 * k, x + lx * k + 9 * k, y + 62 * k], 8 * k, fill=coat)
    d.ellipse([x + 34 * k, y - 78 * k, x + 104 * k, y - 16 * k], fill=coat)                                # head
    d.polygon([(x + 40 * k, y - 66 * k), (x + 52 * k, y - 104 * k), (x + 66 * k, y - 70 * k)], fill='#b98a5e')
    d.polygon([(x + 76 * k, y - 72 * k), (x + 92 * k, y - 104 * k), (x + 100 * k, y - 62 * k)], fill='#b98a5e')
    d.ellipse([x + 78 * k, y - 54 * k, x + 86 * k, y - 46 * k], fill='#3a2a22'); d.ellipse([x + 96 * k, y - 44 * k, x + 108 * k, y - 34 * k], fill='#3a2a22')
    d.line([(x - 56 * k, y - 16 * k), (x - 86 * k, y - 60 * k)], fill=coat, width=int(14 * k))             # tail


def scene(kind, seed, size=(1280, 960)):
    r = random.Random(seed); w, h = size; im = Image.new('RGB', size); d = ImageDraw.Draw(im)
    if kind == 'park':
        d.rectangle([0, 0, w, h * .55], fill='#bfe0f2'); d.rectangle([0, h * .55, w, h], fill='#9ccf7c')
        for _ in range(4): x = r.randrange(w); d.rectangle([x - 12, h * .32, x + 12, h * .58], fill='#8a6a4a'); d.ellipse([x - 90, h * .12, x + 90, h * .42], fill='#6fb062')
    elif kind == 'home':
        d.rectangle([0, 0, w, h * .62], fill='#f3e3c8'); d.rectangle([0, h * .62, w, h], fill='#c99b6b')
        d.rectangle([w * .08, h * .12, w * .34, h * .46], fill='#cfe6f5', outline='#ffffff', width=14); d.rounded_rectangle([w * .5, h * .66, w * .94, h * .86], 40, fill='#e8b9c4')
    elif kind == 'beach':
        d.rectangle([0, 0, w, h * .4], fill='#a9d8f0'); d.rectangle([0, h * .4, w, h * .58], fill='#4fa3c7'); d.rectangle([0, h * .58, w, h], fill='#ecd9a6')
        d.ellipse([w * .78, h * .06, w * .9, h * .22], fill='#ffe27a')
    else:   # autumn
        d.rectangle([0, 0, w, h * .5], fill='#e9d3b0'); d.rectangle([0, h * .5, w, h], fill='#c98f4e')
        for _ in range(60): x, y = r.randrange(w), r.randrange(int(h * .5), h); d.ellipse([x - 14, y - 8, x + 14, y + 8], fill=r.choice(['#d9642b', '#e3a02c', '#b5472a']))
    dog(d, r.uniform(.3, .7) * w, r.uniform(.66, .78) * h, r.uniform(1.4, 2.0), '#f1e2c4')
    return im.rotate(0) if seed % 4 else im.crop((w * .2, 0, w * .8, h))   # every fourth shot is a portrait


SET1 = [('park', '2024:05:12 10:00:00', PARK), ('park', '2024:05:12 10:07:00', PARK), ('park', '2024:05:12 10:40:00', PARK),
        ('home', '2024:05:12 20:10:00', HOME), ('home', '2024:05:12 20:12:00', HOME),
        ('home', '2024:05:13 08:30:00', HOME), ('home', '2024:05:14 08:30:00', HOME), ('home', '2024:05:15 08:30:00', HOME),
        ('beach', '2024:08:02 11:00:00', JEJU), ('beach', '2024:08:02 18:00:00', JEJU), ('beach', '2024:08:03 09:30:00', JEJU2), ('beach', '2024:08:04 10:00:00', JEJU)]
SET2 = [('park', '2024:05:12 10:55:00', PARK), ('beach', '2024:08:03 15:00:00', JEJU2), ('autumn', '2024:10:20 15:00:00', PARK), ('autumn', '2024:10:20 15:20:00', PARK)]

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'samples'
    for name, shots, base in (('set1', SET1, 0), ('set2', SET2, 100)):
        os.makedirs(os.path.join(out, name), exist_ok=True)
        for i, (kind, when, place) in enumerate(shots):
            path = os.path.join(out, name, f'{kind}-{i + 1:02d}.jpg'); stamp(path, when, place, scene(kind, base + i + 1))
    shutil.copy(os.path.join(out, 'set1', 'park-01.jpg'), os.path.join(out, 'set2', 'again-park-01.jpg'))
    print(f'{len(SET1)} + {len(SET2) + 1} files in {out}')
