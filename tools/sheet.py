#!/usr/bin/env python3
"""Лист «все блоки и вещи с названиями»: shots/vse_bloki_*.png (нужен shots/catalog.json от tools/catalog.mjs)."""
import json
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, 'web', 'textures')
OUT = os.path.join(ROOT, 'shots')
cat = json.load(open(os.path.join(OUT, 'catalog.json')))

FONT = None
for f in ['/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc', '/Library/Fonts/Arial.ttf']:
    if os.path.exists(f):
        FONT = f
        break
font = ImageFont.truetype(FONT, 13)
title_font = ImageFont.truetype(FONT, 30)
head_font = ImageFont.truetype(FONT, 20)
_cache = {}


def tex(name):
    if name not in _cache:
        p = os.path.join(TEX, name + '.png') if name.startswith('items/') else os.path.join(TEX, 'blocks', name + '.png')
        _cache[name] = Image.open(p).convert('RGBA').resize((16, 16), Image.NEAREST)
    return _cache[name]


def face(canvas, img, p0, e1, e2, dark):
    """Кладёт картинку img на параллелограмм p0 + u*e1 + v*e2 (u,v ∈ 0..1)."""
    W, H = img.size
    a, b, c, d = e1[0] / W, e2[0] / H, e1[1] / W, e2[1] / H
    det = a * d - b * c
    ia, ib, ic, id_ = d / det, -b / det, -c / det, a / det
    data = (ia, ib, -(ia * p0[0] + ib * p0[1]), ic, id_, -(ic * p0[0] + id_ * p0[1]))
    if dark:
        px = img.load()
        img = img.copy()
        q = img.load()
        for y in range(H):
            for x in range(W):
                r, g, bb, al = px[x, y]
                q[x, y] = (int(r * dark), int(g * dark), int(bb * dark), al)
    layer = img.transform(canvas.size, Image.AFFINE, data, resample=Image.NEAREST)
    mask = Image.new('L', canvas.size, 0)
    pts = [p0, (p0[0] + e1[0], p0[1] + e1[1]), (p0[0] + e1[0] + e2[0], p0[1] + e1[1] + e2[1]), (p0[0] + e2[0], p0[1] + e2[1])]
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    m2 = Image.composite(layer.split()[3], Image.new('L', canvas.size, 0), mask)
    canvas.paste(layer, (0, 0), m2)


def iso_boxes(t, boxes, size=64):
    cv = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    s = size * .5
    cx, cy = size / 2, size * .27

    def P(x, y, z):
        return (cx + (x - z) * s * .866, cy + (x + z) * s * .5 - (y - 1) * s)

    for (x0, y0, z0, x1, y1, z1) in sorted(boxes, key=lambda b: (b[0] + b[2], b[1])):
        def crop(img, u0, v0, u1, v1):
            return img.crop((int(u0 * 16), int(v0 * 16), int(u1 * 16), int(v1 * 16))).resize((16, 16), Image.NEAREST)
        top = crop(tex(t['top']), x0, z0, x1, z1)
        face(cv, top, P(x0, y1, z0), (P(x1, y1, z0)[0] - P(x0, y1, z0)[0], P(x1, y1, z0)[1] - P(x0, y1, z0)[1]),
             (P(x0, y1, z1)[0] - P(x0, y1, z0)[0], P(x0, y1, z1)[1] - P(x0, y1, z0)[1]), None)
        side = crop(tex(t.get('front') or t['side']), x0, 1 - y1, x1, 1 - y0)
        a0 = P(x0, y1, z1)
        face(cv, side, a0, (P(x1, y1, z1)[0] - a0[0], P(x1, y1, z1)[1] - a0[1]), (P(x0, y0, z1)[0] - a0[0], P(x0, y0, z1)[1] - a0[1]), .82)
        side2 = crop(tex(t['side']), 1 - z1, 1 - y1, 1 - z0, 1 - y0)
        b0 = P(x1, y1, z1)
        face(cv, side2, b0, (P(x1, y1, z0)[0] - b0[0], P(x1, y1, z0)[1] - b0[1]), (P(x1, y0, z1)[0] - b0[0], P(x1, y0, z1)[1] - b0[1]), .64)
    return cv


def icon(e, size=64):
    if e['shape'] == 'cube':
        return iso_boxes(e['tex'], [(0, 0, 0, 1, 1, 1)], size)
    if e['shape'] == 'slab':
        return iso_boxes(e['tex'], [(0, 0, 0, 1, .5, 1)], size)
    if e['shape'] == 'stairs':
        return iso_boxes(e['tex'], [(0, 0, 0, 1, .5, 1), (0, .5, 0, 1, 1, .5)], size)
    if e.get('layers'):
        im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
        for L in e['layers']:
            name, col = L[0], (L[1] if len(L) > 1 else None)
            t = tex(name)
            if col:
                c = col.lstrip('#') if isinstance(col, str) else '%06x' % col
                cr, cg, cb = int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)
                t = t.copy(); q = t.load()
                for y in range(16):
                    for x in range(16):
                        r, g, b, a = q[x, y]
                        q[x, y] = (r * cr // 255, g * cg // 255, b * cb // 255, a)
            im.alpha_composite(t)
        return im.resize((48, 48), Image.NEAREST)
    name = e['icon'] or e['tex']['side']
    im = tex(name)
    if e['dyeable']:
        px = im.load()
        im = im.copy()
        q = im.load()
        for y in range(16):
            for x in range(16):
                r, g, b, a = px[x, y]
                q[x, y] = (r * 160 // 255, g * 102 // 255, b * 58 // 255, a)
    return im.resize((48, 48), Image.NEAREST)


def wrap(text, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if font.getlength(t) <= width:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines[:3]


CATS = [('build', 'Стройка'), ('nature', 'Природа'), ('stairs', 'Ступеньки и плиты'), ('color', 'Цветные'),
        ('ores', 'Руды и металлы'), ('deco', 'Утварь'), ('plants', 'Растения'), ('hell', 'Пекло'),
        ('tools', 'Инструменты'), ('armor', 'Одежда'), ('food', 'Еда'), ('items', 'Вещи и краски'),
        ('potion', 'Зелья'), ('eggs', 'Яйца призыва')]


def render(cats, fname, title):
    COLS, CW, CH = 12, 112, 116
    groups = [(n, [e for e in cat if e['cat'] == k]) for k, n in cats]
    groups = [g for g in groups if g[1]]
    rows = sum((len(g[1]) + COLS - 1) // COLS for g in groups)
    H = 70 + rows * CH + len(groups) * 40
    im = Image.new('RGB', (COLS * CW + 20, H), (34, 38, 46))
    d = ImageDraw.Draw(im)
    d.text((14, 16), title, font=title_font, fill=(255, 214, 90))
    y = 64
    for gname, items in groups:
        d.text((14, y + 8), f'{gname} — {len(items)}', font=head_font, fill=(140, 200, 255))
        y += 40
        for i, e in enumerate(items):
            cx = 10 + (i % COLS) * CW
            cy = y + (i // COLS) * CH
            d.rounded_rectangle((cx + 2, cy + 2, cx + CW - 4, cy + CH - 4), 8, fill=(46, 51, 62))
            ic = icon(e)
            im.paste(ic, (cx + (CW - ic.width) // 2, cy + 8 + (64 - ic.height) // 2), ic)
            for li, line in enumerate(wrap(e['name'], CW - 12)):
                w = font.getlength(line)
                d.text((cx + (CW - w) / 2, cy + 74 + li * 14), line, font=font, fill=(235, 235, 235))
        y += ((len(items) + COLS - 1) // COLS) * CH
    im.save(os.path.join(OUT, fname))
    return fname


render(CATS[:4], 'vse_bloki_1.png', 'Кубокрафт — все блоки (часть 1)')
render(CATS[4:8], 'vse_bloki_2.png', 'Кубокрафт — все блоки (часть 2)')
render(CATS[8:12], 'vse_veshi.png', 'Кубокрафт — все вещи')
render(CATS[12:], 'vse_zelya_yaica.png', 'Кубокрафт — зелья и яйца призыва')
print('ok')
