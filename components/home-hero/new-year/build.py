#!/usr/bin/env python3
"""
12:30 · home-hero · новогодний дождик (временная сезонная интервенция)

Собирает из staging/3-hero.html (его НЕ меняет) две готовые превью-страницы
и два сниппета для вставки:

  preview-subtle.html / preview-rich.html — рабочие страницы для localhost
  decor-subtle.html   / decor-rich.html   — CSS + разметка декора отдельно

Дождик — векторный (SVG), рисуется детерминированно (фиксированный seed):
каждая нить — своя кривая со своей длиной, толщиной, изгибом, рисунком бликов.
Запуск:  python3 components/home-hero/new-year/build.py
"""
import math
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent
HERO = HERE.parent / "staging" / "3-hero.html"

W, H = 300, 520          # координаты SVG; низ-право — угол hero
ATTACH_X = 258           # где нити «закреплены» у верхнего края


# ---------------------------------------------------------------- геометрия
def catmull(points):
    """Гладкая кривая через точки -> строка path (кубические Безье)."""
    d = f"M{points[0][0]:.1f} {points[0][1]:.1f}"
    for i in range(len(points) - 1):
        p0 = points[max(i - 1, 0)]
        p1, p2 = points[i], points[i + 1]
        p3 = points[min(i + 2, len(points) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
    return d


def thread(rng, length, x0, lean, wave, phase, freq, curl):
    """Одна нить: чуть заваливается влево (lean), волна растёт книзу, кончик может завиваться."""
    n = max(8, int(length / 22))
    pts = []
    for i in range(n + 1):
        t = i / n
        x = x0 + lean * (t ** 1.5) + wave * math.sin(phase + freq * t * math.tau) * (t ** 0.8)
        pts.append((x, length * t))
    if curl:
        x, y = pts[-1]
        pts.append((x + curl * 0.45, y + 7))
        pts.append((x + curl, y + 9))
    return pts


def gauss(rng, mu, sigma, lo, hi):
    return min(hi, max(lo, rng.gauss(mu, sigma)))


# ---------------------------------------------------------------- металл
# Повторяющиеся градиенты вдоль нити: так выглядит скрученная фольга —
# тёмный сталь, холодное серебро, белые блики, тёплый отсвет. Периоды разные,
# поэтому соседние нити блестят в разных местах.
PALETTES = [
    [("0", "#585d64"), (".16", "#aab0b7"), (".28", "#ffffff"), (".42", "#c2c7cd"),
     (".6", "#7a8087"), (".78", "#e9ecef"), ("1", "#585d64")],
    [("0", "#8d9299"), (".2", "#eef0f2"), (".34", "#9ca2a9"), (".5", "#4f545b"),
     (".66", "#bfc4ca"), (".84", "#ffffff"), ("1", "#8d9299")],
    [("0", "#6a7077"), (".12", "#d5d9de"), (".3", "#f8f9fa"), (".46", "#8b9199"),
     (".7", "#c9cdd2"), (".88", "#6a7077"), ("1", "#6a7077")],
    [("0", "#a3a8af"), (".22", "#5b6067"), (".38", "#dde0e4"), (".55", "#ffffff"),
     (".72", "#aab0b7"), (".9", "#656b72"), ("1", "#a3a8af")],
]
PERIODS = [61, 97, 139, 211]


def defs(uid, blur=2.2):
    out = [f'<filter id="{uid}-blur" x="-30%" y="-5%" width="160%" height="115%">'
           f'<feGaussianBlur stdDeviation="{blur}"/></filter>']
    for i, (stops, period) in enumerate(zip(PALETTES, PERIODS)):
        out.append(
            f'<linearGradient id="{uid}-g{i}" gradientUnits="userSpaceOnUse" '
            f'x1="0" y1="0" x2="0" y2="{period}" spreadMethod="repeat">'
            + "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
            + "</linearGradient>")
    return "".join(out)


def build_layer(seed, uid, count, len_range, width_range, spread, shadow_op, glint_op,
                attach=ATTACH_X, xr=(-70, 20), lean_r=(-70, 28), wave_r=(0.6, 4.6),
                shadow=(7, 4), blur=2.2, knot_w=(2.2, 3.6), knot_n=5, knot_x=9, curls=True):
    rng = random.Random(seed)
    paths, bodies, glints, shadows = [], [], [], []
    last = None
    for k in range(count):
        # длины: много средних, немного совсем коротких и пара самых длинных
        r = rng.random()
        if r < 0.14:
            frac = rng.uniform(0.0, 0.18)
        elif r > 0.9:
            frac = rng.uniform(0.9, 1.0)
        else:
            frac = rng.betavariate(2.2, 1.7)
        length = len_range[0] + (len_range[1] - len_range[0]) * frac
        if last and rng.random() < 0.3:
            # нити слипаются по две: повторяют соседку со сдвигом
            x0 = last["x0"] + rng.uniform(-3, 3)
            lean = last["lean"] + rng.uniform(-6, 6)
            phase, freq, wave = last["phase"] + rng.uniform(-.4, .4), last["freq"], last["wave"]
        else:
            x0 = gauss(rng, attach - spread * 0.6, spread, attach + xr[0], attach + xr[1])
            lean = rng.uniform(*lean_r) * (0.5 + length / len_range[1] * 0.6)
            phase, freq = rng.uniform(0, math.tau), rng.uniform(0.7, 2.6)
            wave = rng.uniform(*wave_r)
        last = dict(x0=x0, lean=lean, phase=phase, freq=freq, wave=wave)
        curl = rng.choice([0, 0, 0, -9, -6, 8]) if (curls and length > 90) else 0
        pts = thread(rng, length, x0, lean, wave, phase, freq, curl)
        pid = f"{uid}-t{k}"
        paths.append(f'<path id="{pid}" d="{catmull(pts)}"/>')
        w = rng.uniform(*width_range)
        grad = rng.randrange(len(PALETTES))
        bodies.append(f'<use href="#{pid}" stroke="url(#{uid}-g{grad})" stroke-width="{w:.2f}"/>')
        shadows.append(f'<use href="#{pid}" stroke-width="{w * 1.8:.2f}"/>')
        # блики: короткие светлые штрихи с неравными промежутками, чуть в стороне от оси
        dash = " ".join(f"{rng.uniform(.8, 3.5):.1f} {rng.uniform(6, 38):.1f}" for _ in range(3))
        glints.append(
            f'<use href="#{pid}" stroke="#fff" stroke-width="{w * .42:.2f}" '
            f'stroke-dasharray="{dash}" stroke-dashoffset="{rng.uniform(0, 60):.0f}" '
            f'transform="translate({-w * .28:.2f} 0)"/>')

    # узелок наверху: нити сложены вместе у края, как на гвозде/скотче
    knot = []
    for j in range(knot_n):
        xa = attach + rng.uniform(-knot_x, knot_x)
        knot.append(
            f'<path d="M{xa:.1f} -4Q{xa + rng.uniform(-3, 3):.1f} 4 {xa + rng.uniform(-8, 3):.1f} {rng.uniform(7, 13):.1f}" '
            f'stroke="url(#{uid}-g{j % 4})" stroke-width="{rng.uniform(*knot_w):.1f}" stroke-linecap="round"/>')

    return (
        f'<defs>{defs(uid, blur)}{"".join(paths)}</defs>'
        f'<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
        # мягкая тень на стене: нити висят чуть впереди неё
        f'<g filter="url(#{uid}-blur)" stroke="#2a2a26" opacity="{shadow_op}" transform="translate({shadow[0]} {shadow[1]})">{"".join(shadows)}</g>'
        f'<g>{"".join(bodies)}</g>'
        f'<g opacity="{glint_op}">{"".join(glints)}</g>'
        f'<g>{"".join(knot)}</g>'
        f'</g>')


def svg(cls, layer, w=W, h=H):
    return (f'<svg class="s1230-hh__ny-layer {cls}" viewBox="0 0 {w} {h}" '
            f'preserveAspectRatio="xMaxYMin slice" focusable="false">{layer}</svg>')


# desktop — два слоя 300×520; mobile — короткий пучок над ссылкой + длинные нити
# в боковом поле (по бокам от «Смотреть вещи →», у края экрана).
VARIANTS = {
    # деликатный: мало нитей, короткие, тоньше, почти без блеска
    "subtle": dict(
        layers=[(11, "s1230-ny-sa", 11, (90, 250), (0.9, 1.4), 20, 0.10, 0.55),
                (23, "s1230-ny-sb", 8, (60, 190), (0.8, 1.2), 22, 0.09, 0.5)],
        height=0.36, sway=0.35,
        tuft=(31, "s1230-ny-sm", 9, (14, 42), (0.8, 1.1)),
        strands=(41, "s1230-ny-ss", 2, (120, 190), (0.9, 1.1)),
        strand_h=190),
    # выразительный: много нитей, длинные, асимметричные
    "rich": dict(
        layers=[(5, "s1230-ny-ra", 22, (170, 505), (1.0, 1.9), 20, 0.17, 0.95),
                (17, "s1230-ny-rb", 18, (110, 470), (0.9, 1.6), 24, 0.15, 0.9)],
        height=0.64, sway=0.55,
        tuft=(33, "s1230-ny-rm", 22, (14, 46), (0.8, 1.2)),
        strands=(43, "s1230-ny-rs", 4, (150, 330), (0.9, 1.2)),
        strand_h=330),
}

TUFT_W, TUFT_H = 130, 50      # px, мобильный пучок (над ссылкой, ниже 55px — там начинается «Смотреть вещи →»)
STRAND_W = 40                 # px, ширина слоя; нити стоят у края (гаттер hero — 16px), а ниже ссылки расходятся влево


def decor(name):
    v = VARIANTS[name]
    layers = "".join(
        svg(f"s1230-hh__ny-layer--{i + 1}", build_layer(*args))
        for i, args in enumerate(v["layers"]))
    sd, su, sc, sl, sw = v["tuft"]
    tuft = svg("s1230-hh__ny-layer--tuft", build_layer(
        sd, su, sc, sl, sw, 16, 0.12, 0.8, attach=TUFT_W - 14, xr=(-70, 6), lean_r=(-34, 8),
        wave_r=(0.3, 1.6), shadow=(2, 1.5), blur=1, knot_w=(1.4, 2.2), knot_n=4, knot_x=5,
        curls=False), TUFT_W, TUFT_H)
    sd, su, sc, sl, sw = v["strands"]
    strands = svg("s1230-hh__ny-layer--strands", build_layer(
        sd, su, sc, sl, sw, 3, 0.10, 0.9, attach=STRAND_W - 4, xr=(-5, 1), lean_r=(-18, -2),
        wave_r=(0.4, 1.6), shadow=(1.5, 1), blur=0.8, knot_w=(1.2, 1.6), knot_n=2, knot_x=1.5,
        curls=False), STRAND_W, v["strand_h"])
    html = (f'<!-- Новогодний дождик (сезонный декор, вариант «{name}»). '
            f'Включается флагом data-s1230-ny="on" на корне .s1230-hh, '
            f'выключается "off" — код удалять не нужно. -->\n'
            f'<div class="s1230-hh__ny" aria-hidden="true">'
            f'<div class="s1230-hh__ny-wide">{layers}</div>'
            f'<div class="s1230-hh__ny-narrow">{tuft}{strands}</div></div>')
    h = v["height"]
    css = f"""
  /* ---------- Новогодний дождик (сезонный декор, вариант «{name}») ----------
     Живёт внутри hero, на его раскладку не влияет: absolute, pointer-events: none,
     ниже заголовка, переключателей и ссылки (у них z-index: 3).
     Флаг: <div class="s1230-hh" data-s1230-hh data-s1230-ny="on"> — включён;
     "off" или нет атрибута — выключен (display: none), код остаётся.
     Desktop: размер считается от высоты hero. Планшет и мобильный (< 1200px):
     вверху справа стоит «Смотреть вещи →», поэтому над ней — короткий пучок,
     а длинные нити свисают в боковом поле рядом с ней. */
  .s1230-hh__ny {{
    display: none;
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 2;
    overflow: hidden;
    pointer-events: none;
    -webkit-user-select: none;
    user-select: none;
  }}

  .s1230-hh[data-s1230-ny="on"] .s1230-hh__ny {{
    display: block;
    left: 0;
  }}

  .s1230-hh__ny-wide {{
    position: absolute;
    top: 0;
    right: clamp(6px, 1.6vw, 28px);
    height: calc(var(--s1230-hh-h) * {h});
    aspect-ratio: {W} / {H};
  }}

  .s1230-hh__ny-narrow {{
    display: none;
  }}

  .s1230-hh__ny-layer {{
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    transform-origin: 86% 0;
    will-change: transform;
    animation: s1230-hh-ny-sway 11s ease-in-out infinite alternate;
  }}

  .s1230-hh__ny-layer--2 {{
    animation-duration: 15s;
    animation-delay: -6s;
  }}

  @keyframes s1230-hh-ny-sway {{
    from {{ transform: rotate({-v['sway']}deg); }}
    to   {{ transform: rotate({v['sway']}deg); }}
  }}

  @media (max-width: 1199px) {{
    .s1230-hh__ny-wide {{
      display: none;
    }}

    .s1230-hh__ny-narrow {{
      display: block;
    }}

    .s1230-hh__ny-layer--tuft {{
      inset: 0 0 auto auto;
      width: {TUFT_W}px;
      height: {TUFT_H}px;
      transform-origin: 88% 0;
      animation-duration: 9s;
    }}

    .s1230-hh__ny-layer--strands {{
      inset: 0 0 auto auto;
      width: {STRAND_W}px;
      height: {v['strand_h']}px;
      max-height: calc(var(--s1230-hh-h) * 0.5);
      transform-origin: 70% 0;
      animation-duration: 13s;
      animation-delay: -4s;
    }}
  }}

  /* 320px: ссылка «Смотреть вещи →» у самого края экрана, боковым нитям места нет */
  @media (max-width: 359px) {{
    .s1230-hh__ny-layer--strands {{
      display: none;
    }}
  }}

  @media (prefers-reduced-motion: reduce) {{
    .s1230-hh__ny-layer {{
      animation: none;
    }}
  }}
"""
    return css, html


def page(name, hero, css, html):
    hero = hero.replace("</style>", css + "</style>", 1)
    hero = hero.replace('<div class="s1230-hh" data-s1230-hh>',
                        '<div class="s1230-hh" data-s1230-hh data-s1230-ny="on">', 1)
    marker = '<div class="s1230-hh__stage"></div>'
    assert marker in hero
    hero = hero.replace(marker, marker + "\n    " + html, 1)
    return f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>12:30 · home-hero · новогодний дождик · {name} (превью)</title>
<style>
  /* только для превью: место под шапку сайта; в Tilda этого нет */
  html, body {{ margin: 0; background: #fff; }}
  .pv-top {{ height: 104px; }}
  @media (max-width: 899px) {{ .pv-top {{ height: 94px; }} }}
</style>
</head>
<body>
<div class="pv-top" aria-hidden="true"></div>
<!-- превью: ?ny=off — то же без декора (для сравнения) -->
<script>
  if (/[?&]ny=off/.test(location.search)) {{
    document.addEventListener('DOMContentLoaded', function () {{
      document.querySelector('[data-s1230-ny]').setAttribute('data-s1230-ny', 'off');
    }});
  }}
</script>
{hero}
</body>
</html>
"""


def main():
    hero = HERO.read_text(encoding="utf-8")
    for name in VARIANTS:
        css, html = decor(name)
        (HERE / f"decor-{name}.html").write_text(f"<style>{css}</style>\n{html}\n", encoding="utf-8")
        (HERE / f"preview-{name}.html").write_text(page(name, hero, css, html), encoding="utf-8")
        print(name, "ok", len(html) // 1024, "KB decor")


if __name__ == "__main__":
    main()
