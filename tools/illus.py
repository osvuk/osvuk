# Usage: python3 tools/illus.py site/wp-content/themes/os-vuk-karadzic/assets/illus
# Original line-art school illustrations. Objects are drawn on a 48-unit grid,
# scenes place them with translate/rotate/scale. Output: single-colour SVGs used as CSS masks
# (stroke = full alpha, soft "tone" fills = low alpha).
import math, os, sys
OUT = sys.argv[1]
TONE = 0.28  # alpha of the soft fills

O = {}
def obj(name, strokes, tone=''):
    O[name] = (strokes, tone)

obj('book_open',
    '<path d="M24 14C18 9.5 10.5 9.5 5 12v26c5.5-2.5 13-2.5 19 2 6-4.5 13.5-4.5 19-2V12c-5.5-2.5-13-2.5-19 2zM24 14v26M9.5 18c3.5-1 7-.8 10 .5M9.5 24c3.5-1 7-.8 10 .5M9.5 30c3.5-1 7-.8 10 .5M28.5 18.5c3-1.3 6.5-1.5 10-.5M28.5 24.5c3-1.3 6.5-1.5 10-.5"/>',
    '<path d="M24 14C30 9.5 37.5 9.5 43 12v26c-5.5-2.5-13-2.5-19 2z"/>')
obj('books',
    '<rect x="5" y="31" width="38" height="9" rx="2"/><rect x="9" y="22" width="32" height="9" rx="2"/><rect x="6" y="13" width="30" height="9" rx="2"/><path d="M11 31v9M35 22v9M12 13v9M30 13v9"/>',
    '<rect x="9" y="22" width="32" height="9" rx="2"/>')
obj('pencil',
    '<path d="M6 20h28l8 4-8 4H6zM12 20v8M34 20v8"/><path d="M39.5 22.8 42 24l-2.5 1.2"/>',
    '<path d="M6 20h6v8H6z"/>')
obj('ruler',
    '<rect x="3" y="17" width="42" height="14" rx="2"/><path d="M9 17v5M15 17v8M21 17v5M27 17v8M33 17v5M39 17v8"/>',
    '<rect x="3" y="17" width="42" height="14" rx="2"/>')
obj('setsquare',
    '<path d="M7 41V7l34 34zM13 35V21l14 14z"/>',
    '<path d="M7 41V7l34 34zM13 35V21l14 14z" fill-rule="evenodd"/>')
obj('calculator',
    '<rect x="10" y="4" width="28" height="40" rx="5"/><rect x="15" y="9" width="18" height="8" rx="1.5"/><path d="M16 24h.1M24 24h.1M32 24h.1M16 30.5h.1M24 30.5h.1M32 30.5h.1M16 37h.1M24 37h.1M32 37h.1"/>',
    '<rect x="15" y="9" width="18" height="8" rx="1.5"/>')
obj('clock',
    '<circle cx="24" cy="24" r="18"/><path d="M24 13v11l7 5M24 8.5v2M39.5 24h-2M24 39.5v-2M8.5 24h2"/>',
    '<circle cx="24" cy="24" r="18"/>')
obj('bell',
    '<path d="M13 33V23a11 11 0 0 1 22 0v10l3.5 4h-29zM24 12V8.5"/><circle cx="24" cy="40.5" r="2.5"/><path d="M5 18c-1.5 3-1.5 7 0 10M43 18c1.5 3 1.5 7 0 10"/>',
    '<path d="M13 33V23a11 11 0 0 1 22 0v10z"/>')
obj('calendar',
    '<rect x="5" y="9" width="38" height="33" rx="4"/><path d="M5 18h38M15 5v8M33 5v8M13 25h.1M20 25h.1M27 25h.1M34 25h.1M13 32h.1M20 32h.1M34 32h.1M13 38h.1M20 38h.1"/><circle cx="27" cy="32" r="4"/>',
    '<rect x="5" y="9" width="38" height="9" rx="2"/>')
obj('apple',
    '<path d="M24 15c-2-2.5-6-3.5-9-1.8-5 2.8-5 10.5-1.7 17 2 3.8 5 6.6 7.8 5.3 1.9-.8 3.9-.8 5.8 0 2.8 1.3 5.8-1.5 7.8-5.3 3.3-6.5 3.3-14.2-1.7-17-3-1.7-7-.7-9 1.8zM24 15c0-3.5 1.5-6 4.5-7.5"/><path d="M26 10.5c2.5-3 6.5-3.5 9-2-1.5 3-5.5 4-9 2z"/>',
    '<path d="M24 15c2-2.5 6-3.5 9-1.8 5 2.8 5 10.5 1.7 17-2 3.8-5 6.6-7.8 5.3-1-.4-1.9-.6-2.9-.6z"/>')
obj('carton',
    '<path d="M13 17l4-8h14l4 8v25H13zM13 17h22M17 9l4 8v25"/><path d="M28 9l3-6"/>',
    '<path d="M21 17h14v25H21z"/>')
obj('cookie',
    '<circle cx="24" cy="24" r="15"/><path d="M18 19h.1M27 17h.1M30 26h.1M20 29h.1M25 32h.1M23 24h.1"/>',
    '<circle cx="24" cy="24" r="15"/>')
obj('globe',
    '<circle cx="24" cy="21" r="13"/><ellipse cx="24" cy="21" rx="6" ry="13"/><path d="M11 21h26M13 14h22M13 28h22M8.5 32a18 18 0 0 0 31 0M24 38v5M17 43h14"/>',
    '<circle cx="24" cy="21" r="13"/>')
obj('microscope',
    '<path d="M20 5l6 2.2-5.8 16-6-2.2zM16 25.5l3 1.1M25 15c7 2 10 9 7 16-1.5 3.5-4.5 5.5-8 6M9 43h30M17 43v-6h14"/><path d="M13 30h12"/>',
    '<path d="M20 5l6 2.2-5.8 16-6-2.2z"/>')
obj('palette',
    '<path d="M24 6C12.5 6 5 14 5 23.5 5 32 11 38 18.5 38c3 0 4.5-1.7 4.5-4 0-3 2-4.5 5-4.5h5C39 29.5 43 25 43 19.5 43 11.5 35 6 24 6z"/><circle cx="15" cy="18" r="2.6"/><circle cx="24" cy="13.5" r="2.6"/><circle cx="33" cy="17" r="2.6"/><circle cx="13.5" cy="27" r="2.6"/>',
    '<circle cx="24" cy="13.5" r="2.6"/><circle cx="13.5" cy="27" r="2.6"/><path d="M28 29.5h5C39 29.5 43 25 43 19.5c0-3-1-5.5-3-7.5L26 30z"/>')
obj('notes',
    '<path d="M18 35V13l20-5v22"/><path d="M18 19l20-5"/><circle cx="13.5" cy="35" r="4.5"/><circle cx="33.5" cy="30" r="4.5"/>',
    '<circle cx="13.5" cy="35" r="4.5"/><circle cx="33.5" cy="30" r="4.5"/>')
obj('ball',
    '<circle cx="24" cy="24" r="16"/><path d="M8 24h32M24 8v32M13 12.5c5 6.5 5 16.5 0 23M35 12.5c-5 6.5-5 16.5 0 23"/>',
    '<path d="M24 8a16 16 0 0 1 16 16H24z"/>')
obj('plane',
    '<path d="M5 23 43 8 32 40l-9-11zM23 29 43 8M23 29v9l4.5-5"/>',
    '<path d="M23 29 43 8 32 40z"/>')
obj('envelope',
    '<rect x="5" y="12" width="38" height="26" rx="3"/><path d="M6 14l18 13 18-13M6 36l13-11M42 36 29 25"/>',
    '<path d="M6 14l18 13 18-13z"/>')
obj('phone',
    '<path d="M11 6h7.5l4 10-5 3a22 22 0 0 0 11.5 11.5l3-5 10 4V37a4 4 0 0 1-4 4C21 41 7 27 7 10a4 4 0 0 1 4-4z"/><path d="M30 7a12 12 0 0 1 11 11M30 13a6 6 0 0 1 5 5"/>',
    '<path d="M11 6h7.5l4 10-5 3L13 25C9.5 20 7 15 7 10a4 4 0 0 1 4-4z"/>')
obj('pin',
    '<path d="M24 43S11 31.5 11 20.5a13 13 0 0 1 26 0C37 31.5 24 43 24 43z"/><circle cx="24" cy="20.5" r="4.5"/>',
    '<path d="M24 43S11 31.5 11 20.5a13 13 0 0 1 13-13z"/>')
obj('folder',
    '<path d="M5 13a3 3 0 0 1 3-3h10l4 4.5h18a3 3 0 0 1 3 3V37a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM5 20h38"/>',
    '<path d="M5 20h38v17a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/>')
obj('doc',
    '<path d="M11 5h17l9 9v29H11zM28 5v9h9M17 22h14M17 28h14M17 34h9"/>',
    '<path d="M28 5v9h9z"/>')
obj('clip',
    '<path d="M18 14v19a6 6 0 0 0 12 0V12a4 4 0 0 0-8 0v20a2 2 0 0 0 4 0V16"/>', '')
obj('backpack',
    '<path d="M12 19a8 8 0 0 1 8-8h8a8 8 0 0 1 8 8v21a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2z"/><path d="M19 11V8a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3"/><rect x="17" y="27" width="14" height="10" rx="2"/><path d="M17 31h14M12 22h24"/>',
    '<rect x="17" y="27" width="14" height="10" rx="2"/>')
obj('block',
    '<rect x="8" y="17" width="23" height="23" rx="2"/><path d="M8 17l8-8h23l-8 8M31 40l8-8V9M14.5 34l5-11.5 5 11.5M16.5 30h6"/>',
    '<path d="M31 17l8-8v23l-8 8z"/>')
obj('sparkle',
    '<path d="M24 8c1 10 6 15 16 16-10 1-15 6-16 16-1-10-6-15-16-16 10-1 15-6 16-16z"/>',
    '<path d="M24 8c1 10 6 15 16 16-10 1-15 6-16 16-1-10-6-15-16-16 10-1 15-6 16-16z"/>')
obj('star',
    '<path d="M24 5.5l5.2 10.6 11.8 1.7-8.5 8.3 2 11.7L24 32.3l-10.5 5.5 2-11.7L7 17.8l11.8-1.7z"/>',
    '<path d="M24 5.5l5.2 10.6 11.8 1.7-8.5 8.3 2 11.7L24 32.3l-10.5 5.5 2-11.7L7 17.8l11.8-1.7z"/>')
obj('heart',
    '<path d="M24 40S9 31.5 9 21a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 10.5-15 19-15 19z"/>',
    '<path d="M24 40S9 31.5 9 21a8 8 0 0 1 15-4z"/>')
obj('house',
    '<path d="M6 22 24 7l18 15M11 18v23h26V18"/><path d="M24 36s-6-3.4-6-7.5a3 3 0 0 1 6-1.5 3 3 0 0 1 6 1.5c0 4.1-6 7.5-6 7.5z"/>',
    '<path d="M11 18 24 7l13 11z"/>')
obj('school',
    '<path d="M4 42h40M7 42V22h34v20M4 23 24 12l20 11M24 12V3l7 2.5-7 2.5M20 42v-9h8v9M11 27h5v5h-5zM32 27h5v5h-5z"/><circle cx="24" cy="23" r="3"/>',
    '<path d="M20 33h8v9h-8zM11 27h5v5h-5zM32 27h5v5h-5z"/>')
obj('tree',
    '<circle cx="24" cy="18" r="12"/><path d="M24 30v12M24 35l-5-4M24 32l4-3M15 42h18M19 15a5 5 0 0 1 5-4"/>',
    '<path d="M24 6a12 12 0 0 1 0 24z"/>')
obj('trophy',
    '<path d="M15 7h18v11a9 9 0 0 1-18 0zM15 10h-4a5 5 0 0 0 5 8M33 10h4a5 5 0 0 1-5 8M24 27v7M18 34h12v7H18zM15 41h18"/>',
    '<path d="M15 7h18v11a9 9 0 0 1-18 0z"/>')
obj('newspaper',
    '<path d="M6 9h29v27a4 4 0 0 0 4 4H10a4 4 0 0 1-4-4zM35 16h7v20a3.5 3.5 0 0 1-7 0M11 15h19M11 21h8M11 27h8M11 33h19"/><rect x="22" y="21" width="8" height="8" rx="1"/>',
    '<rect x="22" y="21" width="8" height="8" rx="1"/>')
obj('megaphone',
    '<path d="M7 20v8h6l18 9V11l-18 9zM13 28l3 10h5l-3-9.5M37 18c2 1.8 2 10.2 0 12M41 14c4 3.5 4 16.5 0 20"/>',
    '<path d="M13 20l18-9v26l-18-9z"/>')
obj('bulb',
    '<path d="M18 31a12 12 0 1 1 12 0v4H18zM19 39h10M21 43h6M24 31v-7l-3-3M24 24l3-3"/>',
    '<path d="M18 31a12 12 0 0 1 6-22v26h-6z"/>')
obj('atom',
    '<ellipse cx="24" cy="24" rx="19" ry="7.5"/><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(60 24 24)"/><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(120 24 24)"/><circle cx="24" cy="24" r="2.5"/>',
    '<circle cx="24" cy="24" r="6"/>')
obj('leaf',
    '<path d="M8 40C8 20 20 8 41 8c0 20-12 32-33 32zM8 40l22-22M18 30h7M23 25v-7"/>',
    '<path d="M8 40C8 20 20 8 41 8z"/>')
obj('sun',
    '<circle cx="24" cy="24" r="8"/><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5"/>',
    '<circle cx="24" cy="24" r="8"/>')
obj('cap',
    '<path d="M3 19 24 10l21 9-21 9zM11 22.5v9c0 3.5 6 6.5 13 6.5s13-3 13-6.5v-9M45 19v11"/><circle cx="45" cy="32" r="2"/>',
    '<path d="M3 19 24 10l21 9-21 9z"/>')
obj('magnifier',
    '<circle cx="20" cy="20" r="12"/><path d="M29 29l12 12M14 17a7 7 0 0 1 6-4"/>',
    '<circle cx="20" cy="20" r="12"/>')
obj('chat',
    '<path d="M6 10a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H17l-8 6v-6H10a4 4 0 0 1-4-4z"/><path d="M14 14h14M14 20h9"/>',
    '<path d="M6 10a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H17l-8 6v-6H10a4 4 0 0 1-4-4z"/>')
obj('timetable',
    '<rect x="4" y="8" width="40" height="32" rx="3"/><path d="M4 16h40M14 16v24M24 16v24M34 16v24M4 24h40M4 32h40"/>',
    '<path d="M14 24h10v8H14zM34 16h10v8H34z"/>')
obj('flask',
    '<path d="M19 5h10M20 5v12L9 37a4 4 0 0 0 3.5 6h23a4 4 0 0 0 3.5-6L28 17V5M13.5 30h21"/><circle cx="21" cy="36" r="1.5"/><circle cx="28" cy="34" r="1"/>',
    '<path d="M13.5 30h21L39 37a4 4 0 0 1-3.5 6h-23A4 4 0 0 1 9 37z"/>')

# visual centre and size of each object on its 48 grid (measured with getBBox on the stroke geometry);
# used to rotate objects about their real middle and to centre the main object in a card circle
BB = {
    'book_open': (24, 25.2, 38, 29.7),
    'books': (24, 26.5, 38, 27),
    'pencil': (24, 24, 36, 8),
    'ruler': (24, 24, 42, 14),
    'setsquare': (24, 24, 34, 34),
    'calculator': (24, 24, 28, 40),
    'clock': (24, 24, 36, 36),
    'bell': (24, 25.8, 40.3, 34.5),
    'calendar': (24, 23.5, 38, 37),
    'apple': (24, 21.7, 26, 28.3),
    'carton': (24, 22.5, 22, 39),
    'cookie': (24, 24, 30, 30),
    'globe': (24, 25.5, 31, 35),
    'microscope': (24, 24, 30, 38),
    'palette': (24, 22, 38, 32),
    'notes': (23.5, 23.8, 29, 31.5),
    'ball': (24, 24, 32, 32),
    'plane': (24, 24, 38, 32),
    'envelope': (24, 25, 38, 26),
    'phone': (24.5, 23.5, 35, 35),
    'pin': (24, 25.3, 26, 35.5),
    'folder': (24, 25, 38, 30),
    'doc': (24, 24, 26, 38),
    'clip': (24, 23.5, 12, 31),
    'backpack': (24, 24, 24, 36),
    'block': (23.5, 24.5, 31, 31),
    'sparkle': (24, 24, 32, 32),
    'star': (24, 21.7, 34, 32.3),
    'heart': (24, 26.4, 30, 27.1),
    'house': (24, 24, 36, 34),
    'school': (24, 22.5, 40, 39),
    'tree': (24, 24, 24, 36),
    'trophy': (24, 24, 28.2, 34),
    'newspaper': (24, 24.5, 36, 31),
    'megaphone': (25.5, 24.5, 37, 27),
    'bulb': (24, 25.8, 24, 34.4),
    'atom': (24, 24, 38, 40.4),
    'leaf': (24.5, 24, 33, 32),
    'sun': (24, 24, 36, 36),
    'cap': (25, 24, 44, 28),
    'magnifier': (24.5, 24.5, 33, 33),
    'chat': (21, 20, 30, 28),
    'timetable': (24, 24, 40, 32),
    'flask': (24, 24, 31.1, 38),
}

# small decorations (scene units, not scaled)
def dot(x, y, r=2.2):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#000" stroke="none"/>'
def plus(x, y, s=4):
    return f'<path d="M{x-s} {y}h{2*s}M{x} {y-s}v{2*s}"/>'
def ring(x, y, r=4):
    return f'<circle cx="{x}" cy="{y}" r="{r}"/>'
def squiggle(x, y, w=26):
    seg = w/4
    return f'<path d="M{x} {y}q{seg/2} -5 {seg} 0t{seg} 0t{seg} 0t{seg} 0"/>'
def sparkle_s(x, y, r=9):
    return f'<path d="M{x} {y-r}c.6 {r*.6} {r*.4} {r-.6} {r} {r}c-{r*.6} .6-{r-.6} {r*.4}-{r} {r}c-.6-{r*.6}-{r*.4}-{r-.6}-{r}-{r}c{r*.6}-.6 {r-.6}-{r*.4} {r}-{r}z"/>'
def blob(x, y, r):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#000" fill-opacity="{TONE*0.55:.3f}" stroke="none"/>'

def place(name, x, y, size, rot=0, sw=2.0):
    s = size / 48
    strokes, tone = O[name]
    w = sw / s
    cx, cy = BB[name][0] * s, BB[name][1] * s
    t = f'translate({x:.1f} {y:.1f}) rotate({rot} {cx:.1f} {cy:.1f}) scale({s:.4f})'
    out = f'<g transform="{t}">'
    if tone:
        out += f'<g fill="#000" fill-opacity="{TONE}" stroke="none">{tone}</g>'
    out += f'<g fill="none" stroke="#000" stroke-width="{w:.3f}" stroke-linecap="round" stroke-linejoin="round">{strokes}</g></g>'
    return out


# ---------------------------------------------------------------- "draw" copies (assets/illus/draw/*.svg)
# Same picture, but it draws itself once: every line runs from start to end (stroke-dashoffset with pathLength=1),
# one after another in quick succession, then the soft fills fade in. The site swaps a drawing to its draw copy when it
# scrolls into view, so it plays once per page load. Animations inside an SVG used as a CSS mask run in all browsers.
import xml.etree.ElementTree as ET
ET.register_namespace('', 'http://www.w3.org/2000/svg')
NS = '{http://www.w3.org/2000/svg}'
EASE = 'cubic-bezier(0.45,0,0.55,1)'
def animate(svg):
    root = ET.fromstring(svg)
    strokes, fills = [], []
    def walk(el, stroked):
        st = el.get('stroke')
        if st is not None: stroked = st != 'none'
        tag = el.tag.replace(NS, '')
        if tag in ('path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon'):
            (strokes if stroked else fills).append(el)
        for c in el: walk(c, stroked)
    walk(root, False)
    n = len(strokes)
    step = min(0.06, 0.9 / max(n, 1))
    for i, el in enumerate(strokes):
        el.set('pathLength', '1'); el.set('class', 'd'); el.set('style', f'animation-delay:{0.1 + i * step:.2f}s')
    end = 0.1 + n * step + 0.5
    for el in fills:
        big = el.tag.endswith('circle') and float(el.get('r', 0)) > 20  # the soft circle behind the art comes first
        el.set('class', 'f'); el.set('style', f'animation-delay:{0 if big else end:.2f}s')
    style = ET.Element(NS + 'style')
    style.text = (f'.d{{stroke-dasharray:1 1.02;stroke-dashoffset:1.01;animation:d 1.1s {EASE} both}}'
                  f'.f{{opacity:0;animation:f .7s {EASE} both}}'
                  '@keyframes d{to{stroke-dashoffset:0}}@keyframes f{to{opacity:1}}')
    root.insert(0, style)
    return ET.tostring(root, encoding='unicode')
def save(fname, svg):
    open(os.path.join(OUT, fname + '.svg'), 'w').write(svg)
    os.makedirs(os.path.join(OUT, 'draw'), exist_ok=True)
    open(os.path.join(OUT, 'draw', fname + '.svg'), 'w').write(animate(svg))

def scene(fname, vb, items, deco=(), sw=2.0):
    W, H = vb
    items = [(n, min(x, W - s - 3), max(min(y, H - s + 2), -2), s, *r) for (n, x, y, s, *r) in items]
    body = ''.join(place(*it[:5], sw=sw) if len(it) >= 5 else place(*it, sw=sw) for it in items)
    d = ''.join(deco)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
           f'<g fill="none" stroke="#000" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{d}</g>{body}</svg>')
    save(fname, svg)

# ---------------------------------------------------------------- card banners (200 x 120, art sits on the right, may bleed off)
B = (200, 120)
BLOB = (144, 64, 42)
def centred(name, rot, extent=56):
    # the card's main object sits exactly in the middle of the soft circle, all at the same visual size
    cx, cy, w, h = BB[name]
    size = extent * 48 / max(w, h)
    s = size / 48
    return (name, BLOB[0] - cx * s, BLOB[1] - cy * s, round(size, 1), rot)
def banner(fname, items, extra=()):
    items = [centred(items[0][0], items[0][4])] + items[1:]
    deco = [blob(*BLOB)] + list(extra)
    scene(fname, B, items, deco, sw=2.0)
banner('raspored', [('timetable', 98, 50, 70, -8), ('clock', 152, 2, 44, 0)], [plus(186, 70, 4), sparkle_s(176, 100)])
banner('zvono', [('bell', 102, 26, 80, -12), ('notes', 160, 2, 36, 10)], [plus(186, 70, 4)])
banner('kalendar', [('calendar', 100, 38, 76, -6), ('sun', 158, 0, 40, 0)], [plus(188, 72, 4), sparkle_s(180, 102)])
banner('upis', [('backpack', 100, 28, 80, -8), ('block', 160, 2, 36, 8)], [plus(188, 74, 4), sparkle_s(182, 104)])
banner('uzina', [('apple', 100, 36, 72, -8), ('carton', 158, 4, 40, 8)], [plus(188, 72, 4), sparkle_s(180, 102)])
banner('dokumenta', [('folder', 98, 46, 74, -5), ('doc', 152, 0, 44, 12)], [plus(188, 74, 4), sparkle_s(184, 104)])
banner('projekti', [('globe', 98, 32, 76, -6), ('plane', 156, 2, 40, 10)], [sparkle_s(182, 96, 12), plus(188, 66, 4)])
banner('kontakt', [('envelope', 98, 46, 72, -8), ('phone', 154, 2, 42, 6)], [plus(188, 74, 4), sparkle_s(182, 104)])
banner('vest', [('newspaper', 98, 36, 76, -6), ('megaphone', 154, 0, 42, -10)], [plus(188, 74, 4), sparkle_s(182, 104)])

# ---------------------------------------------------------------- page heads (360 x 200, art on the right)
P = (360, 200)
PC = (262, 100, 72)  # page circle: centre x, y, radius (fully inside the 360 x 200 box)
SLOT = {'tr': (298, 2, 56), 'br': (300, 130, 56), 'bl': (164, 128, 50), 'tl': (180, 14, 44)}
def page(fname, main, rot, sats, extra=()):
    # the main object sits exactly in the middle of the soft circle; the small ones sit round its edge
    cx, cy, w, h = BB[main]
    size = 92 * 48 / max(w, h); k = size / 48
    items = [(main, PC[0] - cx * k, PC[1] - cy * k, round(size, 1), rot)]
    for slot, (n, r) in sats.items():
        x, y, sz = SLOT[slot]
        items.append((n, x, y, sz, r))
    deco = [blob(*PC), dot(140, 50, 3), plus(146, 176, 6), ring(136, 120, 4.5), squiggle(112, 92, 34), plus(240, 186, 5)] + list(extra)
    scene(fname, P, items, deco, sw=2.2)
page('pg-nastava', 'books', -4, {'tr': ('calculator', 10), 'tl': ('setsquare', -8), 'br': ('atom', 0)})
page('pg-roditelji', 'house', -4, {'tr': ('heart', 10), 'br': ('backpack', 8), 'bl': ('chat', -6)})
page('pg-o-skoli', 'school', 0, {'tr': ('sun', 0), 'br': ('tree', 0), 'tl': ('cap', -10)})
page('pg-skolski-zivot', 'palette', -8, {'tr': ('notes', 8), 'br': ('ball', 0), 'bl': ('microscope', -6), 'tl': ('star', 12)})
page('pg-dokumenta', 'folder', -4, {'tr': ('doc', 10), 'br': ('magnifier', 0), 'tl': ('clip', -20)})
page('pg-kontakt', 'envelope', -6, {'tr': ('phone', 8), 'br': ('pin', 6), 'bl': ('chat', -8)})
page('pg-vesti', 'newspaper', -5, {'tr': ('megaphone', -10), 'br': ('bulb', 8), 'bl': ('pencil', -30)})
page('pg-dogadjanja', 'trophy', -4, {'tr': ('star', 12), 'br': ('ball', 0), 'bl': ('sparkle', 0), 'tl': ('notes', -8)})
page('pg-default', 'cap', -6, {'tr': ('sparkle', 0), 'br': ('books', 4), 'bl': ('pencil', -30)})

# ---------------------------------------------------------------- news without photo (160 x 100, centred)
scene('vest-mala', (160, 100), [('newspaper', 44, 14, 70, -6), ('pencil', 98, 54, 44, -40), ('sparkle', 104, 6, 28, 0)],
      [blob(80, 50, 38), dot(28, 26), plus(136, 80), ring(26, 80, 3.5)])
print('ok', len(os.listdir(OUT)))

# ---------------------------------------------------------------- single objects for the quiet background accents (48 x 48)
for n in ['book_open', 'pencil', 'ruler', 'setsquare', 'calculator', 'clock', 'globe', 'palette', 'notes', 'ball',
          'plane', 'apple', 'atom', 'sparkle', 'star', 'bulb', 'leaf', 'flask', 'cap', 'microscope']:
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 52 52">{place(n, 0, 0, 48, 0, sw=2.0)}</svg>'
    save('o-' + n.replace('_', '-'), svg)
print('objects ok')
