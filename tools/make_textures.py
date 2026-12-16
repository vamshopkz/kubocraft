#!/usr/bin/env python3
"""Рисует стартовые текстуры Кубокрафта (картинки 16×16).

Каждый блок и предмет — отдельный PNG в web/textures/blocks и web/textures/items.
Свои картинки можно просто положить поверх (с тем же именем файла): скрипт
уже существующие файлы НЕ трогает. Перерисовать всё заново: --force.
Картинки могут быть и больше (32×32, 64×64) — игра сама подстроится.
Лист со всеми картинками: shots/textures.png
"""
import math
import os
import random
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BDIR = os.path.join(ROOT, 'web', 'textures', 'blocks')
IDIR = os.path.join(ROOT, 'web', 'textures', 'items')
FORCE = '--force' in sys.argv
S = 16
T = {}   # имя -> функция, рисующая блок
IT = {}  # имя -> функция, рисующая предмет


def reg(name):
    def deco(fn):
        T[name] = fn
        return fn
    return deco


def hexc(h, a=255):
    if isinstance(h, tuple):
        return h if len(h) == 4 else h + (a,)
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade(c, f):
    c = hexc(c)
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (c[3],)


def mix(a, b, t):
    a, b = hexc(a), hexc(b)
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)


def new(c=(0, 0, 0, 0)):
    return Image.new('RGBA', (S, S), c)


def R(name):
    return random.Random(name)


def put(im, x, y, c):
    im.putpixel((x % S, y % S), hexc(c))


def get(im, x, y):
    return im.getpixel((x % S, y % S))


def vnoise(name, fx=4, fy=4, octaves=2):
    """Плавный бесшовный шум 16×16 (значения 0..1): пятна, а не песок."""
    r = random.Random(name + 'vn')
    acc = [[0.0] * S for _ in range(S)]
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        cx, cy = fx * (2 ** o), fy * (2 ** o)
        g = [[r.random() for _ in range(cx)] for _ in range(cy)]
        for y in range(S):
            for x in range(S):
                u, v = x / S * cx, y / S * cy
                x0, y0 = int(u), int(v)
                tx, ty = u - x0, v - y0
                tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
                a = g[y0 % cy][x0 % cx]; b = g[y0 % cy][(x0 + 1) % cx]
                c = g[(y0 + 1) % cy][x0 % cx]; d = g[(y0 + 1) % cy][(x0 + 1) % cx]
                acc[y][x] += amp * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty)
        tot += amp
        amp *= .5
    lo = min(min(row) for row in acc); hi = max(max(row) for row in acc)
    return [[(acc[y][x] - lo) / (hi - lo + 1e-9) for x in range(S)] for y in range(S)]


LEVELS = [-1, -.5, 0, .5, 1]


def toned(name, base, amt=.07, fx=4, fy=4, octaves=2, dither=.18):
    """Блок из 5 тонов одного цвета: пятна + немного «пикселей» на границах тонов."""
    r = R(name + 'tn')
    n = vnoise(name, fx, fy, octaves)
    im = new()
    for y in range(S):
        for x in range(S):
            k = min(4, int(n[y][x] * 5))
            if r.random() < dither:
                k = max(0, min(4, k + r.choice([-1, 1])))
            im.putpixel((x, y), shade(base, 1 + LEVELS[k] * amt * 1.7))
    return im


def noisy(name, base, amt=.07, specks=()):
    r = R(name)
    im = toned(name, base, amt)
    for col, n, size in specks:
        for _ in range(n):
            x, y = r.randrange(S), r.randrange(S)
            for k in range(size):
                put(im, x + (k % 2), y + (k // 2), col)
    return im


def cracks(im, name, n=3, f=.72, length=(5, 8)):
    r = R(name + 'c')
    for _ in range(n):
        x, y = r.uniform(0, S), r.uniform(0, S)
        for _ in range(r.randint(*length)):
            im.putpixel((int(x) % S, int(y) % S), shade(get(im, int(x), int(y)), f))
            x += r.choice([1, 1, 0, -1])
            y += r.choice([1, 0, 1])
    return im


def frame(im, light, dark, w=1):
    for i in range(S):
        for k in range(w):
            put(im, i, k, light)
            put(im, k, i, light)
            put(im, i, S - 1 - k, dark)
            put(im, S - 1 - k, i, dark)
    return im


def tor(a, b):
    d = abs(a - b)
    return min(d, S - d)


def cobbled(name, cols, mortar, n=9):
    r = R(name)
    pts = [(r.uniform(0, S), r.uniform(0, S)) for _ in range(n)]
    tint = [r.choice(cols) for _ in range(n)]
    im = new()
    for y in range(S):
        for x in range(S):
            ds = sorted((math.hypot(tor(x + .5, px), tor(y + .5, py)), i) for i, (px, py) in enumerate(pts))
            i = ds[0][1]
            if ds[1][0] - ds[0][0] < 1.1:
                im.putpixel((x, y), hexc(mortar))
            else:
                px, py = pts[i]
                dx, dy = x + .5 - px, y + .5 - py
                if abs(dx) > S / 2:
                    dx -= math.copysign(S, dx)
                if abs(dy) > S / 2:
                    dy -= math.copysign(S, dy)
                im.putpixel((x, y), shade(tint[i], 1 - (dx + dy) * .035 + r.uniform(-.05, .05)))
    return im


def small_bricks(name, col, mortar, bw=8, bh=4, amt=.08):
    r = R(name)
    im = new()
    for y in range(S):
        row = y // bh
        for x in range(S):
            if y % bh == bh - 1 or (x + (bw // 2 if row % 2 else 0)) % bw == bw - 1:
                im.putpixel((x, y), hexc(mortar))
            else:
                im.putpixel((x, y), shade(col, 1 + r.uniform(-amt, amt)))
    return im


def big_bricks(name, col, mortar, light=None, amt=.05):
    r = R(name)
    light = light or shade(col, 1.15)
    im = new()
    for y in range(S):
        row = y // 8
        for x in range(S):
            xx = (x + (4 if row else 0)) % S
            if y % 8 == 7 or xx % 8 == 7:
                im.putpixel((x, y), hexc(mortar))
            elif y % 8 == 0 or xx % 8 == 0:
                im.putpixel((x, y), hexc(light))
            else:
                im.putpixel((x, y), shade(col, 1 + r.uniform(-amt, amt)))
    return im


def tiles(name, col, line, amt=.05):
    r = R(name)
    im = new()
    for y in range(S):
        for x in range(S):
            if x % 4 == 3 or y % 4 == 3:
                im.putpixel((x, y), hexc(line))
            else:
                im.putpixel((x, y), shade(col, 1 + r.uniform(-amt, amt) + (.06 if x % 4 == 0 or y % 4 == 0 else 0)))
    return im


def polished(name, col, amt=.03):
    im = noisy(name, col, amt)
    return frame(im, shade(col, 1.16), shade(col, .74))


def chiseled(name, col):
    im = polished(name, col)
    for i in range(3, 13):
        for (x, y) in [(i, 3), (3, i), (i, 12), (12, i)]:
            put(im, x, y, shade(col, .7))
    for i in range(6, 10):
        for j in range(6, 10):
            put(im, i, j, shade(col, .85 if (i + j) % 2 else 1.1))
    return im


def mossify(im, name, amount=.35):
    r = R(name + 'm')
    for _ in range(int(40 * amount)):
        x, y = r.randrange(S), r.randrange(S)
        for k in range(r.randint(1, 4)):
            put(im, x + k % 2, y + k // 2, r.choice(['#4f7f2a', '#5e9233', '#3f6b22']))
    return im


ORE_SHAPES = [
    ['.XX', 'XXX', '.X.'], ['XX', 'XX'], ['X..', 'XX.', '.XX'], ['.X', 'XX', 'X.'],
    ['XXX', '.X.'], ['X.', 'XX'], ['.XX.', 'XXXX', '.X..'], ['XX.', '.XX'],
]


def ore_on(base, name, a, b, clusters=4):
    r = R(name)
    im = base.copy()
    taken = set()
    placed = 0
    tries = 0
    while placed < clusters + 1 and tries < 200:
        tries += 1
        sh = r.choice(ORE_SHAPES)
        h, w = len(sh), len(sh[0])
        ox, oy = r.randrange(0, S - w), r.randrange(0, S - h)
        cells = {(ox + i, oy + j) for j in range(h) for i in range(w) if sh[j][i] == 'X'}
        ring = {(x + dx, y + dy) for (x, y) in cells for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
        if ring & taken:
            continue
        taken |= ring
        placed += 1
        for (x, y) in cells:
            if (x + 1, y) not in cells:
                put(im, x + 1, y, shade(get(im, x + 1, y), .62))
            if (x, y + 1) not in cells:
                put(im, x, y + 1, shade(get(im, x, y + 1), .62))
        for (x, y) in cells:
            hi = (x - 1, y) not in cells and (x, y - 1) not in cells
            lo = (x + 1, y) not in cells and (x, y + 1) not in cells
            put(im, x, y, b if hi else (shade(a, .78) if lo else a))
    return im


# ---------- камни ----------
STONE = '#8a8c90'


@reg('stone')
def _():
    r = R('stone2')
    pal = ['#6f7175', '#7d7f83', '#8a8c90', '#96989c', '#a4a6aa']
    n = vnoise('stone', 2, 5, 3)
    im = new()
    for y in range(S):
        for x in range(S):
            k = min(4, int(n[y][x] * 5.2))
            if r.random() < .16:
                k = max(0, min(4, k + r.choice([-1, 1])))
            im.putpixel((x, y), hexc(pal[k]))
    return im


reg('cobble')(lambda: cobbled('cobble', ['#9a9ca0', '#8c8e92', '#a7a9ad', '#85878b'], '#55575b'))
reg('mossy_cobble')(lambda: mossify(cobbled('cobble', ['#9a9ca0', '#8c8e92', '#a7a9ad', '#85878b'], '#55575b'), 'mc'))
reg('smooth_stone')(lambda: frame(noisy('smooth_stone', '#9fa1a5', .025), '#b4b6ba', '#7c7e82'))
reg('stone_bricks')(lambda: big_bricks('stone_bricks', '#94969b', '#5f6166', '#aeb0b5'))
reg('mossy_stone_bricks')(lambda: mossify(big_bricks('stone_bricks', '#94969b', '#5f6166', '#aeb0b5'), 'msb', .45))
reg('cracked_stone_bricks')(lambda: cracks(big_bricks('stone_bricks', '#94969b', '#5f6166', '#aeb0b5'), 'csb', 4, .6))
reg('chiseled_stone_bricks')(lambda: chiseled('chiseled_stone_bricks', '#94969b'))
reg('granite')(lambda: noisy('granite', '#a56f5a', .07, [('#c48a74', 14, 1), ('#7d4f40', 12, 1), ('#d9a08a', 5, 1)]))
reg('polished_granite')(lambda: polished('polished_granite', '#a8735e'))
reg('diorite')(lambda: noisy('diorite', '#c9c9c6', .05, [('#7b7b78', 16, 1), ('#ffffff', 12, 1), ('#9a9a97', 8, 2)]))
reg('polished_diorite')(lambda: polished('polished_diorite', '#cfcfcc'))
reg('andesite')(lambda: cracks(noisy('andesite', '#878a88', .06, [('#9fa2a0', 14, 2), ('#6c6f6d', 10, 1)]), 'andesite', 2, .85))
reg('polished_andesite')(lambda: polished('polished_andesite', '#868a88'))
reg('calcite')(lambda: noisy('calcite', '#e3e4df', .03, [('#f4f5f1', 12, 2), ('#c9cbc4', 8, 1)]))
reg('tuff')(lambda: noisy('tuff', '#6f6f64', .06, [('#8a8a7c', 14, 1), ('#55554c', 12, 1), ('#9b9b88', 4, 2)]))
reg('polished_tuff')(lambda: polished('polished_tuff', '#727266'))
reg('tuff_bricks')(lambda: small_bricks('tuff_bricks', '#7a7a6d', '#4d4d44', 8, 8))
reg('chiseled_tuff')(lambda: chiseled('chiseled_tuff', '#727266'))


@reg('slate_side')
def _():
    r = R('slate_side')
    im = noisy('slate_side', '#4d4d52', .05)
    for y in range(S):
        if r.random() < .35:
            for x in range(S):
                if r.random() < .8:
                    put(im, x, y, shade(get(im, x, y), .82))
    return im


reg('slate_top')(lambda: cracks(noisy('slate_top', '#505056', .05, [('#3c3c41', 10, 1)]), 'slt', 3, .8))
reg('cobbled_slate')(lambda: cobbled('cobbled_slate', ['#4a4a50', '#55555b', '#404046'], '#2a2a2e', 11))
reg('polished_slate')(lambda: polished('polished_slate', '#4b4b51'))
reg('slate_bricks')(lambda: small_bricks('slate_bricks', '#505056', '#2c2c30', 8, 4))
reg('slate_tiles')(lambda: tiles('slate_tiles', '#47474d', '#26262a'))
reg('chiseled_slate')(lambda: chiseled('chiseled_slate', '#4b4b51'))


@reg('basalt_side')
def _():
    r = R('basalt_side')
    im = new()
    for x in range(S):
        f = r.choice([.85, 1, 1.1])
        for y in range(S):
            im.putpixel((x, y), shade('#4a4a4f', f + r.uniform(-.05, .05)))
    return im


reg('basalt_top')(lambda: cracks(noisy('basalt_top', '#505056', .05), 'bt', 4, .7))
reg('polished_basalt_side')(lambda: frame(noisy('pbs', '#5a5a60', .03), '#6c6c72', '#3e3e44'))
reg('polished_basalt_top')(lambda: chiseled('polished_basalt_top', '#5a5a60'))
reg('smooth_basalt')(lambda: noisy('smooth_basalt', '#47474c', .03, [('#3a3a3e', 8, 1)]))


@reg('dripstone')
def _():
    r = R('dripstone')
    im = new()
    for x in range(S):
        f = r.choice([.85, 1, 1.12])
        for y in range(S):
            im.putpixel((x, y), shade('#866b5c', f + r.uniform(-.06, .06)))
    return cracks(im, 'drip', 3, .8)


@reg('amethyst')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            a = (x + y) % 6 < 3
            b = (x - y) % 6 < 3
            c = '#c9a1ff' if a and b else '#9b6be0' if a else '#7d4fc4' if b else '#b388f2'
            im.putpixel((x, y), hexc(c))
    return im


@reg('obsidian')
def _():
    im = noisy('obsidian', '#1b1426', .1, [('#3b2a5c', 10, 2), ('#0e0a16', 10, 1)])
    r = R('obs')
    for _ in range(3):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, '#6b4fa8')
    return im


reg('quartz')(lambda: noisy('quartz', '#ece6dc', .025, [('#f8f4ee', 10, 2)]))
reg('quartz_bricks')(lambda: big_bricks('quartz_bricks', '#e9e2d6', '#c9c0b0', '#faf6f0', .02))
reg('quartz_pillar_side')(lambda: frame(noisy('qps', '#ebe4d9', .02), '#faf6f0', '#cfc6b8'))
reg('quartz_pillar_top')(lambda: chiseled('quartz_pillar_top', '#ebe4d9'))
reg('chiseled_quartz')(lambda: chiseled('chiseled_quartz', '#e6dfd3'))
reg('smooth_quartz')(lambda: noisy('smooth_quartz', '#ede7dd', .015))


def sandstone_side(name, base, light, line):
    r = R(name)
    im = noisy(name, base, .04)
    for x in range(S):
        for y in range(0, 3):
            put(im, x, y, shade(light, 1 + r.uniform(-.03, .03)))
        put(im, x, 3, line)
        put(im, x, 12, shade(line, 1.05))
        if r.random() < .35:
            put(im, x, 8, shade(base, .93))
    return im


reg('sandstone_side')(lambda: sandstone_side('sandstone_side', '#dcc489', '#e8d49c', '#bfa66b'))
reg('sandstone_top')(lambda: frame(noisy('sandstone_top', '#e2cd93', .04), '#ead8a6', '#c8b07a'))
reg('sandstone_bottom')(lambda: cracks(noisy('sandstone_bottom', '#d8c084', .05), 'sb', 2, .9))
reg('cut_sandstone')(lambda: frame(sandstone_side('cut_sandstone', '#dcc489', '#e8d49c', '#c8b07a'), '#ead8a6', '#b89e64'))
reg('chiseled_sandstone')(lambda: chiseled('chiseled_sandstone', '#dcc489'))
reg('red_sand')(lambda: noisy('red_sand', '#c4692e', .05, [('#a8561f', 14, 1), ('#d98345', 10, 1)]))
reg('red_sandstone_side')(lambda: sandstone_side('red_sandstone_side', '#b85d28', '#c86c33', '#8f4519'))
reg('red_sandstone_top')(lambda: frame(noisy('red_sandstone_top', '#bf632c', .04), '#cc743c', '#8f4519'))
reg('red_sandstone_bottom')(lambda: cracks(noisy('red_sandstone_bottom', '#b25a26', .05), 'rsb', 2, .9))
reg('cut_red_sandstone')(lambda: frame(sandstone_side('cut_red_sandstone', '#b85d28', '#c86c33', '#9a4d1e'), '#cc743c', '#7d3c15'))
reg('chiseled_red_sandstone')(lambda: chiseled('chiseled_red_sandstone', '#b85d28'))
reg('bricks')(lambda: small_bricks('bricks', '#b5543a', '#cfc4b8'))
reg('mud')(lambda: noisy('mud', '#3c3533', .06, [('#2e2826', 14, 1), ('#4a423f', 10, 2)]))
reg('packed_mud')(lambda: noisy('packed_mud', '#8f6b4d', .06, [('#a27c5b', 10, 2), ('#6f5038', 12, 1), ('#c9b06a', 4, 1)]))
reg('mud_bricks')(lambda: small_bricks('mud_bricks', '#8a6a4c', '#5c4430', 8, 4))
reg('clay')(lambda: noisy('clay', '#a2a7b4', .03, [('#b4b9c4', 10, 2), ('#8e93a0', 6, 1)]))
reg('moss')(lambda: noisy('moss', '#5a8a2e', .08, [('#6fa43c', 18, 2), ('#46711f', 14, 1)]))
reg('dirt')(lambda: noisy('dirt', '#87593a', .09, [('#6a432a', 12, 1), ('#a7714c', 8, 1)]))
reg('coarse_dirt')(lambda: noisy('coarse_dirt', '#7d5437', .1, [('#8a8c90', 10, 2), ('#5d3d27', 12, 1)]))


def cap_side(name, cols, edge, depth=(3, 5), base='dirt'):
    r = R(name)
    im = T[base]()
    top = T['grass_top']() if name == 'grass_side' else None
    d = r.randint(*depth)
    for x in range(S):
        # «капли» травы: соседние столбики похожей длины, иногда длинный язычок
        d = max(depth[0], min(depth[1], d + r.choice([-1, 0, 0, 1])))
        dd = d + (2 if r.random() < .14 else 0)
        for y in range(dd):
            c = get(top, x, y) if top else shade(r.choice(cols), 1 + r.uniform(-.05, .05))
            put(im, x, y, shade(c, .96 - y * .012))
        put(im, x, dd, edge)
    return im


@reg('grass_top')
def _():
    r = R('grass_top')
    im = toned('grass_top', '#5ca539', .1, 4, 4, 2, .3)
    for _ in range(18):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, shade(get(im, x, y), 1.16))
        put(im, x, y + 1, shade(get(im, x, y + 1), .86))
    for c in ['#ffe066', '#ffffff', '#ffe066']:
        put(im, r.randrange(S), r.randrange(S), c)
    return im


reg('grass_side')(lambda: cap_side('grass_side', ['#5da83a', '#58a036', '#64b040'], '#3f7d28'))
reg('podzol_top')(lambda: noisy('podzol_top', '#6b4a24', .1, [('#8a6233', 16, 2), ('#4d3418', 12, 1), ('#5e7a2a', 6, 1)]))
reg('podzol_side')(lambda: cap_side('podzol_side', ['#6b4a24', '#7a5530'], '#4d3418', (2, 4)))
reg('snow')(lambda: noisy('snow', '#f4f8fc', .02, [('#dce6f2', 18, 1)]))
reg('grass_snow_side')(lambda: cap_side('grass_snow_side', ['#f4f8fc', '#eaf1f8'], '#cfdbe8', (3, 6)))
reg('sand')(lambda: noisy('sand', '#e6d08e', .05, [('#cdb878', 12, 1), ('#f2dea0', 8, 1)]))
reg('gravel')(lambda: cobbled('gravel', ['#8f8a86', '#7a7470', '#a39d96', '#6d6a70', '#9b8e80'], '#5a5652', 15))


@reg('ice')
def _():
    r = R('ice')
    im = noisy('ice', '#a8d4f0', .04)
    for _ in range(3):
        x, y = r.randrange(S), r.randrange(S)
        for k in range(r.randint(4, 8)):
            put(im, x + k, y - k, '#e6f6ff')
    return im


reg('packed_ice')(lambda: cracks(noisy('packed_ice', '#8fbfe8', .04, [('#b6d8f4', 12, 2)]), 'pi', 3, .9))
reg('blue_ice')(lambda: cracks(noisy('blue_ice', '#6fa6ef', .04, [('#9cc4f6', 14, 2)]), 'bi', 3, .9))


@reg('water')
def _():
    r = R('water')
    im = noisy('water', '#3a74d8', .04)
    for _ in range(5):
        y, x0 = r.randrange(S), r.randrange(S)
        for k in range(r.randint(3, 6)):
            put(im, x0 + k, y + (1 if k in (2, 3) else 0), '#6aa0f0')
    return im


reg('bedrock')(lambda: noisy('bedrock', '#38383d', .0, [('#2e2e33', 30, 2), ('#4a4a50', 30, 2), ('#1f1f22', 20, 1)]))


@reg('glass')
def _():
    im = new()
    for i in range(S):
        for (x, y) in [(i, 0), (i, 15), (0, i), (15, i)]:
            im.putpixel((x, y), (223, 238, 250, 230))
    for k in range(4):
        im.putpixel((3 + k, 7 - k), (255, 255, 255, 140))
        im.putpixel((3 + k, 10 - k), (255, 255, 255, 110))
    return im


# ---------- руды ----------
ORES = {
    'coal': ('#2a2a2a', '#474747'),
    'copper': ('#e0884a', '#3fae8c'),
    'iron': ('#d8b08c', '#b07c5c'),
    'gold': ('#f5cf3a', '#c99a1a'),
    'diamond': ('#7ff2f0', '#d6fffe'),
    'emerald': ('#2fd16a', '#a3f5c0'),
}
for o, (a, b) in ORES.items():
    reg(f'{o}_ore')(lambda o=o, a=a, b=b: ore_on(T['stone'](), o + '_ore', a, b))
    reg(f'slate_{o}_ore')(lambda o=o, a=a, b=b: ore_on(T['slate_top'](), 'slate_' + o, a, b))


# ---------- металлы ----------
def metal(name, base, dark, light):
    im = noisy(name, base, .03)
    for i in range(S):
        put(im, i, 0, light)
        put(im, 0, i, light)
        put(im, i, 15, dark)
        put(im, 15, i, dark)
        put(im, i, 7, dark)
        put(im, i, 8, light)
    for (x, y) in [(2, 2), (13, 2), (2, 13), (13, 13), (2, 5), (13, 5), (2, 10), (13, 10)]:
        put(im, x, y, dark)
    return im


def gem_block(name, a, b, c, d, edge_l, edge_d):
    im = new()
    for y in range(S):
        for x in range(S):
            p = (x + y) % 8 < 4
            q = (x - y) % 8 < 4
            im.putpixel((x, y), hexc(a if p and q else b if p else c if q else d))
    return frame(im, edge_l, edge_d)


reg('coal_block')(lambda: noisy('coal_block', '#1e1e21', .12, [('#3a3a40', 14, 2)]))
reg('iron_block')(lambda: metal('iron_block', '#cfd3d8', '#9a9ea4', '#eef0f3'))
reg('gold_block')(lambda: metal('gold_block', '#f2c230', '#c4941a', '#ffe680'))
reg('diamond_block')(lambda: gem_block('diamond_block', '#c8fffd', '#8ff0ee', '#62d6d4', '#a6f6f4', '#e8ffff', '#3fa6a4'))
reg('emerald_block')(lambda: gem_block('emerald_block', '#8ff5b5', '#3fd77a', '#22a85a', '#5fe592', '#c8ffdc', '#167a3e'))
reg('peklit_block')(lambda: metal('peklit_block', '#4a3a45', '#2a1f27', '#6e5a68'))

COPPER = [('', '#d98450'), ('exposed_', '#b48466'), ('weathered_', '#6fa08a'), ('oxidized_', '#4fb29a')]
for pre, col in COPPER:
    reg(f'{pre}copper_block')(lambda pre=pre, col=col: noisy(pre + 'cb', col, .06, [(shade(col, 1.15), 12, 2), (shade(col, .8), 10, 1)]))
    reg(f'{pre}cut_copper')(lambda pre=pre, col=col: big_bricks(pre + 'cc', col, shade(col, .7), shade(col, 1.15), .04))


# ---------- цветные ----------
COLORS = {
    'white': '#ececec', 'light_gray': '#a0a0a6', 'gray': '#5a5d63', 'black': '#25252a',
    'brown': '#7a4e2d', 'red': '#c63a34', 'orange': '#ef7f22', 'yellow': '#f5cc33',
    'lime': '#80c82e', 'green': '#4c7a26', 'cyan': '#1f9aa0', 'light_blue': '#4ab4e6',
    'blue': '#3550b4', 'purple': '#8a3cbc', 'magenta': '#c34fbe', 'pink': '#ef8fb0',
}


def fluff(name, base):
    r = R(name)
    im = new()
    for y in range(S):
        for x in range(S):
            f = .92 + .1 * math.sin(x * 1.4 + math.sin(y * .9) * 2) + r.uniform(-.04, .04)
            im.putpixel((x, y), shade(base, f))
    for _ in range(14):
        put(im, r.randrange(S), r.randrange(S), shade(base, 1.12))
    return im


def stained(name, col):
    im = new()
    c = hexc(col)
    for y in range(S):
        for x in range(S):
            im.putpixel((x, y), c[:3] + (120,))
    for i in range(S):
        for (x, y) in [(i, 0), (i, 15), (0, i), (15, i)]:
            im.putpixel((x, y), shade(c, 1.2)[:3] + (220,))
    for k in range(4):
        im.putpixel((3 + k, 7 - k), (255, 255, 255, 150))
    return im


for c, col in COLORS.items():
    reg(f'fluff_{c}')(lambda c=c, col=col: fluff('fluff_' + c, col))
    reg(f'concrete_{c}')(lambda c=c, col=col: noisy('concrete_' + c, col, .025))
    reg(f'terracotta_{c}')(lambda c=c, col=col: noisy('terracotta_' + c, mix(col, '#9a6a52', .45), .05, [(mix(col, '#7a4e3a', .55), 8, 1)]))
    reg(f'glass_{c}')(lambda c=c, col=col: stained('glass_' + c, col))
reg('terracotta')(lambda: noisy('terracotta', '#9a5f44', .05, [('#8a533a', 8, 1)]))


# ---------- дерево ----------
WOODS = {
    #           кора         полоса       кольца светл / тёмн      ошкуренное   доски       шов          листья
    'oak': ('#6b4a2b', '#4a3019', '#c2945e', '#a37a48', '#b88a55', '#b98a54', '#7a5530', ['#3f8f2f', '#4ea33a', '#367d28', '#5bb043']),
    'birch': ('#e9e5da', '#2f2f2f', '#e0cf9f', '#cbb784', '#d8c891', '#d9c58e', '#a8935e', ['#6fb54a', '#80c45a', '#5ea43d', '#8fd065']),
    'spruce': ('#4e3522', '#352315', '#a5774a', '#8a6238', '#8f6a42', '#7a5634', '#4e3520', ['#2f6b45', '#285e3d', '#3a7a50', '#24553a']),
    'jungle': ('#5a4a26', '#3f3318', '#c39a68', '#a87f50', '#b98f5c', '#b58456', '#7a5434', ['#2f9a2a', '#3fae35', '#22801e', '#55c046']),
    'acacia': ('#6a625a', '#4a443e', '#c8703a', '#a85a2c', '#b65f34', '#b9643a', '#7d3f20', ['#6a8f22', '#7da42c', '#58781a', '#8ab538']),
    'dark_oak': ('#3e2a17', '#2a1b0e', '#6b4a2b', '#523822', '#5c4026', '#4f3620', '#2e1f11', ['#2a5e1c', '#336b22', '#224d16', '#3c7a29']),
    'cherry': ('#3a2430', '#26171f', '#e3a8a8', '#c98a8e', '#e0a3a5', '#e8b8b4', '#b07e80', ['#f2a6c8', '#f7bdd6', '#e88cb6', '#ffd0e4']),
    'mangrove': ('#5a3a2a', '#3e281d', '#a34a3c', '#86392f', '#9c4537', '#8f3a32', '#5e2520', ['#4f8a2a', '#5e9a33', '#3f7322', '#6aa83c']),
}


def log_side(name, base, stripe):
    r = R(name)
    im = new()
    n = vnoise(name, 8, 2, 2)
    for x in range(S):
        for y in range(S):
            k = min(4, int(n[y][x] * 5))
            if x % 4 == 0 and not name.startswith('birch'):
                k = 0
            im.putpixel((x, y), shade(base, 1 + LEVELS[k] * .14))
    for _ in range(5):
        x, y = r.randrange(S), r.randrange(S)
        for k in range(r.randint(3, 6)):
            if name.startswith('birch'):
                put(im, x + k, y, stripe)
            else:
                put(im, x, y + k, stripe)
    return im


def log_top(a, b, bark):
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - 7.5, y - 7.5)
            im.putpixel((x, y), hexc(bark if d > 6.6 else (a if int(d * 1.15) % 2 == 0 else b)))
    return im


def stripped_side(name, col):
    r = R(name)
    im = new()
    for x in range(S):
        f = 1.0 if x % 3 else .9
        for y in range(S):
            im.putpixel((x, y), shade(col, f + r.uniform(-.03, .03)))
    return im


def planks(name, base, seam):
    r = R(name)
    im = new()
    offs = [0, 9, 4, 12]
    n = vnoise(name, 2, 8, 2)
    for y in range(S):
        row = y // 4
        f = [1.0, .94, 1.04, .97][row]
        for x in range(S):
            k = min(4, int(n[y][x] * 5))
            c = shade(base, f + LEVELS[k] * .07 + (.06 if y % 4 == 0 else 0))
            if y % 4 == 3 or x == offs[row]:
                c = hexc(seam)
            elif x == (offs[row] + 1) % S:
                c = shade(c, 1.05)
            im.putpixel((x, y), c)
    for _ in range(10):
        x, y = r.randrange(S), r.randrange(S)
        if y % 4 != 3:
            for k in range(r.randint(2, 4)):
                if (x + k) % S != offs[y // 4]:
                    put(im, x + k, y, shade(base, .86))
    return im


def leaves(name, cols, holes):
    r = R(name)
    n = vnoise(name, 4, 4, 2)
    cs = sorted(cols, key=lambda c: sum(hexc(c)[:3]))
    im = new()
    for y in range(S):
        for x in range(S):
            if r.random() < holes * .8:
                continue
            k = min(len(cs) - 1, int(n[y][x] * len(cs)))
            c = hexc(cs[k])
            if r.random() < .22:
                c = shade(c, r.choice([.82, 1.15]))
            im.putpixel((x, y), c)
    return im


for w, (bark, stripe, ra, rb, strip, pl, seam, lv) in WOODS.items():
    reg(f'{w}_log_side')(lambda w=w, bark=bark, stripe=stripe: log_side(w + '_log_side', bark, stripe))
    reg(f'{w}_log_top')(lambda ra=ra, rb=rb, bark=bark: log_top(ra, rb, bark))
    reg(f'stripped_{w}_log_side')(lambda w=w, strip=strip: stripped_side('s' + w, strip))
    reg(f'stripped_{w}_log_top')(lambda ra=ra, rb=rb, strip=strip: log_top(ra, rb, shade(strip, .9)))
    reg(f'{w}_planks')(lambda w=w, pl=pl, seam=seam: planks(w + '_planks', pl, seam))
    reg(f'{w}_leaves')(lambda w=w, lv=lv: leaves(w + '_leaves', lv, .16))


@reg('bamboo_log_side')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            c = '#5f9a2a' if x % 8 in (0, 7) else ('#7fbf3a' if x % 8 in (2, 3) else '#6fae33')
            if y % 8 == 0:
                c = '#4f8222'
            im.putpixel((x, y), hexc(c))
    return im


reg('bamboo_log_top')(lambda: frame(noisy('bbt', '#d9c770', .04), '#6fae33', '#4f8222', 2))
reg('stripped_bamboo_log_side')(lambda: stripped_side('sbamboo', '#d8c46a'))
reg('stripped_bamboo_log_top')(lambda: frame(noisy('sbbt', '#e3d27e', .04), '#c9b358', '#a89240', 2))
reg('bamboo_planks')(lambda: tiles('bamboo_planks', '#d8c46a', '#a89240'))


# ---------- разное ----------
@reg('bookshelf')
def _():
    r = R('bookshelf')
    im = T['oak_planks']()
    cols = ['#b5543a', '#3550b4', '#4c7a26', '#c9a227', '#8a3cbc', '#7a4e2d', '#1f9aa0']
    for shelf in (1, 9):
        x = 1
        while x < 15:
            c = r.choice(cols)
            h = r.randint(4, 6)
            w = r.choice([1, 2])
            for dx in range(w):
                for y in range(shelf + 6 - h, shelf + 6):
                    if x + dx < 15:
                        put(im, x + dx, y, shade(c, .9 if dx else 1.05))
            x += w
        for xx in range(S):
            put(im, xx, shelf + 6, '#5e3f22')
    return im


@reg('workbench_top')
def _():
    im = planks('workbench_top', '#c49660', '#7a5530')
    frame(im, '#5e3f22', '#5e3f22')
    for y in range(4, 13):
        put(im, 5, y, '#6b4a2b')
    for x in range(3, 8):
        put(im, x, 3, '#9a9ca0')
        put(im, x, 4, '#7d7f83')
    for x in range(9, 14):
        for y in range(5, 11):
            if x - 9 <= y - 5:
                put(im, x, y, '#c9ccd1')
    for y in range(9, 13):
        put(im, 9, y, '#6b4a2b')
        put(im, 10, y, '#6b4a2b')
    return im


@reg('workbench_side')
def _():
    im = planks('workbench_side', '#b98a54', '#7a5530')
    for x in range(S):
        for y in range(3):
            put(im, x, y, '#5e3f22' if y == 2 else '#8a6235')
    for y in range(3, S):
        for x in range(3, 13):
            im.putpixel((x, y), shade(get(im, x, y), .55))
    for y in range(5, 9):
        put(im, 8, y, '#c9ccd1')
    return im


@reg('furnace_side')
def _():
    return frame(cobbled('furnace', ['#8a8c90', '#7d7f83', '#95979b'], '#55575b', 12), '#a4a6aa', '#55575b')


@reg('furnace_top')
def _():
    return frame(noisy('furnace_top', '#7d7f83', .05), '#95979b', '#55575b')


@reg('furnace_front')
def _():
    im = T['furnace_side']()
    for y in range(7, 13):
        for x in range(4, 12):
            put(im, x, y, '#1c1c1e' if y < 11 else '#ff8a2a' if (x + y) % 2 else '#ffd04a')
    for x in range(3, 13):
        put(im, x, 6, '#5a5c60')
    return im


@reg('chest_side')
def _():
    im = planks('chest_side', '#b07a3a', '#6e4520')
    frame(im, '#6e4520', '#4e3015')
    for x in range(S):
        put(im, x, 5, '#4e3015')
    return im


reg('chest_top')(lambda: frame(planks('chest_top', '#b07a3a', '#6e4520'), '#6e4520', '#4e3015'))


@reg('chest_front')
def _():
    im = T['chest_side']()
    for y in range(4, 8):
        for x in range(7, 9):
            put(im, x, y, '#d8d8d8' if y > 4 else '#9a9ea4')
    return im


@reg('hay_side')
def _():
    r = R('hay')
    im = new()
    for y in range(S):
        for x in range(S):
            c = '#d8b43a' if (x + r.randint(0, 1)) % 3 else '#b8942a'
            im.putpixel((x, y), shade(c, 1 + r.uniform(-.05, .05)))
    for x in range(S):
        put(im, x, 3, '#8a5a2e')
        put(im, x, 12, '#8a5a2e')
    return im


reg('hay_top')(lambda: noisy('hay_top', '#d2ae38', .1, [('#b8942a', 18, 1), ('#ecd060', 10, 1)]))


@reg('pumpkin_side')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            c = '#e07a1f' if x % 4 else '#b85f12'
            if y in (0, 15):
                c = shade(c, .85)
            im.putpixel((x, y), hexc(c))
    return im


@reg('pumpkin_top')
def _():
    im = noisy('pumpkin_top', '#d9731c', .05)
    for x in range(6, 10):
        for y in range(6, 10):
            put(im, x, y, '#6b8a2a' if (x + y) % 2 else '#4f6b1c')
    return im


@reg('melon_side')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            im.putpixel((x, y), hexc('#5f9a2a' if (x + (y // 4)) % 5 < 2 else '#86b83a'))
    return im


reg('melon_top')(lambda: frame(noisy('melon_top', '#86b83a', .06), '#5f9a2a', '#4f8222', 2))
reg('glowstone')(lambda: cobbled('glowstone', ['#ffd46a', '#ffbf3a', '#fff0a8', '#e8a43a'], '#a8702a', 10))


@reg('lamp')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - 7.5, y - 7.5) / 10.6
            im.putpixel((x, y), mix('#fff3b0', '#ffb04d', min(1, d)))
    for i in range(S):
        for (x, y) in [(i, 0), (i, 15), (0, i), (15, i), (i, 7), (7, i)]:
            put(im, x, y, '#7a5530')
    return im


@reg('torch')
def _():
    im = new()
    for y in range(6, 16):
        put(im, 7, y, '#7a5530')
        put(im, 8, y, '#5e3f22')
    for (x, y) in [(7, 3), (8, 3), (6, 4), (7, 4), (8, 4), (9, 4), (6, 5), (7, 5), (8, 5), (9, 5), (7, 2)]:
        put(im, x, y, '#ff9a2e')
    for (x, y) in [(7, 4), (8, 4), (7, 5), (8, 5)]:
        put(im, x, y, '#ffe066')
    return im


reg('cactus_side')(lambda: _cactus_side())
reg('cactus_top')(lambda: _cactus_top())


def _cactus_side():
    r = R('cactus_side')
    im = new()
    for y in range(S):
        for x in range(S):
            c = '#4f9a3a'
            if x in (2, 7, 12):
                c = '#3c7d2b'
            elif x in (3, 8, 13):
                c = '#69b54f'
            elif x in (0, 15):
                c = '#2f6a22'
            im.putpixel((x, y), shade(c, 1 + r.uniform(-.04, .04)))
    for _ in range(10):
        put(im, r.choice([1, 5, 10, 14]), r.randrange(S), '#f3ecc4')
    return im


def _cactus_top():
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - 7.5, y - 7.5)
            im.putpixel((x, y), hexc('#2f6a22' if d > 7 else ('#5aa843' if d > 3 else '#4f9a3a')))
    for (x, y) in [(7, 6), (8, 6), (6, 7), (9, 7), (6, 8), (9, 8), (7, 9), (8, 9)]:
        put(im, x, y, '#ff7ab8')
    for (x, y) in [(7, 7), (8, 7), (7, 8), (8, 8)]:
        put(im, x, y, '#ffe066')
    return im


# ---------- растения ----------
def stem(im, top=8):
    for y in range(top, 16):
        put(im, 7, y, '#3e8a2c')
    for (x, y) in [(5, 11), (6, 11), (6, 12), (9, 12), (8, 12), (9, 13)]:
        put(im, x, y, '#4fa83a')


def tulip(petal, dark):
    im = new()
    stem(im)
    for (x, y) in [(6, 3), (8, 3), (5, 4), (6, 4), (7, 4), (8, 4), (9, 4), (5, 5), (6, 5), (7, 5), (8, 5), (9, 5), (6, 6), (7, 6), (8, 6), (7, 7)]:
        put(im, x, y, petal)
    for (x, y) in [(5, 5), (9, 5), (6, 6), (8, 6)]:
        put(im, x, y, dark)
    return im


def daisy(petal, dark, center):
    im = new()
    stem(im)
    for (x, y) in [(7, 2), (6, 3), (8, 3), (5, 4), (9, 4), (4, 5), (10, 5), (5, 6), (9, 6), (6, 7), (8, 7), (7, 8)]:
        put(im, x, y, petal)
    for (x, y) in [(6, 4), (8, 4), (5, 5), (9, 5), (6, 6), (8, 6), (7, 7), (7, 3)]:
        put(im, x, y, dark)
    for (x, y) in [(6, 5), (7, 5), (8, 5), (7, 4), (7, 6)]:
        put(im, x, y, center)
    return im


reg('tulip_red')(lambda: tulip('#e8383d', '#b8262b'))
reg('tulip_orange')(lambda: tulip('#f08a2b', '#c06a1a'))
reg('tulip_pink')(lambda: tulip('#f4a6c6', '#d97aa3'))
reg('tulip_white')(lambda: tulip('#f4f4f4', '#cfcfcf'))
reg('daisy')(lambda: daisy('#ffffff', '#e0e0e0', '#f5c400'))
reg('dandelion')(lambda: daisy('#ffd83a', '#e6b422', '#f0a000'))
reg('cornflower')(lambda: daisy('#6aa8ff', '#3f7de0', '#1f3fa0'))
reg('poppy')(lambda: daisy('#e02a2a', '#b01c1c', '#2a1a1a'))
reg('bluebell')(lambda: tulip('#7a6aff', '#4f3fd0'))


@reg('tall_grass')
def _():
    r = R('tall_grass')
    im = new()
    for _ in range(7):
        x = r.uniform(2, 13)
        lean = r.uniform(-.35, .35)
        top = r.randint(3, 9)
        col = r.choice(['#4fa83a', '#5fb84a', '#3e8a2c', '#6cc25a'])
        for y in range(15, top, -1):
            xx = int(x + lean * (15 - y))
            if 0 <= xx < S:
                put(im, xx, y, col)
    return im


@reg('fern')
def _():
    im = new()
    for y in range(2, 16):
        put(im, 7, y, '#3e7a2c')
        w = max(0, min(5, (y - 2) // 2))
        for k in range(1, w + 1):
            if y % 2 == 0:
                put(im, 7 - k, y - k // 2, '#4f9a3a')
                put(im, 7 + k, y - k // 2, '#4f9a3a')
    return im


@reg('dead_bush')
def _():
    im = new()
    for (x, y) in [(7, 15), (7, 14), (7, 13), (6, 12), (5, 11), (4, 10), (8, 12), (9, 11), (10, 10), (11, 9), (7, 12), (7, 11), (7, 10), (8, 9), (8, 8), (6, 9), (5, 8), (3, 9), (12, 8), (9, 7)]:
        put(im, x, y, '#8a6a3a')
    return im


@reg('mushroom_red')
def _():
    im = new()
    for y in range(10, 16):
        put(im, 7, y, '#e8e0d0')
        put(im, 8, y, '#d8d0c0')
    for y in range(6, 10):
        for x in range(4 + (9 - y) // 2, 12 - (9 - y) // 2):
            put(im, x, y, '#d8262b')
    for (x, y) in [(6, 7), (9, 8), (8, 6)]:
        put(im, x, y, '#ffffff')
    return im


@reg('mushroom_brown')
def _():
    im = new()
    for y in range(11, 16):
        put(im, 7, y, '#e8e0d0')
        put(im, 8, y, '#d8d0c0')
    for y in range(8, 11):
        for x in range(4, 12):
            put(im, x, y, '#9a6a44' if y > 8 else '#b07e54')
    return im


# ---------- ферма ----------
@reg('farmland_top')
def _():
    r = R('farmland')
    im = new()
    for y in range(S):
        for x in range(S):
            c = '#4a2e1a' if y % 4 in (0, 1) else '#6a4428'
            im.putpixel((x, y), shade(c, 1 + r.uniform(-.08, .08)))
    return im


def wheat(stage):
    r = R('wheat%d' % stage)
    im = new()
    top = [12, 9, 5, 2][stage]
    col = ['#5fb84a', '#7fbf3a', '#b8b03a', '#d8b43a'][stage]
    for x in range(1, 16, 3):
        for y in range(top, 16):
            put(im, x + (1 if y < top + 3 and stage == 3 else 0), y, col if y < 14 else '#4f8a2a')
        if stage == 3:
            for y in range(top, top + 4):
                put(im, x + 1, y, '#e8c84a')
    return im


for _s in range(4):
    reg('wheat_%d' % _s)(lambda _s=_s: wheat(_s))


# ---------- Пекло ----------
reg('pekelnik')(lambda: cracks(noisy('pekelnik', '#6e2a2a', .1, [('#8a3a36', 16, 2), ('#4e1a1c', 14, 1)]), 'pk', 4, .7))
reg('pekel_bricks')(lambda: small_bricks('pekel_bricks', '#3a1a20', '#1e0c10', 8, 4))
reg('red_pekel_bricks')(lambda: small_bricks('red_pekel_bricks', '#6e1a1a', '#3a0c0c', 8, 4))


@reg('soul_sand')
def _():
    im = noisy('soul_sand', '#5a4434', .07, [('#3e2e22', 14, 1)])
    r = R('ss')
    for _ in range(3):
        x, y = r.randrange(2, 12), r.randrange(2, 12)
        for (dx, dy) in [(0, 0), (2, 0), (1, 2), (0, 3), (2, 3)]:
            put(im, x + dx, y + dy, '#2a1e16')
    return im


reg('soul_soil')(lambda: noisy('soul_soil', '#4a3a2e', .07, [('#3a2c22', 16, 2), ('#5e4a3a', 8, 1)]))


@reg('magma')
def _():
    im = noisy('magma', '#5a1e10', .08)
    r = R('magma')
    for _ in range(5):
        x, y = r.randrange(S), r.randrange(S)
        for k in range(r.randint(3, 7)):
            put(im, x + k, y + (k % 3 == 0), '#ff7a1a' if k % 2 else '#ffb42a')
    return im


@reg('lava')
def _():
    r = R('lava')
    im = new()
    for y in range(S):
        for x in range(S):
            v = math.sin(x * .7 + math.sin(y * .5) * 2) * .5 + .5
            im.putpixel((x, y), mix('#ff5a0a', '#ffc23a', v * .8 + r.uniform(0, .2)))
    return im


reg('blackstone')(lambda: cracks(noisy('blackstone', '#2c2830', .07, [('#3e3844', 14, 2), ('#1e1a22', 10, 1)]), 'bs', 3, .7))
reg('blackstone_top')(lambda: noisy('blackstone_top', '#2e2a32', .05, [('#40394a', 10, 2)]))
reg('polished_blackstone')(lambda: polished('polished_blackstone', '#35303a'))
reg('blackstone_bricks')(lambda: small_bricks('blackstone_bricks', '#35303a', '#1c181f', 8, 4))
reg('hell_quartz_ore')(lambda: ore_on(T['pekelnik'](), 'hq', '#f4ece0', '#d8ccbc', 5))
reg('hell_gold_ore')(lambda: ore_on(T['pekelnik'](), 'hg', '#f5cf3a', '#c99a1a', 6))


@reg('peklit_ore_side')
def _():
    im = noisy('peklit_ore_side', '#4a3a40', .08)
    for y in range(S):
        for x in range(S):
            if math.hypot((x - 7.5) / 1.2, y - 7.5) < 4.5 and (x * 7 + y * 3) % 5 < 3:
                put(im, x, y, '#7a5a68')
    for x in range(S):
        put(im, x, 0, '#2e2228')
        put(im, x, 15, '#2e2228')
    return im


@reg('peklit_ore_top')
def _():
    im = noisy('peklit_ore_top', '#4a3a40', .08)
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - 7.5, y - 7.5)
            if 3 < d < 6 and int(d * 2) % 2 == 0:
                put(im, x, y, '#6e5260')
    return im


@reg('portal')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            a = math.atan2(y - 7.5, x - 7.5)
            d = math.hypot(x - 7.5, y - 7.5)
            v = math.sin(a * 3 + d * .9) * .5 + .5
            im.putpixel((x, y), mix('#ff3a1a', '#ffb43a', v)[:3] + (200,))
    return im


# ---------- предметы ----------
def outline(im, col=(28, 24, 22, 255)):
    out = im.copy()
    for y in range(S):
        for x in range(S):
            if im.getpixel((x, y))[3] > 0:
                continue
            for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
                xx, yy = x + dx, y + dy
                if 0 <= xx < S and 0 <= yy < S and im.getpixel((xx, yy))[3] > 0:
                    out.putpixel((x, y), col)
                    break
    return out


def seg_dist(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)))
    return math.hypot(px - ax - vx * t, py - ay - vy * t)


def draw_seg(im, a, b, w, col, col2=None):
    for y in range(S):
        for x in range(S):
            if seg_dist(x + .5, y + .5, *a, *b) <= w / 2:
                im.putpixel((x, y), hexc(col2 if col2 and (x + y) % 3 == 0 else col))


def fill_poly(im, pts, col, col2=None):
    n = len(pts)
    for y in range(S):
        for x in range(S):
            px, py = x + .5, y + .5
            inside = False
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
                    inside = not inside
                j = i
            if inside:
                im.putpixel((x, y), hexc(col2 if col2 and (x - y) % 5 == 0 else col))


TIERS = {
    'wood': ('#c49660', '#8a6235'),
    'stone': ('#a4a6aa', '#6d6f73'),
    'iron': ('#eef0f3', '#a9adb3'),
    'diamond': ('#8ff5f2', '#3fbab6'),
    'peklit': ('#6e5a68', '#3a2c36'),
}


def tool(kind, tier):
    light, dark = TIERS[tier]
    im = new()
    if kind == 'sword':
        # рукоять, гарда и клинок с ОСТРЫМ треугольным кончиком
        draw_seg(im, (2.2, 13.8), (5, 11), 2.0, '#6b4a2b')
        put(im, 2, 13, '#8a6235')
        w = 1.35
        bx, by, tx, ty = 5.6, 10.4, 14.6, 1.4      # от гарды до кончика
        sx, sy = tx - 3.0 * .707, ty + 3.0 * .707   # где клинок начинает сужаться
        n = (w * .707, w * .707)
        fill_poly(im, [(bx + n[0], by + n[1]), (sx + n[0], sy + n[1]), (tx, ty), (sx - n[0], sy - n[1]), (bx - n[0], by - n[1])], light)
        draw_seg(im, (6.3, 9.7), (12.4, 3.6), .7, dark)
        draw_seg(im, (3.4, 8.6), (7.4, 12.6), 1.7, dark)
        return outline(im)
    draw_seg(im, (2.5, 13.5), (10.5, 5.5), 1.6, '#8a5a2e', '#a8743e')
    if kind == 'pick':
        pts = []
        for i in range(15):
            t = -3.8 + i * (7.6 / 14)
            pts.append((11.2 + t * .707 - t * t * .1, 4.8 + t * .707 + t * t * .1))
        for a, b in zip(pts, pts[1:]):
            draw_seg(im, a, b, 1.9, light)
        for a, b in zip(pts[3:-3], pts[4:-3]):
            draw_seg(im, a, b, .8, dark)
    elif kind == 'axe':
        fill_poly(im, [(8.5, 8.5), (12.8, 4.2), (9.3, .6), (4.6, 4.3)], light, dark)
        draw_seg(im, (9.8, 6.8), (12.6, 4.0), 1.4, dark)
    elif kind == 'hoe':
        draw_seg(im, (10.5, 5.5), (7.5, 2.5), 2.0, light)
        draw_seg(im, (10.5, 5.5), (12.5, 3.5), 1.4, dark)
    elif kind == 'spear':
        im = new()
        draw_seg(im, (1.5, 14.5), (11, 5), 1.4, '#8a5a2e', '#a8743e')
        fill_poly(im, [(10, 4), (15, 1), (12, 6), (11.5, 7)], light, dark)
        fill_poly(im, [(8.5, 5.5), (10.5, 3.5), (12.5, 7.5), (10.5, 9.5)], dark)
        return outline(im)
    elif kind == 'shovel':
        for y in range(S):
            for x in range(S):
                if math.hypot(x + .5 - 12, y + .5 - 4) <= 2.9:
                    put(im, x, y, light)
        draw_seg(im, (11, 5), (13, 3), 1.0, dark)
    return outline(im)


def lump(name, a, b, c):
    r = R(name)
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot((x + .5 - 8) / 5.5, (y + .5 - 8.5) / 4.6) + r.uniform(-.12, .12)
            if d < 1:
                im.putpixel((x, y), hexc(a if r.random() > .25 else b))
    for (x, y) in [(6, 6), (7, 6), (9, 8)]:
        put(im, x, y, c)
    return outline(im)


def bar(light, mid, dark):
    im = new()
    fill_poly(im, [(2, 11), (5, 6), (14, 6), (11, 11)], mid)
    fill_poly(im, [(2, 11), (11, 11), (11, 13), (2, 13)], dark)
    fill_poly(im, [(11, 11), (14, 6), (14, 8), (11, 13)], dark)
    for x in range(6, 13):
        put(im, x, 7, light)
    return outline(im)


def gem(a, b, c, d):
    im = new()
    fill_poly(im, [(8, 1.5), (13.5, 6), (8, 14.5), (2.5, 6)], a)
    fill_poly(im, [(8, 1.5), (13.5, 6), (8, 6)], b)
    fill_poly(im, [(8, 6), (13.5, 6), (8, 14.5)], c)
    fill_poly(im, [(2.5, 6), (8, 6), (8, 14.5)], d)
    return outline(im)


def stick():
    im = new()
    draw_seg(im, (3, 13.5), (12.5, 4), 1.8, '#8a5a2e', '#a8743e')
    return outline(im)


IT['stick'] = stick
IT['coal'] = lambda: lump('coal', '#2d2d30', '#4a4a50', '#6a6a72')
IT['copper'] = lambda: bar('#ffc29a', '#e0884a', '#a85a2a')
IT['iron'] = lambda: bar('#ffffff', '#d5d9de', '#9a9ea4')
IT['gold'] = lambda: bar('#fff2a8', '#f2c230', '#c4941a')
IT['diamond'] = lambda: gem('#8ff5f2', '#d6fffe', '#3fbab6', '#62d6d4')
IT['emerald'] = lambda: gem('#3fd77a', '#a3f5c0', '#167a3e', '#22a85a')
IT['quartz'] = lambda: gem('#f4ece0', '#ffffff', '#c9bfae', '#dcd2c2')
IT['peklit'] = lambda: bar('#8a7484', '#5a4854', '#3a2c36')
IT['seeds'] = lambda: outline(_seeds())
IT['wheat'] = lambda: outline(_wheat_item())


def _seeds():
    im = new()
    for (x, y) in [(5, 6), (9, 5), (7, 9), (11, 9), (4, 11), (8, 12), (10, 7), (6, 4)]:
        put(im, x, y, '#6fa83a')
        put(im, x, y + 1, '#4f7a22')
    return im


def _wheat_item():
    im = new()
    for i in range(3):
        draw_seg(im, (5 + i * 2, 14), (6 + i * 3, 3), 1.0, '#c9a83a')
        for y in range(3, 8):
            put(im, 6 + i * 3 + (y % 2), y, '#e8c84a')
    return im


IT['portal_key'] = lambda: gem('#ff7a2a', '#ffd04a', '#b8320a', '#e0501a')
for k in ['pick', 'axe', 'shovel', 'sword', 'hoe', 'spear']:
    for t in TIERS:
        IT[f'{t}_{k}'] = (lambda k=k, t=t: tool(k, t))

ARMOR_SHAPES = {
    'helmet': ["................", "................", "................", "....########....", "...##########...",
               "..############..", "..############..", "..####....####..", "..###......###..", "..###......###..",
               "..##........##..", "................", "................", "................", "................", "................"],
    'chest': ["................", "..####....####..", ".######..######.", ".##############.", ".##############.",
              "..############..", "...##########...", "...##########...", "...##########...", "...##########...",
              "...##########...", "...##########...", "...##########...", "....########....", "................", "................"],
    'legs': ["................", "................", "...##########...", "...##########...", "...##########...",
             "...####..####...", "...####..####...", "...####..####...", "...####..####...", "...####..####...",
             "...####..####...", "...####..####...", "...####..####...", "................", "................", "................"],
    'boots': ["................", "................", "................", "................", "................",
              "...###....###...", "...###....###...", "...###....###...", "...###....###...", "..####...####...",
              ".#####..#####...", ".#####..#####...", "................", "................", "................", "................"],
}
ARMOR_COL = {'leather': '#e6ded2', 'iron': '#d5d9de', 'gold': '#f2c230', 'diamond': '#62d6d4', 'peklit': '#5a4854'}


def armor(part, mat):
    rows = ARMOR_SHAPES[part]
    col = ARMOR_COL[mat]
    im = new()
    on = lambda x, y: 0 <= x < S and 0 <= y < S and rows[y][x] == '#'
    for y in range(S):
        for x in range(S):
            if not on(x, y):
                continue
            f = 1.0
            if not on(x, y - 1) or not on(x - 1, y):
                f = 1.18
            elif not on(x, y + 1) or not on(x + 1, y):
                f = .78
            im.putpixel((x, y), shade(col, f))
    if mat == 'leather':  # строчка-шов
        for y in range(S):
            for x in range(S):
                if on(x, y) and on(x, y - 1) and on(x, y + 1) and on(x - 1, y) and on(x + 1, y) and (x + y) % 4 == 0:
                    im.putpixel((x, y), shade(col, .9))
    return outline(im)


for m in ARMOR_COL:
    for p in ARMOR_SHAPES:
        IT[f'{m}_{p}'] = (lambda m=m, p=p: armor(p, m))


def round_fruit(body, dark, light):
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot((x + .5 - 8) / 5.5, (y + .5 - 9.5) / 5.2)
            if d < 1:
                im.putpixel((x, y), shade(body, 1.15 if d < .45 and x < 8 and y < 9 else (.82 if x > 10 or y > 12 else 1)))
    put(im, 8, 3, '#5a3a1a')
    put(im, 8, 2, '#5a3a1a')
    put(im, 9, 2, '#4fa83a')
    put(im, 10, 2, '#4fa83a')
    put(im, 10, 1, '#3e8a2c')
    put(im, 6, 6, light)
    return outline(im)


def meat(a, b):
    im = new()
    fill_poly(im, [(2, 8), (6, 3), (12, 3), (14, 8), (11, 13), (4, 13)], a)
    draw_seg(im, (4, 10), (11, 6), 1.2, b)
    return outline(im)


@lambda f: IT.__setitem__('bread', f)
def _bread():
    im = new()
    fill_poly(im, [(1.5, 10), (3, 6), (8, 4.5), (13, 6), (14.5, 10), (13, 12), (3, 12)], '#d29a4a')
    for x in (5, 8, 11):
        draw_seg(im, (x - 1, 6.5), (x + 1, 8.5), 1, '#a8702a')
    return outline(im)


IT['apple'] = lambda: round_fruit('#d8302a', '#9a1c18', '#ff9a8a')
IT['golden_apple'] = lambda: round_fruit('#f2c230', '#b8901a', '#fff2a8')
IT['raw_meat'] = lambda: meat('#e07070', '#f4d0d0')
IT['cooked_meat'] = lambda: meat('#8a4a24', '#c27a44')


@lambda f: IT.__setitem__('melon_slice', f)
def _melon():
    im = new()
    fill_poly(im, [(2, 4), (14, 4), (8, 14)], '#e8384a')
    draw_seg(im, (2, 4), (14, 4), 1.6, '#4f9a3a')
    for (x, y) in [(6, 6), (9, 7), (8, 9), (11, 6)]:
        put(im, x, y, '#1c1c1c')
    return outline(im)


@lambda f: IT.__setitem__('mushroom_soup', f)
def _soup():
    im = new()
    fill_poly(im, [(1.5, 7), (14.5, 7), (12, 13), (4, 13)], '#8a5a2e')
    draw_seg(im, (2.5, 7.5), (13.5, 7.5), 1.4, '#c49a6a')
    put(im, 6, 7, '#d8262b')
    put(im, 9, 7, '#b07e54')
    return outline(im)


@lambda f: IT.__setitem__('leather', f)
def _leather():
    im = new()
    fill_poly(im, [(2, 3), (6, 4), (10, 2), (14, 4), (13, 9), (14, 13), (9, 12), (5, 14), (2, 12), (3, 8)], '#a0663a')
    for (x, y) in [(5, 6), (9, 8), (7, 10), (11, 5)]:
        put(im, x, y, '#8a5530')
    return outline(im)


# --- блоки подземелий (шахты, Тёмный город) ---
@reg('deep_moss')
def _():
    r = R('deep_moss')
    im = noisy('deep_moss', '#0f2a30', .12)
    for _ in range(26):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, r.choice(['#14414a', '#0b1f24', '#1a5560']))
    for _ in range(5):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, '#4ff0e0')
        put(im, x + 1, y, '#2ab8b0')
    return im


@reg('deep_lamp')
def _():
    r = R('deep_lamp')
    im = new(hexc('#16343a'))
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - 7.5, y - 7.5)
            c = mix('#bffcf4', '#2fc6c0', min(1, d / 6.5))
            if d < 6.5:
                im.putpixel((x, y), shade(c, 1 + r.uniform(-.06, .06)))
    frame(im, '#2a5a60', '#0b1c20')
    for x in (4, 11):
        for y in range(1, 15):
            put(im, x, y, '#1d4a50' if y % 3 else '#0e2a2e')
    return im


@reg('cobweb')
def _():
    im = new()
    col = (235, 235, 240, 220)
    c = 7.5
    for a in range(8):
        ang = a * math.pi / 4
        for t in range(0, 12):
            x = int(round(c + math.cos(ang) * t * .7))
            y = int(round(c + math.sin(ang) * t * .7))
            if 0 <= x < S and 0 <= y < S:
                im.putpixel((x, y), col)
    for rad in (2.5, 4.5, 6.5):
        for k in range(48):
            ang = k / 48 * math.pi * 2
            x = int(round(c + math.cos(ang) * rad))
            y = int(round(c + math.sin(ang) * rad + math.sin(ang * 4) * .4))
            if 0 <= x < S and 0 <= y < S:
                im.putpixel((x, y), (220, 220, 228, 170))
    return im


@reg('rail')
def _():
    im = new()
    for y in range(0, S, 3):
        for x in range(1, 15):
            im.putpixel((x, y), hexc('#7a5530' if x % 5 else '#5e3f22'))
            if y + 1 < S:
                im.putpixel((x, y + 1), hexc('#5e3f22'))
    for y in range(S):
        for x in (3, 12):
            im.putpixel((x, y), hexc('#b8bcc4'))
            im.putpixel((x + 1 if x == 3 else x - 1, y), hexc('#7d838c'))
    return im


def dye(col):
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot((x + .5 - 8) / 5, (y + .5 - 10) / 4.5)
            if d < 1:
                im.putpixel((x, y), shade(col, 1.2 if d < .4 and x < 8 else 1))
    fill_poly(im, [(6, 3), (10, 3), (9, 6), (7, 6)], '#c8b8a0')
    draw_seg(im, (5.5, 5.5), (10.5, 5.5), 1, '#8a6a4a')
    return outline(im)


for _c, _col in COLORS.items():
    IT[f'dye_{_c}'] = (lambda col=_col: dye(col))


# ---------- станки, чары, лазурит, стойка (новое) ----------
@reg('ench_top')
def _():
    im = noisy('ench_top', '#2a1f3a', .08)
    frame(im, '#c43a3a', '#7a1f1f')
    for x in range(1, 15):
        put(im, x, 1, '#e8d24a')
    # раскрытая книга
    for y in range(5, 11):
        for x in range(3, 13):
            put(im, x, y, '#f3ead6' if x != 8 else '#b5a58a')
    for y in range(6, 10, 2):
        for x in (4, 5, 6, 10, 11, 12):
            put(im, x, y, '#6a5a8a')
    for x in range(3, 13):
        put(im, x, 11, '#8a3030')
    return im


@reg('ench_side')
def _():
    im = noisy('ench_side', '#1b1426', .1, [('#3b2a5c', 8, 2)])
    for x in range(S):
        for y in range(0, 4):
            put(im, x, y, '#b03030' if y < 3 else '#e8d24a')
    for x in (2, 6, 10, 13):
        put(im, x, 6, '#9a7aff')
        put(im, x + 1, 9, '#6a4ad0')
    return im


reg('ench_bottom')(lambda: noisy('ench_bottom', '#1b1426', .1, [('#3b2a5c', 10, 2)]))


@reg('anvil_top')
def _():
    im = noisy('anvil_top', '#5a5c62', .05)
    frame(im, '#7a7c82', '#3a3c40')
    for y in range(4, 12):
        for x in range(3, 13):
            put(im, x, y, shade('#6a6c72', 1 + ((x * 7 + y * 3) % 5) * .02))
    for x in range(4, 12):
        put(im, x, 7, '#8a8c92')
    return im


@reg('anvil_side')
def _():
    im = noisy('anvil_side', '#4a4c52', .06)
    for x in range(S):
        put(im, x, 0, '#6e7076')
        put(im, x, 15, '#2a2c30')
    return cracks(im, 'anvil', 2, .8)


@reg('grind_side')
def _():
    im = noisy('grind_side', '#8a8c90', .05)
    for y in range(S):
        for x in range(S):
            d = math.hypot(x + .5 - 8, y + .5 - 8)
            if d > 7.2:
                put(im, x, y, '#6e4a2a')
            elif d > 6.2:
                put(im, x, y, '#6d6f73')
            elif d < 1.5:
                put(im, x, y, '#5a3a1a')
    return im


reg('grind_top')(lambda: frame(noisy('grind_top', '#8a8c90', .05), '#a4a6aa', '#5f6166'))


@reg('smith_top')
def _():
    im = noisy('smith_top', '#3a3c42', .06)
    frame(im, '#55575d', '#25272b')
    for y in range(3, 13):
        put(im, 5, y, '#6e4a2a')
    for x in range(8, 13):
        put(im, x, 4, '#9a9ca2')
        put(im, x, 11, '#9a9ca2')
    return im


@reg('smith_side')
def _():
    im = planks('smith_side', '#4a2f1c', '#2e1c10')
    for x in range(S):
        for y in range(3):
            put(im, x, y, '#3a3c42' if y < 2 else '#25272b')
    for y in range(6, 12):
        put(im, 3, y, '#8a8c92')
        put(im, 12, y, '#8a8c92')
    return im


@reg('cutter_top')
def _():
    im = frame(noisy('cutter_top', '#9fa1a5', .03), '#b4b6ba', '#7c7e82')
    for x in range(1, 15):
        put(im, x, 7, '#5a5c60')
        put(im, x, 8, '#d0d3d8' if x % 2 else '#a8abb0')
    return im


@reg('cutter_side')
def _():
    im = frame(noisy('cutter_side', '#9fa1a5', .03), '#b4b6ba', '#7c7e82')
    for x in range(S):
        put(im, x, 6, '#6e4a2a')
    for x in range(3, 13):
        put(im, x, 1, '#c9ccd1')
        put(im, x, 2, '#9a9ca0' if x % 2 else '#c9ccd1')
    return im


def _stone_dev(name, base, front_glow=None):
    im = frame(noisy(name, base, .05), shade(base, 1.2), shade(base, .65))
    return im


@reg('smoker_side')
def _():
    im = T['furnace_side']()
    for x in range(S):
        for y in range(0, 4):
            put(im, x, y, '#5e3f22' if y < 3 else '#3e2a15')
    return im


@reg('smoker_top')
def _():
    im = frame(noisy('smoker_top', '#55575b', .05), '#6e7076', '#3a3c40')
    for y in range(5, 11):
        for x in range(5, 11):
            put(im, x, y, '#2a2a2c')
    return im


@reg('smoker_front')
def _():
    im = T['smoker_side']()
    for y in range(7, 13):
        for x in range(4, 12):
            put(im, x, y, '#1c1c1e' if y < 11 else '#ff8a2a' if (x + y) % 2 else '#ffd04a')
    for x in range(3, 13):
        put(im, x, 6, '#3e2a15')
    return im


@reg('blast_side')
def _():
    im = frame(noisy('blast_side', '#6e7076', .05), '#9a9ca2', '#3a3c40')
    for x in range(S):
        put(im, x, 5, '#3a3c40')
        put(im, x, 10, '#3a3c40')
    for y in range(S):
        put(im, 8, y, '#55575d')
    return im


@reg('blast_top')
def _():
    im = frame(noisy('blast_top', '#55575b', .05), '#6e7076', '#3a3c40')
    for y in range(4, 12):
        for x in range(4, 12):
            put(im, x, y, '#9a9ca2' if (x + y) % 4 == 0 else '#3a3c40')
    return im


@reg('blast_front')
def _():
    im = T['blast_side']()
    for y in range(6, 13):
        for x in range(4, 12):
            put(im, x, y, '#1c1c1e' if y < 10 else '#ff6a1a' if (x + y) % 2 else '#ffb43a')
    for y in range(6, 13):
        put(im, 6, y, '#3a3c40')
        put(im, 9, y, '#3a3c40')
    return im


@reg('loom_top')
def _():
    im = planks('loom_top', '#c49660', '#7a5530')
    for y in range(S):
        put(im, 4, y, '#ececec')
        put(im, 7, y, '#c63a34')
        put(im, 10, y, '#3550b4')
    return im


@reg('loom_side')
def _():
    im = planks('loom_side', '#b98a54', '#7a5530')
    for y in range(2, 14):
        put(im, 2, y, '#6e4a2a')
        put(im, 13, y, '#6e4a2a')
    return im


@reg('loom_front')
def _():
    im = T['loom_side']()
    for y in range(3, 12):
        for x in range(4, 12):
            put(im, x, y, ['#ececec', '#c63a34', '#f5cc33', '#3550b4'][(y // 2) % 4])
    return im


@reg('barrel_side')
def _():
    im = planks('barrel_side', '#8a6235', '#5e3f22')
    for x in range(S):
        for y in (2, 13):
            put(im, x, y, '#3a3c40')
    return im


@reg('barrel_top')
def _():
    im = planks('barrel_top', '#9a7040', '#5e3f22')
    frame(im, '#5e3f22', '#3e2a15', 2)
    for y in range(6, 10):
        for x in range(6, 10):
            put(im, x, y, '#3e2a15')
    return im


reg('lapis_ore')(lambda: ore_on(T['stone'](), 'lapis', '#2a4ac4', '#5a7aff', 6))
reg('slate_lapis_ore')(lambda: ore_on(T['slate_top'](), 'slate_lapis', '#2a4ac4', '#5a7aff', 6))
reg('lapis_block')(lambda: gem_block('lapis_block', '#4a6ae0', '#2a4ac4', '#1f3596', '#3a5ad4', '#7a9aff', '#14256a'))


IT['lapis'] = lambda: gem('#2a4ac4', '#7a9aff', '#14256a', '#3a5ad4')


def _paper():
    im = new()
    fill_poly(im, [(3, 2), (13, 3), (12, 14), (2, 13)], '#f3ead6')
    for y in (5, 7, 9, 11):
        draw_seg(im, (4, y), (11, y + .4), .5, '#c9bfae')
    return outline(im)


def _book(cover, glow=False):
    im = new()
    fill_poly(im, [(3, 2), (12, 2), (12, 14), (3, 14)], cover)
    for y in range(3, 14):
        put(im, 12, y, '#f3ead6')
    for y in range(2, 15):
        put(im, 3, y, shade(cover, .7))
    for x in range(5, 11):
        put(im, x, 5, '#e8d24a')
    if glow:
        for (x, y) in [(6, 8), (9, 10), (7, 11), (10, 7)]:
            put(im, x, y, '#e8b8ff')
    return outline(im)


IT['paper'] = _paper
IT['book'] = lambda: _book('#8a3a2a')
IT['ench_book'] = lambda: _book('#7a3ab8', True)


def _stand():
    im = new()
    draw_seg(im, (8, 2), (8, 13), 1.4, '#b5874f')
    draw_seg(im, (3.5, 5), (12.5, 5), 1.3, '#8a6235')
    draw_seg(im, (5, 9.5), (11, 9.5), 1.0, '#8a6235')
    fill_poly(im, [(3, 13), (13, 13), (13, 15), (3, 15)], '#9fa1a5')
    return outline(im)


IT['armor_stand'] = _stand

# ================== 0.3: новые блоки ==================
def crack_lines(im, name, n, col):
    r = R(name + 'cl')
    for _ in range(n):
        x, y = r.randrange(3, 13), r.randrange(3, 13)
        for _ in range(r.randint(3, 6)):
            put(im, x, y, col)
            x += r.choice([1, 0, -1]); y += r.choice([1, 1, 0, -1])


for lv in (1, 2):
    T[f'anvil_top_{lv}'] = (lambda lv=lv: (lambda im: (crack_lines(im, f'at{lv}', 2 * lv, '#202226'), im)[1])(T['anvil_top']()))
    T[f'anvil_side_{lv}'] = (lambda lv=lv: (lambda im: (crack_lines(im, f'as{lv}', 2 * lv + 1, '#18191c'), im)[1])(T['anvil_side']()))

reg('polished_stone')(lambda: polished('polished_stone', '#9a9ca0', .035))
reg('prismarine')(lambda: toned('prismarine', '#5fa8a0', .14, 3, 3, 2, .3))
reg('prismarine_bricks')(lambda: big_bricks('prismarine_bricks', '#6cbfae', '#3e7f72', '#8ad8c8'))
reg('dark_prismarine')(lambda: tiles('dark_prismarine', '#3a6a5a', '#244a3e'))


@reg('sea_lantern')
def _():
    im = toned('sea_lantern', '#cfe8e2', .06)
    frame(im, '#eaf8f4', '#8fbcb2')
    for (x, y) in [(5, 5), (10, 5), (5, 10), (10, 10), (7, 7), (8, 8), (7, 8), (8, 7)]:
        put(im, x, y, '#ffffff')
    return im


@reg('sponge')
def _():
    r = R('sponge')
    im = toned('sponge', '#d9c94a', .1)
    for _ in range(16):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, '#a8962a'); put(im, x + 1, y, '#bca83a')
    return im


@reg('wet_sponge')
def _():
    r = R('wet')
    im = toned('wet_sponge', '#a8a03a', .1)
    for _ in range(16):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, '#6f6a22'); put(im, x, y + 1, '#5a8ab0')
    return im


@reg('slime_block')
def _():
    im = new((120, 200, 90, 170))
    for y in range(3, 13):
        for x in range(3, 13):
            im.putpixel((x, y), (96, 176, 70, 235))
    frame(im, (170, 236, 140, 210), (70, 140, 50, 220))
    for (x, y) in [(5, 5), (6, 5), (5, 6)]:
        im.putpixel((x, y), (210, 255, 190, 240))
    return im


@reg('honey_block')
def _():
    im = new((240, 170, 40, 190))
    frame(im, (255, 210, 90, 220), (200, 120, 20, 230))
    for y in range(4, 12):
        for x in range(4, 12):
            im.putpixel((x, y), (236, 158, 30, 220))
    return im


@reg('honeycomb_block')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            cx = (x + (2 if (y // 4) % 2 else 0)) % 4
            edge = cx == 0 or y % 4 == 0
            im.putpixel((x, y), hexc('#b8741a' if edge else ('#f5b43a' if (x + y) % 3 else '#ffcf5a')))
    return im


reg('star_stone')(lambda: noisy('star_stone', '#dedca0', .06, [('#c8c686', 14, 2), ('#f2f0c0', 8, 1)]))
reg('star_stone_bricks')(lambda: big_bricks('star_stone_bricks', '#d8d6a0', '#a8a676', '#eeecbc'))
reg('purple_block')(lambda: tiles('purple_block', '#a679a6', '#7a527a'))
reg('purple_pillar_top')(lambda: chiseled('purple_pillar_top', '#ab7eab'))


@reg('purple_pillar_side')
def _():
    im = toned('pps', '#a679a6', .05)
    for y in range(S):
        for x in (0, 5, 10, 15):
            put(im, x, y, '#7a527a')
    return im


reg('mycelium_top')(lambda: noisy('mycelium_top', '#6f6170', .1, [('#8a7c8c', 14, 1), ('#9a8f9c', 6, 2), ('#56495a', 10, 1)]))
reg('mycelium_side')(lambda: cap_side('mycelium_side', ['#6f6170', '#7b6d7c', '#625565'], '#4f4352', (2, 4)))


@reg('red_mushroom_block')
def _():
    im = toned('rmb', '#c43a32', .08)
    for (x, y, rr) in [(4, 4, 2), (11, 6, 2), (6, 11, 1.6), (12, 12, 1.2)]:
        for yy in range(S):
            for xx in range(S):
                if (xx - x) ** 2 + (yy - y) ** 2 <= rr * rr:
                    put(im, xx, yy, '#f4ece0')
    return im


reg('brown_mushroom_block')(lambda: noisy('bmb', '#957052', .08, [('#a88060', 12, 2), ('#7a5a40', 10, 1)]))


@reg('mushroom_stem')
def _():
    im = toned('mstem', '#d8d0c0', .05)
    for y in range(S):
        for x in (3, 8, 12):
            if (y + x) % 5:
                put(im, x, y, '#c4bba8')
    return im


def raw_block(name, a, b, c):
    r = R(name)
    im = toned(name, a, .12, 3, 3, 2, .25)
    for _ in range(10):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, b); put(im, x + 1, y, c)
    return im


reg('raw_iron_block')(lambda: raw_block('raw_iron_block', '#b89a80', '#8a6e58', '#e0c8b0'))
reg('raw_gold_block')(lambda: raw_block('raw_gold_block', '#e0a830', '#a87a18', '#ffe07a'))
reg('raw_copper_block')(lambda: raw_block('raw_copper_block', '#c46a40', '#8a4628', '#ee9a6a'))

CORAL = {'blue': '#3a5ce0', 'pink': '#e05aa8', 'purple': '#a03ad8', 'red': '#d8303a', 'yellow': '#e8d040'}
for c, col in CORAL.items():
    reg(f'coral_{c}')(lambda c=c, col=col: noisy('coral_' + c, col, .12, [(shade(col, 1.3), 18, 1), (shade(col, .7), 14, 1)]))
    reg(f'dead_coral_{c}')(lambda c=c: noisy('dcoral_' + c, '#8a8580', .1, [('#a09a94', 18, 1), ('#6a6560', 14, 1)]))

reg('hell_wart_block')(lambda: noisy('hwb', '#7a0e10', .12, [('#9a1a1a', 16, 2), ('#5a0808', 12, 1)]))
reg('blue_wart_block')(lambda: noisy('bwb', '#147a72', .12, [('#1a9a90', 16, 2), ('#0a5a54', 12, 1)]))


@reg('shroomlight')
def _():
    im = toned('shroom', '#f29a3a', .1, 4, 4, 2, .3)
    r = R('shl')
    for _ in range(14):
        put(im, r.randrange(S), r.randrange(S), '#ffe08a')
    return im


@reg('crying_obsidian')
def _():
    r = R('cry')
    im = T['obsidian']()
    for _ in range(9):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, '#a84aff'); put(im, x, y + 1, '#7a2ad8')
    return im


reg('bone_block_side')(lambda: (lambda im: [put(im, x, y, '#c9c3a4') for y in range(S) for x in (4, 11)] and im)(toned('bbs', '#e6e0c4', .04)))
reg('bone_block_top')(lambda: frame(toned('bbt', '#e6e0c4', .04), '#f4efd8', '#bdb698'))
reg('kelp_block_side')(lambda: (lambda im: [put(im, x, y, '#1e2a16') for x in range(S) for y in (3, 8, 13)] and im)(toned('kbs', '#3a4a28', .1)))
reg('kelp_block_top')(lambda: frame(toned('kbt', '#344424', .1), '#4a5a34', '#1e2a16'))
reg('red_ore')(lambda: ore_on(T['stone'](), 'red_ore', '#d8201a', '#ff6a5a', 5))
reg('slate_red_ore')(lambda: ore_on(T['slate_top'](), 'slate_red_ore', '#d8201a', '#ff6a5a', 5))
reg('red_dust_block')(lambda: frame(toned('rdb', '#b01810', .14, 4, 4, 2, .35), '#e04030', '#700c08'))


def face_on(base, eyes, mouth, col, glow=None):
    im = base.copy()
    for (x, y) in eyes:
        put(im, x, y, col)
    for (x, y) in mouth:
        put(im, x, y, col)
    if glow:
        for (x, y) in eyes[:2] + mouth[::3]:
            put(im, x, y, glow)
    return im


_EYES = [(3, 5), (4, 5), (4, 4), (11, 5), (12, 5), (11, 4), (3, 6), (12, 6)]
_MOUTH = [(4, 10), (5, 11), (6, 11), (7, 11), (8, 11), (9, 11), (10, 11), (11, 10), (6, 10), (9, 10)]
reg('carved_pumpkin')(lambda: face_on(T['pumpkin_side'](), _EYES, _MOUTH, '#3a2208'))
reg('jack_lantern')(lambda: face_on(T['pumpkin_side'](), _EYES, _MOUTH, '#ffd23a', '#fff6b0'))
reg('beehive_side')(lambda: planks('beehive_side', '#c49a56', '#8a6630'))
reg('beehive_top')(lambda: frame(toned('bht', '#c49a56', .06), '#d8b070', '#8a6630'))


@reg('beehive_front')
def _():
    im = T['beehive_side']()
    for y in range(7, 11):
        for x in range(5, 11):
            put(im, x, y, '#2a1a0a')
    for x in range(3, 13):
        put(im, x, 12, '#f5b43a')
    return im


@reg('target_side')
def _():
    im = T['hay_side']() if 'hay_side' in T else toned('ts', '#d8c070', .08)
    for y in range(S):
        for x in range(S):
            d = max(abs(x - 7.5), abs(y - 7.5))
            if 6 < d <= 7.5 or 2.5 < d <= 4 or d <= 1:
                put(im, x, y, '#d8302a')
            elif 4 < d <= 6 or 1 < d <= 2.5:
                put(im, x, y, '#f4ece0')
    return im


reg('target_top')(lambda: T['target_side']())
reg('lodestone_side')(lambda: frame(toned('lss', '#9a9ca0', .05), '#b4b6ba', '#5a5c60'))


@reg('lodestone_top')
def _():
    im = T['lodestone_side']()
    for i in range(4, 12):
        put(im, i, 7, '#6a6c70'); put(im, 7, i, '#6a6c70')
    put(im, 7, 7, '#d8303a')
    return im


@reg('note_block')
def _():
    im = planks('note_block', '#8a5a34', '#5a3a20')
    for (x, y) in [(6, 4), (6, 5), (6, 6), (6, 7), (6, 8), (6, 9), (7, 4), (8, 5), (9, 5), (4, 9), (5, 9), (4, 10), (5, 10)]:
        put(im, x, y, '#1a1008')
    return im


reg('jukebox_side')(lambda: frame(planks('jb', '#7a4a2a', '#4a2a14'), '#9a6a40', '#3a2010'))


@reg('jukebox_top')
def _():
    im = T['jukebox_side']()
    for x in range(3, 13):
        put(im, x, 7, '#1a1008'); put(im, x, 8, '#1a1008')
    return im


@reg('tnt_side')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            c = '#d8302a' if (x // 4) % 2 else '#c42a24'
            if 5 <= y <= 10:
                c = '#f4ece0'
            im.putpixel((x, y), shade(c, 1 - (.1 if x % 4 == 3 else 0)))
    for (x, y) in [(2, 7), (3, 7), (4, 7), (3, 8), (3, 9), (6, 7), (6, 8), (6, 9), (7, 7), (8, 8), (9, 7), (9, 8), (9, 9), (11, 7), (12, 7), (13, 7), (12, 8), (12, 9)]:
        put(im, x, y, '#1a1a1a')
    return im


@reg('tnt_top')
def _():
    im = toned('tntt', '#c42a24', .06)
    for (x, y) in [(3, 3), (12, 3), (3, 12), (12, 12), (7, 7), (8, 8), (7, 8), (8, 7)]:
        put(im, x, y, '#2a2a2a')
    return im


reg('tnt_bottom')(lambda: toned('tntb', '#a8221c', .06))


@reg('spawner')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            if x % 5 == 0 or y % 5 == 0 or x == 15 or y == 15:
                im.putpixel((x, y), hexc('#4a5468' if (x + y) % 3 else '#7a869c'))
    for (x, y) in [(2, 2), (7, 7), (12, 12), (12, 2), (2, 12)]:
        put(im, x, y, '#ff7a3a')
    return im


@reg('beacon_side')
def _():
    im = new()
    for i in range(S):
        for (x, y) in [(i, 0), (i, 15), (0, i), (15, i)]:
            im.putpixel((x, y), (190, 235, 240, 230))
    for y in range(4, 12):
        for x in range(4, 12):
            im.putpixel((x, y), hexc('#7ff2f0' if (x + y) % 3 else '#d6fffe'))
    return im


reg('beacon_top')(lambda: T['beacon_side']())


@reg('copper_grate')
def _():
    base = T['copper_block']() if 'copper_block' in T else toned('cg', '#d8804a', .06)
    im = new()
    for y in range(S):
        for x in range(S):
            if x % 4 in (0, 3) or y % 4 in (0, 3):
                im.putpixel((x, y), get(base, x, y))
    return im


@reg('copper_bulb')
def _():
    im = T['copper_block']() if 'copper_block' in T else toned('cb', '#d8804a', .06)
    for y in range(4, 12):
        for x in range(4, 12):
            put(im, x, y, '#ffd86a' if (x + y) % 3 else '#fff2b0')
    return im


reg('reinforced_slate_side')(lambda: frame(T['slate_top'](), '#5a6a5a', '#1a221a', 2))
reg('reinforced_slate_top')(lambda: chiseled('rst', '#3a3c40'))


def lantern_tex(glow):
    im = new()
    for y in range(9, 16):
        for x in range(5, 11):
            c = '#3a3c44' if x in (5, 10) or y in (9, 15) else glow
            im.putpixel((x, y), hexc(c))
    for y in range(6, 9):
        for x in range(6, 10):
            im.putpixel((x, y), hexc('#3a3c44'))
    return im


reg('lantern')(lambda: lantern_tex('#ffc84a'))
reg('soul_lantern')(lambda: lantern_tex('#5ae0f0'))


@reg('campfire_side')
def _():
    im = new()
    for y in range(9, 16):
        for x in range(S):
            im.putpixel((x, y), hexc('#5a3a20' if y in (9, 15) or x in (0, 15) else '#7a5230'))
    for x in range(3, 13):
        for y in range(2, 9):
            if abs(x - 8) + (8 - y) * .6 < 5:
                im.putpixel((x, y), hexc('#ff9a1a' if y > 5 else '#ffd84a'))
    return im


@reg('campfire_top')
def _():
    im = toned('cft', '#5a3a20', .1)
    for y in range(4, 12):
        for x in range(4, 12):
            put(im, x, y, '#ff8a1a' if (x + y) % 2 else '#ffd84a')
    return im


reg('cauldron_side')(lambda: frame(toned('cs', '#3a3c42', .08), '#5a5c62', '#1e2024'))
reg('cauldron_top')(lambda: frame(toned('ctop', '#2a2c32', .08), '#5a5c62', '#1e2024', 2))
reg('cauldron_bottom')(lambda: toned('cbot', '#2a2c32', .08))


@reg('ladder')
def _():
    im = new()
    for y in range(S):
        for x in (2, 3, 12, 13):
            im.putpixel((x, y), hexc('#8a6236' if x in (2, 12) else '#6a4a28'))
    for y in (1, 5, 9, 13):
        for x in range(2, 14):
            im.putpixel((x, y), hexc('#9a7040'))
            im.putpixel((x, y + 1), hexc('#6a4a28'))
    return im


def door_tex(name, col, dark, top, window):
    im = new()
    for y in range(S):
        for x in range(S):
            c = dark if x in (0, 15) or (top and y == 0) or (not top and y == 15) or x == 7 else col
            im.putpixel((x, y), shade(c, 1 + ((x * 3 + y * 5) % 7 - 3) * .015))
    if window:
        for y in range(3, 12):
            for x in list(range(2, 7)) + list(range(9, 14)):
                im.putpixel((x, y), (0, 0, 0, 0) if window == 'hole' else hexc(window))
    if not top:
        put(im, 12, 3, '#2a2a2a'); put(im, 12, 4, '#d8d0b0')
    return im


reg('oak_door_top')(lambda: door_tex('odt', '#a07a46', '#6a4a26', True, 'hole'))
reg('oak_door_bottom')(lambda: door_tex('odb', '#a07a46', '#6a4a26', False, None))
reg('iron_door_top')(lambda: door_tex('idt', '#d0d4d8', '#8a8e94', True, 'hole'))
reg('iron_door_bottom')(lambda: door_tex('idb', '#d0d4d8', '#8a8e94', False, None))

COL16 = {'white': '#ececec', 'light_gray': '#a0a0a6', 'gray': '#5a5d63', 'black': '#25252a', 'brown': '#7a4e2d', 'red': '#c63a34',
         'orange': '#ef7f22', 'yellow': '#f5cc33', 'lime': '#80c82e', 'green': '#4c7a26', 'cyan': '#1f9aa0', 'light_blue': '#4ab4e6',
         'blue': '#3550b4', 'purple': '#8a3cbc', 'magenta': '#c34fbe', 'pink': '#ef8fb0'}
for c, col in COL16.items():
    reg(f'powder_{c}')(lambda c=c, col=col: noisy('powder_' + c, mix(col, '#ffffff', .12), .1, [(shade(col, 1.18), 20, 1), (shade(col, .82), 18, 1)]))

    def _glazed(c=c, col=col):
        im = new()
        a, b, d = hexc(col), shade(col, 1.35), shade(col, .6)
        for y in range(S):
            for x in range(S):
                u, v = x - 7.5, y - 7.5
                k = (abs(u) + abs(v)) % 8
                ring = int(math.hypot(u, v)) % 5
                c2 = a if k < 3 else b if ring < 2 else d
                if x in (0, 15) or y in (0, 15):
                    c2 = d
                im.putpixel((x, y), c2)
        for i in range(2, 8):
            put(im, i, i, '#f4ece0'); put(im, 15 - i, i, '#f4ece0')
        return im
    reg(f'glazed_{c}')(_glazed)


# --- предметы 0.3 ---
def _flint():
    im = new()
    fill_poly(im, [(5, 2), (11, 4), (13, 10), (8, 14), (3, 9)], '#3a3a40')
    fill_poly(im, [(5, 2), (11, 4), (8, 7)], '#6a6a72')
    return outline(im)


IT['flint'] = _flint


def _fas():
    im = new()
    draw_seg(im, (3, 12), (9, 6), 2.2, '#c8ccd2')
    draw_seg(im, (9, 6), (12, 3), 2.2, '#8a8e94')
    fill_poly(im, [(9, 9), (14, 11), (11, 14)], '#3a3a40')
    put(im, 12, 8, '#ffd84a'); put(im, 13, 7, '#ff8a1a')
    return outline(im)


IT['flint_and_steel'] = _fas


def _dust():
    r = R('dust')
    im = new()
    fill_poly(im, [(3, 11), (8, 7), (13, 11), (8, 14)], '#a8140e')
    for _ in range(18):
        x, y = r.randrange(3, 13), r.randrange(6, 14)
        if get(im, x, y)[3]:
            put(im, x, y, r.choice(['#ff3a2a', '#d81a12', '#7a0a06']))
    return outline(im)


IT['red_dust'] = _dust
def _slimeball():
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x + .5 - 8, y + .5 - 8.5)
            if d < 5.5:
                im.putpixel((x, y), shade('#6ac04a', 1.15 - d * .05))
    for (x, y) in [(6, 6), (7, 6), (6, 7)]:
        put(im, x, y, '#d8ffc8')
    put(im, 9, 10, '#3a8a2a'); put(im, 10, 9, '#3a8a2a')
    return outline(im)


IT['slimeball'] = _slimeball


def _comb():
    im = new()
    for y in range(3, 13):
        for x in range(2, 14):
            cx = (x + (2 if (y // 3) % 2 else 0)) % 4
            put(im, x, y, '#b8741a' if cx == 0 or y % 3 == 0 else '#f5b43a')
    return outline(im)


IT['honeycomb'] = _comb
EGGS = {'fluff': ('#f2f2f2', '#f4a9c0'), 'cow': ('#5a3a22', '#e8e2d8'), 'chicken': ('#f4f4f4', '#e04a3a'), 'villager': ('#7a5a3a', '#c9a27a'),
        'shadow': ('#2a2440', '#8a6cff'), 'firefly': ('#e86a1a', '#ffe14a'), 'guardian': ('#0f2a33', '#39d0d8')}
for k, (a, b) in EGGS.items():
    def _egg(k=k, a=a, b=b):
        r = R('egg' + k)
        im = new()
        for y in range(S):
            for x in range(S):
                u, v = (x + .5 - 8) / 5.2, (y + .5 - 8.8) / 6.6
                if v < 0:
                    u *= 1.12
                if u * u + v * v <= 1:
                    im.putpixel((x, y), shade(a, 1.1 - (u + v) * .12))
        for _ in range(9):
            x, y = r.randrange(4, 12), r.randrange(3, 14)
            if get(im, x, y)[3]:
                put(im, x, y, b)
                if get(im, x + 1, y)[3]:
                    put(im, x + 1, y, b)
        put(im, 6, 5, shade(a, 1.4))
        return outline(im)
    IT[f'egg_{k}'] = _egg
IT['lantern'] = lambda: outline(lantern_tex('#ffc84a'))
IT['soul_lantern'] = lambda: outline(lantern_tex('#5ae0f0'))
IT['campfire'] = lambda: T['campfire_side']()


def _door_item(top, bottom):
    def f():
        a, b = T[top](), T[bottom]()
        im = new()
        for y in range(S):
            for x in range(4, 12):
                src = a if y < 8 else b
                im.putpixel((x, y), get(src, (x - 4) * 2, (y % 8) * 2))
        return outline(im)
    return f


IT['oak_door'] = _door_item('oak_door_top', 'oak_door_bottom')
IT['iron_door'] = _door_item('iron_door_top', 'iron_door_bottom')


# ================== 0.4: бамбук, Седой лес, Эндермир, зелья, добыча существ ==================
def blank():
    return new()


def stalk(name, col, node, x0=6, x1=10, every=5, top=False):
    r = R(name)
    im = new()
    for y in range(S):
        for x in range(x0, x1):
            f = 1.12 if x == x0 + 1 else (.82 if x == x1 - 1 else 1)
            c = shade(col, f + r.uniform(-.03, .03))
            if y % every == 0:
                c = hexc(node)
            im.putpixel((x, y), c)
    return im


@reg('bamboo_stalk')
def _():
    return stalk('bamboo', '#6fae2a', '#4a7a18')


@reg('bamboo_top')
def _():
    im = new()
    for y in range(6, 10):
        for x in range(6, 10):
            im.putpixel((x, y), hexc('#9bd45a' if 6 < x < 9 and 6 < y < 9 else '#5c9622'))
    return im


@reg('chorus_plant')
def _():
    im = stalk('chorus', '#8a5a8f', '#5f3a64', every=4)
    for y in range(6, 10):
        for x in range(6, 10):
            if (x + y) % 3 == 0:
                put(im, x, y, '#b98abf')
    return im


@reg('chorus_flower')
def _():
    r = R('chorus_flower')
    im = new()
    for y in range(S):
        for x in range(S):
            d = abs(x - 7.5) + abs(y - 7.5)
            c = '#c79ccc' if d < 5 else '#a274a8' if d < 9 else '#7f4f86'
            im.putpixel((x, y), shade(c, 1 + r.uniform(-.06, .06)))
    frame(im, '#d8b6dc', '#5f3a64')
    return im


@reg('sugar_cane')
def _():
    im = new()
    for sx, h0 in ((3, 1), (7, 0), (11, 2)):
        for y in range(h0, S):
            for x in (sx, sx + 1):
                c = '#9ad15e' if x == sx else '#6ea83a'
                if (y + sx) % 5 == 0:
                    c = '#c8e690'
                put(im, x, y, c)
        put(im, sx + 2, h0 + 3, '#7fbf46'); put(im, sx + 3, h0 + 2, '#7fbf46')
    return im


@reg('hell_wart_plant')
def _():
    r = R('wart')
    im = new()
    for sx in (3, 8, 12):
        for y in range(9, S):
            put(im, sx, y, '#6a1e1a')
        for _ in range(7):
            x, y = sx + r.randint(-2, 2), r.randint(3, 10)
            put(im, x, y, r.choice(['#b8282a', '#8c1a1c', '#d8443e']))
            put(im, x + 1, y, '#8c1a1c')
    return im


PALE = ('#4f4945', '#3a3532', '#e8e1da', '#cfc6be', '#e3dcd5', '#e6dfd8', '#b5aba3', ['#8c9488', '#a3aa9e', '#7a8277', '#b5bbb0'])
reg('pale_oak_log_side')(lambda: log_side('pale_oak_log_side', PALE[0], PALE[1]))
reg('pale_oak_log_top')(lambda: log_top(PALE[2], PALE[3], PALE[0]))
reg('stripped_pale_oak_log_side')(lambda: stripped_side('spale', PALE[4]))
reg('stripped_pale_oak_log_top')(lambda: log_top(PALE[2], PALE[3], shade(PALE[4], .9)))
reg('pale_oak_planks')(lambda: planks('pale_oak_planks', PALE[5], PALE[6]))
reg('pale_oak_leaves')(lambda: leaves('pale_oak_leaves', PALE[7], .14))
reg('pale_moss')(lambda: toned('pale_moss', '#a5ab9c', .09, 6, 6))
reg('resin_block')(lambda: toned('resin_block', '#e0751e', .08, 4, 4))
reg('resin_bricks')(lambda: small_bricks('resin_bricks', '#d8691c', '#8a3a0c'))
reg('chiseled_resin_bricks')(lambda: chiseled('chiseled_resin_bricks', '#d8691c'))


@reg('pale_hanging_moss')
def _():
    r = R('hmoss')
    im = new()
    for sx in (2, 5, 8, 11, 13):
        ln = r.randint(8, 15)
        for y in range(0, ln):
            put(im, sx + (1 if y % 6 == 3 else 0), y, r.choice(['#a7ae9f', '#8f978a', '#c2c8ba']))
    return im


def blossom(open_):
    im = new()
    for y in range(8, S):
        put(im, 7, y, '#7a7d74'); put(im, 8, y, '#5f625a')
    put(im, 5, 11, '#8f948a'); put(im, 6, 11, '#8f948a'); put(im, 9, 12, '#8f948a'); put(im, 10, 12, '#8f948a')
    if open_:
        for y in range(2, 9):
            for x in range(3, 13):
                d = math.hypot(x - 7.5, y - 5)
                if d < 4.2:
                    im.putpixel((x, y), hexc('#f08a24' if d > 1.8 else '#ffe36a'))
        put(im, 7, 5, '#3a1a08'); put(im, 8, 5, '#3a1a08')
    else:
        for y in range(3, 9):
            for x in range(5, 11):
                if abs(x - 7.5) < (y - 2) * .7:
                    im.putpixel((x, y), hexc('#b9bcb4' if x < 8 else '#8f938b'))
        put(im, 7, 6, '#ff9a3a')
    return im


reg('eyeblossom_closed')(lambda: blossom(False))
reg('eyeblossom_open')(lambda: blossom(True))


@reg('resin_clump')
def _():
    im = new()
    for (cx, cy, rr) in ((5, 11, 2.6), (10, 9, 2.2), (8, 13, 2)):
        for y in range(S):
            for x in range(S):
                d = math.hypot(x + .5 - cx, y + .5 - cy)
                if d < rr:
                    im.putpixel((x, y), shade('#e8781e', 1.2 - d / rr * .4))
    return im


def heart_face(base_fn, top):
    im = base_fn()
    if top:
        return im
    for y in range(3, 13):
        w = 1 if y in (3, 12) else 2
        for x in range(8 - w, 8 + w):
            put(im, x, y, '#ff8c1a' if abs(x - 7.5) < 1 else '#c24a0c')
    return im


reg('creaking_heart_side')(lambda: heart_face(lambda: log_side('pale_oak_log_side', PALE[0], PALE[1]), False))
reg('creaking_heart_top')(lambda: log_top('#ff9a3a', '#c24a0c', PALE[0]))


def star_base(name):
    return toned(name, '#dfe0a6', .06, 4, 4)


@reg('end_frame_side')
def _():
    im = star_base('end_frame_side')
    for y in range(0, 5):
        for x in range(S):
            put(im, x, y, shade('#3f6e5e', 1 + (.12 if (x + y) % 4 == 0 else 0)))
    for x in range(S):
        put(im, x, 5, '#2c4a40')
    return im


def end_top(eye):
    im = star_base('end_frame_top')
    for y in range(S):
        for x in range(S):
            if 2 <= x <= 13 and 2 <= y <= 13:
                put(im, x, y, shade('#3f6e5e', 1.08 if (x + y) % 3 == 0 else .95))
            if 5 <= x <= 10 and 5 <= y <= 10:
                put(im, x, y, '#14251f')
    if eye:
        for y in range(5, 11):
            for x in range(5, 11):
                d = math.hypot(x - 7.5, y - 7.5)
                if d < 3:
                    put(im, x, y, '#3fd28a' if d > 1.1 else '#0a2a1a')
        put(im, 6, 6, '#c8ffe0')
    return im


reg('end_frame_top')(lambda: end_top(False))
reg('end_frame_top_eye')(lambda: end_top(True))


@reg('end_portal')
def _():
    r = R('endp')
    im = new((6, 10, 18, 255))
    for _ in range(26):
        x, y = r.randrange(S), r.randrange(S)
        put(im, x, y, r.choice(['#2ad1b4', '#7a5cff', '#d6f2ff', '#3a8aff', '#1e5a6a']))
    return im


@reg('end_rod')
def _():
    im = new()
    for y in range(4, S):
        put(im, 7, y, '#ffffff'); put(im, 8, y, '#d8d4ea')
    for x in range(6, 10):
        for y in range(13, S):
            put(im, x, y, '#b8a6d8')
    return im


@reg('dragon_egg')
def _():
    r = R('degg')
    im = new()
    for y in range(S):
        for x in range(S):
            c = shade('#120c18', 1 + r.uniform(-.2, .3))
            if r.random() < .08:
                c = hexc(r.choice(['#5a2a7a', '#7a3aa8', '#3a1a52']))
            im.putpixel((x, y), c)
    return im


@reg('end_crystal')
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            edge = x in (0, 15) or y in (0, 15) or x == y or x == 15 - y
            im.putpixel((x, y), hexc('#ffd0f4' if edge else '#d06ad0', 255 if edge else 190))
    for y in range(6, 10):
        for x in range(6, 10):
            put(im, x, y, '#fff6c8')
    return im


@reg('brewing_top')
def _():
    im = T['cobble']() if 'cobble' in T else toned('bt', '#8a8a8a')
    for y in range(6, 10):
        for x in range(6, 10):
            put(im, x, y, '#c9a24a' if (x + y) % 2 else '#8a6a2a')
    return im


@reg('brewing_side')
def _():
    im = new()
    for y in range(2, 14):
        put(im, 7, y, '#c9a24a'); put(im, 8, y, '#8a6a2a')
    for (bx, by) in ((3, 9), (12, 9)):
        for y in range(by, by + 4):
            for x in range(bx - 1, bx + 2):
                put(im, x, y, '#cfe6ff')
        put(im, bx, by - 1, '#8a6a2a')
    for x in range(1, 15):
        for y in range(14, 16):
            put(im, x, y, '#6a6a6a')
    return im


def skull(name, base, dark, face, eyes, mouth=None):
    def side():
        r = R(name + 's')
        im = new()
        for y in range(S):
            for x in range(S):
                im.putpixel((x, y), shade(base, 1 + r.uniform(-.06, .06)))
        return im

    def front():
        im = side()
        # лицо — в нижней половине (голова занимает низ клетки)
        for (x, y) in eyes:
            put(im, x, y, face)
            put(im, x + 1, y, face)
            put(im, x, y + 1, face)
            put(im, x + 1, y + 1, face)
        for (x, y) in (mouth or []):
            put(im, x, y, dark)
        return im
    reg(name + '_top')(side)
    reg(name + '_side')(side)
    reg(name + '_front')(front)


skull('wither_skull', '#2e2e30', '#101010', '#0a0a0a', [(5, 10), (9, 10)], [(6, 13), (8, 13), (10, 13)])
skull('skeleton_skull', '#cfcfc6', '#5a5a54', '#2a2a28', [(5, 10), (9, 10)], [(6, 13), (8, 13), (10, 13)])
skull('zombie_head', '#5c9a4a', '#2e5a24', '#1a2a14', [(5, 10), (9, 10)], [(7, 13), (8, 13)])
skull('creeper_head', '#5fb24a', '#1a3a12', '#0e1a0a', [(5, 9), (9, 9)], [(7, 11), (8, 11), (6, 12), (7, 12), (8, 12), (9, 12), (6, 13), (9, 13)])
skull('dragon_head', '#1e1626', '#0a060e', '#c84ae0', [(5, 10), (10, 10)], [(4, 14), (5, 14), (6, 14), (9, 14), (10, 14), (11, 14)])


# ---------- предметы 0.4 ----------
def pile(name, cols, y0=8):
    r = R(name)
    im = new()
    fill_poly(im, [(2.5, 13.5), (5, 9), (8, y0), (11, 9), (13.5, 13.5)], cols[0])
    for _ in range(22):
        x, y = r.randrange(3, 13), r.randrange(y0, 14)
        if get(im, x, y)[3]:
            put(im, x, y, r.choice(cols))
    return outline(im)


def stick_item(name, col, col2, w=2.2, knobs=None):
    im = new()
    draw_seg(im, (3.5, 12.5), (12.5, 3.5), w, col, col2)
    for (x, y, c) in (knobs or []):
        put(im, x, y, c)
    return outline(im)


def ball(name, col, light, dark=None, r0=5.2, cy=8.5):
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x + .5 - 8, y + .5 - cy)
            if d < r0:
                c = shade(col, 1.15 - d / r0 * .35)
                if dark and x + y > 18:
                    c = shade(dark, 1)
                im.putpixel((x, y), c)
    put(im, 6, int(cy) - 2, light)
    put(im, 7, int(cy) - 2, light)
    return outline(im)


@lambda f: IT.__setitem__('bamboo', f)
def _():
    return stick_item('bamboo', '#6fae2a', '#4a7a18', 2.6, [(10, 4, '#9bd45a'), (11, 4, '#4a7a18')])


IT['sugar_cane'] = lambda: outline(T['sugar_cane']())
IT['end_rod'] = lambda: stick_item('end_rod', '#ffffff', '#d8d4ea', 1.6, [(3, 12, '#b8a6d8'), (4, 12, '#b8a6d8'), (3, 11, '#b8a6d8')])


@lambda f: IT.__setitem__('brewing_stand', f)
def _():
    im = T['brewing_side']()
    return outline(im)


@lambda f: IT.__setitem__('egg_base', f)
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            u, v = (x + .5 - 8) / 5.2, (y + .5 - 8.8) / 6.6
            if v < 0:
                u *= 1.12
            if u * u + v * v <= 1:
                im.putpixel((x, y), shade('#ffffff', 1 - (u + v) * .12 - .05))
    put(im, 6, 5, '#ffffff')
    return outline(im)


@lambda f: IT.__setitem__('egg_spots', f)
def _():
    r = R('eggspots')
    base = IT['egg_base']()
    im = new()
    for _ in range(10):
        x, y = r.randrange(4, 12), r.randrange(4, 14)
        for (dx, dy) in ((0, 0), (1, 0), (0, 1)):
            if base.getpixel(((x + dx) % S, (y + dy) % S))[3] and base.getpixel(((x + dx) % S, (y + dy) % S))[0] > 100:
                put(im, x + dx, y + dy, '#ffffff')
    return im


IT['bone'] = lambda: stick_item('bone', '#f2efe2', '#d8d2c0', 2, [(2, 12, '#f2efe2'), (3, 14, '#f2efe2'), (12, 2, '#f2efe2'), (14, 3, '#f2efe2')])
IT['bone_meal'] = lambda: pile('bone_meal', ['#f2efe2', '#d8d2c0', '#ffffff'])
IT['sugar'] = lambda: pile('sugar', ['#ffffff', '#e8eef4', '#d8dfe6'])
IT['gunpowder'] = lambda: pile('gunpowder', ['#5a5a5a', '#3a3a3a', '#7a7a7a'])
IT['glowstone_dust'] = lambda: pile('glowstone_dust', ['#ffd84a', '#e8a82a', '#fff0a0'])
IT['blaze_powder'] = lambda: pile('blaze_powder', ['#ff9a1a', '#ffd23a', '#d85a0a'])


@lambda f: IT.__setitem__('string', f)
def _():
    im = new()
    pts = [(2, 12), (5, 9), (4, 6), (8, 4), (11, 7), (13, 3)]
    for a, b in zip(pts, pts[1:]):
        draw_seg(im, a, b, 1.1, '#f4f4f4')
    return outline(im)


@lambda f: IT.__setitem__('feather', f)
def _():
    im = new()
    fill_poly(im, [(3, 13), (5, 8), (9, 4), (13, 2), (12, 6), (8, 10)], '#f4f4f4')
    draw_seg(im, (3, 13), (12, 3), 1, '#c8c8c8')
    return outline(im)


IT['spider_eye'] = lambda: ball('spider_eye', '#b8283a', '#ff9aa8', '#6a1020', 4.6)
IT['fermented_spider_eye'] = lambda: ball('fermented_spider_eye', '#9a4a3a', '#e8a090', '#5a2a1a', 4.6)
IT['ink_sac'] = lambda: ball('ink_sac', '#2a2a3a', '#6a6a8a', '#101018', 4.8, 9)
IT['rotten_flesh'] = lambda: meat('#8a6a3a', '#6a8a3a')
IT['ender_pearl'] = lambda: ball('ender_pearl', '#1f6a6a', '#9af0e8', '#0e3a3a', 5)
IT['ender_eye'] = lambda: (lambda im: (put(im, 7, 8, '#0a1a10'), put(im, 8, 8, '#0a1a10'), put(im, 7, 9, '#0a1a10'), put(im, 8, 9, '#0a1a10'), im)[-1])(ball('ender_eye', '#3fb26a', '#c8ffd8', '#1e6a3a', 5))
IT['magma_cream'] = lambda: ball('magma_cream', '#d8501a', '#ffe36a', '#7a2a0a', 4.8)
IT['snowball'] = lambda: ball('snowball', '#f4f8ff', '#ffffff', '#c8d4e6', 4.8)
IT['wind_charge'] = lambda: (lambda im: ([draw_seg(im, (5, 8), (11, 6), 1, '#ffffff'), draw_seg(im, (5, 11), (11, 9), 1, '#ffffff')], im)[-1])(ball('wind_charge', '#a8c0ff', '#ffffff', '#6a80c8', 5))
IT['chorus_fruit'] = lambda: ball('chorus_fruit', '#8a5a8f', '#d8b6dc', '#5f3a64', 5)
IT['blaze_rod'] = lambda: stick_item('blaze_rod', '#ffc83a', '#e8781a', 2.2)
IT['breeze_rod'] = lambda: stick_item('breeze_rod', '#bcd0ff', '#7a90d8', 2.2)


@lambda f: IT.__setitem__('carrot', f)
def _():
    im = new()
    fill_poly(im, [(3, 13), (9, 5), (12, 8)], '#f08a1a', '#c8600a')
    draw_seg(im, (10, 5), (13, 2), 1.2, '#4fa83a'); draw_seg(im, (11, 6), (14, 4), 1.2, '#3e8a2c')
    return outline(im)


@lambda f: IT.__setitem__('golden_carrot', f)
def _():
    im = new()
    fill_poly(im, [(3, 13), (9, 5), (12, 8)], '#f2c230', '#b8901a')
    draw_seg(im, (10, 5), (13, 2), 1.2, '#f2d860'); draw_seg(im, (11, 6), (14, 4), 1.2, '#d8b02a')
    return outline(im)


@lambda f: IT.__setitem__('glistering_melon', f)
def _():
    im = IT['melon_slice']()
    for (x, y) in ((5, 9), (8, 8), (10, 10), (7, 11)):
        if get(im, x, y)[3]:
            put(im, x, y, '#ffe36a')
    return im


def fish(a, b, eye='#101010'):
    im = new()
    fill_poly(im, [(2, 8), (5, 5), (10, 5), (13, 8), (10, 11), (5, 11)], a, b)
    fill_poly(im, [(12, 8), (15, 5), (15, 11)], b)
    put(im, 4, 7, eye)
    return outline(im)


IT['raw_fish'] = lambda: fish('#8aa0b8', '#6a8098')
IT['cooked_fish'] = lambda: fish('#a8743a', '#8a5a2a')


@lambda f: IT.__setitem__('pufferfish', f)
def _():
    im = ball('pufferfish', '#f2c230', '#fff2a8', '#c8901a', 4.8)
    for (x, y) in ((2, 8), (13, 8), (8, 2), (8, 14), (4, 4), (12, 4), (4, 12), (12, 12)):
        put(im, x, y, '#e8e0c8')
    put(im, 6, 7, '#101010')
    return im


@lambda f: IT.__setitem__('ghast_tear', f)
def _():
    im = new()
    for y in range(S):
        for x in range(S):
            d = math.hypot((x + .5 - 8) / 3.6, (y + .5 - 10) / 3.6)
            if d < 1 or (y < 10 and abs(x + .5 - 8) < (y - 3) * .5):
                im.putpixel((x, y), hexc('#d8f2ff' if x > 7 else '#ffffff'))
    return outline(im, (90, 130, 160, 255))


@lambda f: IT.__setitem__('rabbit_foot', f)
def _():
    im = new()
    fill_poly(im, [(4, 13), (5, 6), (8, 3), (11, 5), (10, 11), (13, 13)], '#c8a07a', '#a07a5a')
    for x in (5, 8, 11):
        put(im, x, 13, '#f4e8d8')
    return outline(im)


@lambda f: IT.__setitem__('phantom_membrane', f)
def _():
    im = new()
    fill_poly(im, [(2, 12), (6, 3), (14, 6), (11, 13)], '#9aa6c0', '#c8d2e6')
    return outline(im)


IT['turtle_scute'] = lambda: (lambda im: (fill_poly(im, [(3, 10), (5, 5), (11, 5), (13, 10), (8, 13)], '#4fa83a', '#7ac85a'), outline(im))[-1])(new())
IT['armadillo_scute'] = lambda: (lambda im: (fill_poly(im, [(3, 10), (5, 5), (11, 5), (13, 10), (8, 13)], '#b8847a', '#d8a89a'), outline(im))[-1])(new())
IT['shulker_shell'] = lambda: (lambda im: (fill_poly(im, [(2, 12), (3, 6), (8, 3), (13, 6), (14, 12)], '#9a6aa8', '#b98ac6'), draw_seg(im, (3, 9), (13, 9), 1, '#5f3a64'), outline(im))[-1])(new())


@lambda f: IT.__setitem__('hell_wart', f)
def _():
    r = R('hwi')
    im = new()
    for _ in range(5):
        cx, cy = r.randint(4, 11), r.randint(5, 11)
        for y in range(cy - 2, cy + 2):
            for x in range(cx - 2, cx + 2):
                if math.hypot(x - cx + .5, y - cy + .5) < 2.2:
                    put(im, x, y, r.choice(['#b8282a', '#8c1a1c', '#d8443e']))
    return outline(im)


@lambda f: IT.__setitem__('nether_star', f)
def _():
    im = new()
    pts = []
    for i in range(8):
        a = i / 8 * math.pi * 2 - math.pi / 2
        rr = 7 if i % 2 == 0 else 2.6
        pts.append((8 + math.cos(a) * rr, 8 + math.sin(a) * rr))
    fill_poly(im, pts, '#f4f8ff', '#d8e4ff')
    put(im, 7, 7, '#ffffff'); put(im, 8, 8, '#fff6c8')
    return outline(im, (120, 120, 150, 255))


@lambda f: IT.__setitem__('totem', f)
def _():
    im = new()
    fill_poly(im, [(5, 2), (11, 2), (11, 7), (14, 8), (11, 10), (11, 14), (5, 14), (5, 10), (2, 8), (5, 7)], '#f2c230', '#d8a01a')
    put(im, 6, 4, '#2ad16a'); put(im, 9, 4, '#2ad16a')
    draw_seg(im, (6, 6), (10, 6), 1, '#8a6a1a')
    return outline(im)


@lambda f: IT.__setitem__('arrow', f)
def _():
    im = new()
    draw_seg(im, (3, 13), (12, 4), 1.2, '#8a6235')
    fill_poly(im, [(10, 3), (14, 2), (13, 6)], '#b8bcc4')
    draw_seg(im, (2, 11), (5, 14), 1.2, '#f4f4f4')
    return outline(im)


@lambda f: IT.__setitem__('dragon_breath', f)
def _():
    im = bottle_liquid('potion')
    im2 = new()
    for y in range(S):
        for x in range(S):
            if im.getpixel((x, y))[3]:
                im2.putpixel((x, y), hexc('#e05ad8' if (x + y) % 3 else '#ffb0f0'))
    b = bottle_glass('potion')
    im2.alpha_composite(b)
    return im2


# --- бутылки зелий: стекло отдельно, жидкость отдельно (её игра красит в цвет зелья) ---
def body_shape(kind):
    if kind == 'splash':
        return lambda x, y: math.hypot((x + .5 - 8) / 5.6, (y + .5 - 10.5) / 4.3) < 1
    if kind == 'linger':
        return lambda x, y: math.hypot((x + .5 - 8) / 4.4, (y + .5 - 11) / 4.0) < 1 or (y >= 5 and y < 8 and abs(x + .5 - 8) < 2.6 - (7 - y) * .5)
    return lambda x, y: math.hypot((x + .5 - 8) / 4.8, (y + .5 - 10.3) / 4.6) < 1


def neck(kind):
    return {'splash': (6, 10, 3, 6), 'linger': (7, 9, 2, 6)}.get(kind, (7, 9, 2, 6))


def bottle_liquid(kind):
    im = new()
    inb = body_shape(kind)
    for y in range(S):
        for x in range(S):
            if inb(x, y) and y >= 8:
                # чуть светлее сверху — блик
                im.putpixel((x, y), (255, 255, 255, 255) if not (x == 5 and y in (10, 11)) else (255, 255, 255, 255))
    return im


def bottle_glass(kind):
    im = new()
    inb = body_shape(kind)
    x0, x1, y0, y1 = neck(kind)
    for y in range(S):
        for x in range(S):
            if inb(x, y):
                edge = not (inb(x - 1, y) and inb(x + 1, y) and inb(x, y - 1) and inb(x, y + 1))
                if edge:
                    im.putpixel((x, y), (210, 228, 250, 235))
                elif y < 8:
                    im.putpixel((x, y), (210, 228, 250, 70))
    for y in range(y0, y1 + 1):
        put(im, x0 - 1, y, (210, 228, 250, 235)); put(im, x1, y, (210, 228, 250, 235))
        for x in range(x0, x1):
            if y > y0 + 1:
                im.putpixel((x, y), (210, 228, 250, 60))
    for x in range(x0 - 1, x1 + 1):
        put(im, x, y0, '#9a6a3a'); put(im, x, y0 + 1, '#7a4f28')
    put(im, 5, 10, (255, 255, 255, 220)); put(im, 5, 11, (255, 255, 255, 200))
    if kind == 'splash':
        put(im, 11, 4, (210, 228, 250, 235)); put(im, 12, 5, (210, 228, 250, 235)); put(im, 12, 6, (210, 228, 250, 235))
    return outline(im, (40, 50, 70, 255))


for kind in ('potion', 'splash', 'linger'):
    IT[f'{kind}_liquid'] = (lambda k=kind: bottle_liquid(k))
    IT[f'{kind}_bottle'] = (lambda k=kind: bottle_glass(k))
IT['glass_bottle'] = lambda: bottle_glass('potion')


if __name__ == '__main__':
    os.makedirs(BDIR, exist_ok=True)
    os.makedirs(IDIR, exist_ok=True)
    saved = 0
    for d, table in ((BDIR, T), (IDIR, IT)):
        for name, fn in table.items():
            path = os.path.join(d, name + '.png')
            if os.path.exists(path) and not FORCE:
                continue
            fn().save(path)
            saved += 1
    # лист-превью
    imgs = [Image.open(os.path.join(BDIR, n + '.png')).convert('RGBA') for n in T] + \
           [Image.open(os.path.join(IDIR, n + '.png')).convert('RGBA') for n in IT]
    cols = 20
    rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * 52, rows * 52), (40, 44, 52, 255))
    for i, im in enumerate(imgs):
        big = im.resize((48, 48), Image.NEAREST)
        sheet.paste(big, ((i % cols) * 52 + 2, (i // cols) * 52 + 2), big)
    os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
    sheet.save(os.path.join(ROOT, 'shots', 'textures.png'))
    print('блоков:', len(T), 'предметов:', len(IT), 'нарисовано сейчас:', saved)
