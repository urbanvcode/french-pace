"""Builds the FrenchPace logo family as clean SVG files, one folder per language.

Run:  python build-logos.py
Output: final/<language>/*.svg and final-preview.html

Add a language by adding one entry to LANGS. The lettering is outlined from
Inter SemiBold (SIL Open Font License), so the SVGs need no installed font.
"""
import base64
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).parent
FONT = Path(r"C:\Windows\Fonts\Inter-SemiBold.ttf")
SUFFIX = "Pace"  # the family name: FrenchPace, GermanPace, EnglishPace…
TRACKING = -0.05  # em; tight, confident spacing
INK, PAPER, DARK, SOFT = "#14161C", "#FBFAF7", "#111318", "#F5F5F2"

# stripes: flag colours on a light and on a dark background.
# ink_dots / soft_dots: the three dots on the ink bubble and on the pale bubble.
# word_dots: the three dots beside the word during the logo reveal.
LANGS = {
    "french": dict(
        name="French", dir="v", glow=["#2E5FE8", "#F0364A"],
        light=["#0B3AA8", "#DFE2EC", "#E3283B"], dark=["#2E5FE8", "#FFFFFF", "#F0364A"],
        ink_dots=["#6A92FF", "#FFFFFF", "#FF5A6A"], soft_dots=["#0B3AA8", INK, "#E3283B"],
        word_light=["#0B3AA8", INK, "#E3283B"], word_dark=["#6A92FF", "#FFFFFF", "#FF5A6A"]),
    "spanish": dict(
        name="Spanish", dir="h", glow=["#E8283F", "#FFC61E"],
        light=["#C8102E", "#F6B60A", "#C8102E"], dark=["#E8283F", "#FFC61E", "#E8283F"],
        ink_dots=["#FF5A6A", "#FFC233", "#FF5A6A"], soft_dots=["#C8102E", "#E9A400", "#C8102E"],
        word_light=["#C8102E", "#E9A400", "#C8102E"], word_dark=["#FF5A6A", "#FFC233", "#FF5A6A"]),
    "german": dict(
        name="German", dir="h", glow=["#E8283F", "#FFC61E"],
        light=[INK, "#D9141E", "#F2B800"], dark=["#565A64", "#E8283F", "#FFC61E"],
        ink_dots=["#9A9DA6", "#FF5A6A", "#FFC233"], soft_dots=[INK, "#D9141E", "#E0A800"],
        word_light=[INK, "#D9141E", "#E0A800"], word_dark=["#9A9DA6", "#FF5A6A", "#FFC933"]),
    "english": dict(
        name="English", dir="h", glow=["#3D5BC0", "#F0364A"],
        light=["#12235A", "#DFE2EC", "#C8102E"], dark=["#3D5BC0", "#FFFFFF", "#F0364A"],
        ink_dots=["#7F97E6", "#FFFFFF", "#FF5A6A"], soft_dots=["#12235A", INK, "#C8102E"],
        word_light=["#12235A", INK, "#C8102E"], word_dark=["#7F97E6", "#FFFFFF", "#FF5A6A"]),
}

# Shapes, on a 64 grid.
TILE, TILE_LIFTED = "#0B0C0F", "#22242B"
SQUIRCLE = "M16 2H48C56.5 2 62 7.5 62 16V48C62 56.5 56.5 62 48 62H16C7.5 62 2 56.5 2 48V16C2 7.5 7.5 2 16 2Z"
P_ON_TILE = "translate(6.08 8.24) scale(.72)"
P_SHAPE = "M12 26A20 20 0 0 1 32 6h8a20 20 0 0 1 0 40H28L12 60Z"
BUBBLE_DOTS = [(22, 26), (36, 26), (50, 26)]
DOT_R = 4.9


def stripes(colors, direction, x0, x1, ys):
    """Three bands. ys are the band edges for horizontal flags."""
    if direction == "v":
        w = (x1 - x0) / 3
        return "".join(
            f'<rect x="{x0 + i * w:g}" y="{ys[0]:g}" width="{w + (0.2 if i < 2 else 0):g}" '
            f'height="{ys[-1] - ys[0]:g}" fill="{c}"/>' for i, c in enumerate(colors))
    return "".join(
        f'<rect x="{x0:g}" y="{ys[i]:g}" width="{x1 - x0:g}" '
        f'height="{ys[i + 1] - ys[i] + (0.2 if i < 2 else 0):g}" fill="{c}"/>' for i, c in enumerate(colors))


def wrap(view, title, body, style=""):
    style = f"<style>{style}</style>" if style else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" role="img" '
            f'aria-label="{title}"><title>{title}</title>{style}{body}</svg>\n')


def speaking_stop(lang, mode, uid):
    """The P silhouette filled with the flag: the full stop in the logo."""
    ys = [4, 62] if lang["dir"] == "v" else [4, 20, 33, 62]
    return (f'<clipPath id="{uid}"><path d="{P_SHAPE}"/></clipPath>'
            f'<g clip-path="url(#{uid})">{stripes(lang[mode], lang["dir"], 10, 62, ys)}</g>')


def white_p(lang, animated=False):
    """The white P with the language's three dots."""
    out = f'<path fill="#FFFFFF" d="{P_SHAPE}"/>'
    for i, ((x, y), c) in enumerate(zip(BUBBLE_DOTS, lang["soft_dots"])):
        cls = f' class="d d{i}"' if animated else ""
        out += f'<circle{cls} cx="{x}" cy="{y}" r="{DOT_R}" fill="{c}"/>'
    return out


def tile_mark(mode, lang, animated=False):
    """The app identity: a black rounded tile with the white P."""
    if mode == "light":
        tile = f'<path fill="{TILE}" d="{SQUIRCLE}"/>'
    else:
        tile = (f'<path fill="{TILE_LIFTED}" d="{SQUIRCLE}"/>'
                f'<path fill="none" stroke="#FFFFFF" stroke-opacity=".16" stroke-width=".6" d="{SQUIRCLE}"/>')
    return f'{tile}<g transform="{P_ON_TILE}">{white_p(lang, animated)}</g>'


def favicon_body(lang, mode):
    """Redrawn on a 16 grid so the P and its dots stay clear at 16 pixels."""
    tile = TILE if mode == "light" else TILE_LIFTED
    out = (f'<path fill="{tile}" d="M3.75 0h8.5C14.6 0 16 1.4 16 3.75v8.5C16 14.6 14.6 16 12.25 16h-8.5C1.4 16 0 14.6 0 12.25v-8.5C0 1.4 1.4 0 3.75 0Z"/>'
           '<path fill="#FFFFFF" d="M2.5 6.75A3.75 3.75 0 0 1 6.25 3h3.5a3.75 3.75 0 0 1 0 7.5H5.5L2.5 13.5Z"/>')
    for x, c in zip((5, 8, 11), lang["soft_dots"]):
        out += f'<circle cx="{x}" cy="6.75" r="1.1" fill="{c}"/>'
    return out


def mix(hex_colour, other, amount):
    a = [int(hex_colour[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(other[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(x + (y - x) * amount):02X}" for x, y in zip(a, b))


def glass_icon(mode, lang, u):
    """Liquid glass: a glossy tile, flag light glowing through it, a translucent P
    with bright edges, and dots like small glass beads. Best at 48 pixels and above."""
    dark = mode == "dark"
    top, bottom = ("#2B2D35", "#07080B") if dark else ("#E6E9EF", "#A8ADBA")
    glow0, glow1 = lang["glow"]
    defs = (
        f'<linearGradient id="{u}t" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient>'
        f'<linearGradient id="{u}r" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="#fff" stop-opacity=".85"/>'
        f'<stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".4"/></linearGradient>'
        f'<linearGradient id="{u}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".97"/><stop offset="1" stop-color="#fff" stop-opacity=".68"/></linearGradient>'
        f'<linearGradient id="{u}e" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="#fff"/>'
        f'<stop offset=".55" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".7"/></linearGradient>'
        f'<filter id="{u}f8" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>'
        f'<filter id="{u}f4" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4"/></filter>'
        f'<filter id="{u}f1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.5"/></filter>'
        f'<filter id="{u}f0" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".4"/></filter>'
        f'<clipPath id="{u}ct"><path d="{SQUIRCLE}"/></clipPath><clipPath id="{u}cp"><path d="{P_SHAPE}"/></clipPath>')
    beads = ""
    for i, ((x, y), c) in enumerate(zip(BUBBLE_DOTS, lang["soft_dots"])):
        defs += (f'<radialGradient id="{u}d{i}" cx=".38" cy=".3" r=".8"><stop stop-color="{mix(c, "#FFFFFF", .42)}"/>'
                 f'<stop offset=".55" stop-color="{c}"/><stop offset="1" stop-color="{mix(c, "#000000", .35)}"/></radialGradient>')
        beads += (f'<circle cx="{x}" cy="{y + .9}" r="{DOT_R}" fill="#000" opacity=".28" filter="url(#{u}f0)"/>'
                  f'<circle cx="{x}" cy="{y}" r="{DOT_R}" fill="url(#{u}d{i})"/>'
                  f'<circle cx="{x}" cy="{y}" r="{DOT_R - .2}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".4"/>'
                  f'<ellipse cx="{x - 1.5}" cy="{y - 2}" rx="1.7" ry="1.05" fill="#fff" opacity=".85"/>')
    tile = (
        f'<path fill="url(#{u}t)" d="{SQUIRCLE}"/><g clip-path="url(#{u}ct)">'
        f'<circle cx="16" cy="47" r="17" fill="{glow0}" opacity="{.8 if dark else .6}" filter="url(#{u}f8)"/>'
        f'<circle cx="49" cy="19" r="15" fill="{glow1}" opacity="{.7 if dark else .5}" filter="url(#{u}f8)"/>'
        f'<ellipse cx="32" cy="1" rx="38" ry="16" fill="#fff" opacity="{.1 if dark else .5}" filter="url(#{u}f8)"/></g>'
        f'<path fill="none" stroke="url(#{u}r)" stroke-width=".7" d="{SQUIRCLE}"/>')
    glass = (
        f'<g transform="{P_ON_TILE}">'
        f'<path fill="#000" opacity="{.5 if dark else .28}" transform="translate(0 2.4)" filter="url(#{u}f1)" d="{P_SHAPE}"/>'
        f'<path fill="url(#{u}b)" d="{P_SHAPE}"/><g clip-path="url(#{u}cp)">'
        f'<circle cx="14" cy="54" r="13" fill="{glow0}" opacity=".42" filter="url(#{u}f4)"/>'
        f'<circle cx="58" cy="42" r="11" fill="{glow1}" opacity=".36" filter="url(#{u}f4)"/>'
        f'<ellipse cx="36" cy="3" rx="30" ry="9" fill="#fff" opacity=".7" filter="url(#{u}f1)"/>'
        f'<path fill="none" stroke="#fff" stroke-width="1.8" opacity=".9" filter="url(#{u}f0)" d="{P_SHAPE}"/></g>'
        f'<path fill="none" stroke="url(#{u}e)" stroke-width=".6" d="{P_SHAPE}"/>{beads}</g>')
    return f"<defs>{defs}</defs>{tile}{glass}"


# Lettering -------------------------------------------------------------------

class Lettering:
    def __init__(self):
        self.font = TTFont(FONT)
        self.glyphs = self.font.getGlyphSet()
        self.cmap = self.font.getBestCmap()
        self.upem = self.font["head"].unitsPerEm
        self.kern = self._pair_kerning()

    def _pair_kerning(self):
        """Reads GPOS pair kerning so letter pairs like 'Pr' sit correctly."""
        gpos = self.font["GPOS"].table
        indices = {i for f in gpos.FeatureList.FeatureRecord if f.FeatureTag == "kern"
                   for i in f.Feature.LookupListIndex}
        subtables = []
        for i in sorted(indices):
            for st in gpos.LookupList.Lookup[i].SubTable:
                st = getattr(st, "ExtSubTable", st)
                if st.LookupType == 2:
                    subtables.append(st)
        return subtables

    def pair(self, left, right):
        for st in self.kern:
            if left not in st.Coverage.glyphs:
                continue
            if st.Format == 1:
                ps = st.PairSet[st.Coverage.glyphs.index(left)]
                for rec in ps.PairValueRecord:
                    if rec.SecondGlyph == right:
                        return (rec.Value1.XAdvance if rec.Value1 else 0) or 0
            else:
                c1 = st.ClassDef1.classDefs.get(left, 0)
                c2 = st.ClassDef2.classDefs.get(right, 0)
                v = st.Class1Record[c1].Class2Record[c2].Value1
                value = (v.XAdvance if v else 0) or 0
                if value:
                    return value
        return 0

    def letters(self, text):
        """Each glyph as its own path, with its centre and top, for letter-by-letter motion."""
        s = 100 / self.upem
        names = [self.cmap[ord(c)] for c in text]
        out, x = [], 0
        for i, name in enumerate(names):
            pen = SVGPathPen(self.glyphs, ntos=lambda v: f"{round(v, 2):g}")
            bounds = BoundsPen(self.glyphs)
            matrix = (s, 0, 0, -s, x * s, 0)
            self.glyphs[name].draw(TransformPen(pen, matrix))
            self.glyphs[name].draw(TransformPen(bounds, matrix))
            x0, y0, x1, _ = bounds.bounds
            out.append(dict(d=pen.getCommands(), top=y0, cx=(x0 + x1) / 2))
            x += self.glyphs[name].width
            if i + 1 < len(names):
                x += self.pair(name, names[i + 1]) + TRACKING * self.upem
        return out

    def word(self, text):
        """Returns (path data, width, top, bottom) on a 100-unit em, baseline at y=0."""
        s = 100 / self.upem
        pen = SVGPathPen(self.glyphs, ntos=lambda v: f"{round(v, 2):g}")
        bounds = BoundsPen(self.glyphs)
        x = 0
        names = [self.cmap[ord(c)] for c in text]
        for i, name in enumerate(names):
            matrix = (s, 0, 0, -s, x * s, 0)
            self.glyphs[name].draw(TransformPen(pen, matrix))
            self.glyphs[name].draw(TransformPen(bounds, matrix))
            x += self.glyphs[name].width
            if i + 1 < len(names):
                x += self.pair(name, names[i + 1]) + TRACKING * self.upem
        x0, y0, x1, y1 = bounds.bounds
        return pen.getCommands(), x1, y0, y1


# Layout: the P-shaped stop sits at the end of the word with its tail on the baseline.
STOP_H = 37.0
STOP_K = STOP_H / 54
STOP_GAP = 6.0


def logo_parts(lettering, lang, mode, uid):
    d, width, top, bottom = lettering.word(lang["name"] + SUFFIX)
    # The frame always leaves room for a descender (the depth of « p »), so every word, with a
    # descender or not, shows its letters at the same size for the same logo height.
    bottom = max(bottom, lettering.word("p")[3])
    text = INK if mode == "light" else SOFT
    sx = width + STOP_GAP - 12 * STOP_K
    sy = -60 * STOP_K
    stop = f'<g transform="translate({sx:.2f} {sy:.2f}) scale({STOP_K:.4f})">{speaking_stop(lang, mode, uid)}</g>'
    stop_right = sx + 60 * STOP_K
    stop_cx = sx + 36 * STOP_K
    stop_cy = sy + 26 * STOP_K
    return dict(d=d, text=text, stop=stop, right=stop_right, top=top, bottom=bottom,
                cx=stop_cx, cy=stop_cy, sx=sx, sy=sy)


def initial_svg(lettering, lang, mode, uid):
    """The word's first letter and the flag stop, square, for one small round place."""
    first = lettering.letters(lang["name"])[0]
    text = INK if mode == "light" else SOFT
    sx = first["cx"] * 2 + 1 - 12 * STOP_K
    sy = -60 * STOP_K
    right = sx + 60 * STOP_K
    top = min(first["top"], sy + 4 * STOP_K)
    side = max(right, -top) + 4
    x0 = (right - side) / 2
    y0 = top - (side + top) / 2
    stop = f'<g transform="translate({sx:.2f} {sy:.2f}) scale({STOP_K:.4f})">{speaking_stop(lang, mode, uid)}</g>'
    view = f"{x0:.2f} {y0:.2f} {side:.2f} {side:.2f}"
    return wrap(view, f"{lang['name']}{SUFFIX}", f'<path fill="{text}" d="{first["d"]}"/>{stop}')


def logo_svg(lettering, lang, mode, uid):
    p = logo_parts(lettering, lang, mode, uid)
    view = f"0 {p['top']:.2f} {p['right']:.2f} {p['bottom'] - p['top']:.2f}"
    title = f"{lang['name']}{SUFFIX}"
    return wrap(view, title, f'<path fill="{p["text"]}" d="{p["d"]}"/>{p["stop"]}')


TYPING_CSS = (
    ".d{transform-box:fill-box;transform-origin:center;animation:t 1.4s ease-in-out infinite}"
    ".d1{animation-delay:.16s}.d2{animation-delay:.32s}"
    "@keyframes t{0%,50%,100%{transform:none}25%{transform:translateY(-5px)}}"
    "@media (prefers-reduced-motion:reduce){.d{animation:none}}")

# The logo reveal: the word waits as a ghost, a dot hops along it and wakes each letter,
# changes through the flag's colours, then makes a last leap and bursts into the stop.
HOP = .234      # seconds per letter, so longer names keep the same rhythm
START = .48     # when the dot first lands
DOT = 9         # dot radius
GHOST = .14     # how faint the waiting letters are
FALL = "animation-timing-function:cubic-bezier(.5,0,.9,.5)"
RISE = "animation-timing-function:cubic-bezier(.1,.5,.5,1)"


def reveal_svg(lettering, lang, mode, uid, loop=False):
    p = logo_parts(lettering, lang, mode, uid)
    ls = lettering.letters(lang["name"] + SUFFIX)
    dots = lang["word_light"] if mode == "light" else lang["word_dark"]
    t_last = START + (len(ls) - 1) * HOP
    t_stop = t_last + HOP * 1.6
    settled = t_stop + .36
    dur = max(6, settled + 2.4) if loop else settled
    hold, fade = dur * .92, dur * .98

    def pc(t):
        return f"{round(t / dur * 100, 2):g}%"

    # After the action: a loop holds, fades back to the start and repeats; play-once just stays.
    def end_of(state, faded):
        if loop:
            return f"{pc(hold)}{{{state}}}{pc(fade)},100%{{{faded}}}"
        return f"100%{{{state}}}"

    css = ".lt{transform-box:fill-box;transform-origin:50% 100%}"
    timing = f"{dur:.2f}s {'infinite' if loop else '1'} both"
    body = ""
    first_y = ls[0]["top"] - DOT
    xk = [f"0%,{pc(START)}{{transform:translateX({ls[0]['cx']:.2f}px)}}"]
    yk = [f"0%,{pc(START - .3)}{{transform:translateY({first_y - 28:.2f}px) scale(0);opacity:1;animation-timing-function:ease-out}}"
          f"{pc(START - .18)}{{transform:translateY({first_y - 28:.2f}px) scale(1);{FALL}}}"
          f"{pc(START)}{{transform:translateY({first_y:.2f}px) scale(1.2,.76);{RISE}}}"]
    for i, l in enumerate(ls):
        t = START + i * HOP
        settle = "opacity:1;transform:none"
        css += (f"@keyframes l{i}{{0%,{pc(t)}{{opacity:{GHOST};transform:none}}"
                f"{pc(t + .01)}{{opacity:1;transform:translateY(5px) scale(1.05,.92)}}"
                f"{pc(t + .1)}{{opacity:1;transform:translateY(-7px) scale(.98,1.04)}}"
                f"{pc(t + .2)}{{{settle}}}{end_of(settle, f'opacity:{GHOST};transform:none')}}}"
                f".l{i}{{animation:l{i} {timing}}}")
        body += f'<path class="lt l{i}" fill="{p["text"]}" d="{l["d"]}"/>'
        if i:
            land = l["top"] - DOT
            peak = min(ls[i - 1]["top"] - DOT, land) - 16
            xk.append(f"{pc(t)}{{transform:translateX({l['cx']:.2f}px)}}")
            yk.append(f"{pc(t - HOP / 2)}{{transform:translateY({peak:.2f}px);{FALL}}}"
                      f"{pc(t)}{{transform:translateY({land:.2f}px) scale(1.2,.76);{RISE}}}")
    xk.append(f"{pc(t_stop)},100%{{transform:translateX({p['cx']:.2f}px)}}")
    yk.append(f"{pc(t_last + HOP * .8)}{{transform:translateY({ls[-1]['top'] - DOT - 26:.2f}px);{FALL}}}"
              f"{pc(t_stop)}{{transform:translateY({p['cy']:.2f}px) scale(1);opacity:1}}"
              f"{pc(t_stop + .01)},100%{{transform:translateY({p['cy']:.2f}px) scale(0);opacity:0}}")
    third = (t_last - START) / 3
    colours = (f"0%,{pc(START + third * .9)}{{fill:{dots[0]}}}"
               f"{pc(START + third * 1.2)},{pc(START + third * 1.9)}{{fill:{dots[1]}}}"
               f"{pc(START + third * 2.2)},100%{{fill:{dots[2]}}}")
    css += (f".bx{{animation:bx {timing};animation-timing-function:linear}}@keyframes bx{{{''.join(xk)}}}"
            f".by{{opacity:0;transform-box:fill-box;transform-origin:50% 100%;animation:by {timing}}}@keyframes by{{{''.join(yk)}}}"
            f".bc{{animation:bc {timing};animation-timing-function:linear}}@keyframes bc{{{colours}}}"
            f".s{{transform-box:fill-box;transform-origin:0 100%;animation:s {timing}}}"
            f"@keyframes s{{0%,{pc(t_stop)}{{transform:scale(.25);opacity:0}}{pc(t_stop + .01)}{{transform:scale(.25);opacity:1}}"
            f"{pc(t_stop + .18)}{{transform:scale(1.18);opacity:1}}{pc(settled)}{{transform:none;opacity:1}}"
            f"{end_of('transform:none;opacity:1', 'transform:none;opacity:0')}}}"
            "@media (prefers-reduced-motion:reduce){*{animation:none!important}.bx{display:none}}")
    ball = f'<g class="bx"><g class="by"><circle class="bc" r="{DOT}" fill="{dots[0]}"/></g></g>'
    view = f"-4 -122 {p['right'] + 8:.2f} 146"
    return wrap(view, f"{lang['name']}{SUFFIX}", f'{body}<g class="s">{p["stop"]}</g>{ball}', css)


def favicon_auto(lang):
    """One file that follows the browser's light or dark setting."""
    light = favicon_body(lang, "light")
    dark = favicon_body(lang, "dark")
    css = (".k{display:none}@media (prefers-color-scheme:dark){.g{display:none}.k{display:inline}}")
    return wrap("0 0 16 16", f"{lang['name']}{SUFFIX}", f'<g class="g">{light}</g><g class="k">{dark}</g>', css)


def build(lettering, key, lang):
    u = f"fp-{key[:2]}"
    title = f"{lang['name']}{SUFFIX}"
    files = {}
    for mode in ("light", "dark"):
        m = mode[0]
        tile = TILE if mode == "light" else TILE_LIFTED
        files[f"app-mark-{mode}.svg"] = wrap("1.5 1.5 61 61", title, tile_mark(mode, lang))
        files[f"app-icon-{mode}.svg"] = wrap(
            "0 0 64 64", title,
            f'<rect width="64" height="64" fill="{tile}"/>'
            f'<g transform="translate(5.36 7.58) scale(.74)">{white_p(lang)}</g>')
        files[f"app-mark-glass-{mode}.svg"] = wrap("0 0 64 64", title, glass_icon(mode, lang, f"{u}-gl{m}"))
        files[f"favicon-{mode}.svg"] = wrap("0 0 16 16", title, favicon_body(lang, mode))
        files[f"logo-{mode}.svg"] = logo_svg(lettering, lang, mode, f"{u}-lg{m}")
        files[f"initial-{mode}.svg"] = initial_svg(lettering, lang, mode, f"{u}-in{m}")
        files[f"logo-reveal-{mode}.svg"] = reveal_svg(lettering, lang, mode, f"{u}-rv{m}")
        files[f"logo-reveal-loop-{mode}.svg"] = reveal_svg(lettering, lang, mode, f"{u}-rl{m}", loop=True)
        files[f"typing-loader-{mode}.svg"] = wrap(
            "1.5 1.5 61 61", f"{title} is loading", tile_mark(mode, lang, animated=True), TYPING_CSS)
    files["favicon.svg"] = favicon_auto(lang)
    folder = HERE / "final" / key
    folder.mkdir(parents=True, exist_ok=True)
    for name, text in files.items():
        (folder / name).write_text(text, encoding="utf-8")
    return files


def uri(svg):
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()


def preview(all_files):
    fr = all_files["french"]
    img = lambda f, h, cls="": f'<img class="{cls}" src="{uri(f)}" style="height:{h}px" alt="">'
    def pair(name, h, cls=""):
        return (f'<div class="t l">{img(fr[name + "-light.svg"], h, cls)}</div>'
                f'<div class="t k">{img(fr[name + "-dark.svg"], h, cls)}</div>')
    def sizes(name, hs):
        return (f'<div class="t l row">{"".join(img(fr[name + "-light.svg"], h) for h in hs)}</div>'
                f'<div class="t k row">{"".join(img(fr[name + "-dark.svg"], h) for h in hs)}</div>')
    def glass_on(bg, mode):
        return f'<div class="t" style="background:{bg}">{img(fr["app-mark-glass-" + mode + ".svg"], 150)}</div>'
    langs = "".join(
        f'<div class="t l col">{img(f["app-mark-light.svg"], 56)}{img(f["app-mark-glass-dark.svg"], 72)}{img(f["logo-reveal-loop-light.svg"], 46)}</div>'
        for f in all_files.values())
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>FrenchPace Logo System</title>
<style>
:root{{--line:#E4E2DC;--muted:#6B6E76}}*{{box-sizing:border-box}}
body{{margin:0;background:#F2F1EC;color:#14161C;font:16px/1.45 Segoe UI,-apple-system,sans-serif;padding:28px 16px 56px}}
main{{max-width:1040px;margin:0 auto;display:grid;gap:22px}}
section{{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px;display:grid;gap:12px}}
h2{{font-size:20px;font-weight:600;margin:0}}p{{margin:0;color:var(--muted);font-size:15px;max-width:780px}}
.g{{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px}}
.g4{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}}
.t{{border-radius:12px;display:flex;align-items:center;justify-content:center;padding:28px 14px;min-height:96px;min-width:0}}
.t img{{max-width:100%;display:block}}.l{{background:#FBFAF7;border:1px solid var(--line)}}.k{{background:#111318}}
.row{{gap:22px;flex-wrap:wrap;justify-content:space-around}}.col{{flex-direction:column;gap:16px}}
</style></head><body><main>
<section><h2>App identity: black tile, white P</h2><p>The standard version. app-icon is the full square for phone and desktop icons, which the system rounds for you. app-mark is the rounded tile for use on pages.</p>
<div class="g">{pair("app-mark", 170)}</div><div class="g">{sizes("app-mark", [96, 64, 40, 28])}</div></section>
<section><h2>Liquid glass version</h2><p>Black glass and silver glass, with flag light glowing through. Use it large, at 48 pixels and above; use the standard tile below that.</p>
<div class="g">{pair("app-mark-glass", 210)}</div><div class="g">{sizes("app-mark-glass", [96, 64, 48, 32])}</div>
<div class="g">{glass_on("linear-gradient(135deg,#F4B9A7,#F7E3B5 45%,#A9C9F2)", "dark")}{glass_on("linear-gradient(135deg,#1B2A4E,#5B2A58 55%,#C4553F)", "light")}</div></section>
<section><h2>Favicon: redrawn for 16 pixels</h2><p>Shown at 64, 32, 24 and 16 pixels, redrawn so the P and its dots stay clear at 16.</p>
<div class="g">{sizes("favicon", [64, 32, 24, 16])}</div></section>
<section><h2>The logo: the word and the P-shaped stop</h2><p>The full stop is the same P, filled with the flag. Its tail rests on the baseline.</p>
<div class="g">{pair("logo", 62)}</div><div class="g">{sizes("logo", [34, 22, 15])}</div></section>
<section><h2>Animation: logo reveal, follow the bouncing dot</h2><p>The word waits as a ghost. A dot hops along it and wakes each letter, changes through the flag colours, then leaps and bursts into the P-shaped stop. Shown here on a loop; the logo-reveal files play once and stay on the logo.</p>
<div class="g">{pair("logo-reveal-loop", 112)}</div></section>
<section><h2>Animation: typing loader</h2><p>The app tile itself, with its dots bouncing. It runs for as long as something is loading.</p>
<div class="g">{pair("typing-loader", 110)}</div><div class="g">{sizes("typing-loader", [72, 40, 24, 16])}</div></section>
<section><h2>Every language, from the same system</h2><p>French, Spanish, German and English: the tile and P stay the same, and only the dots, the glass glow, the bouncing dot and the stop change. Adding another language takes one entry in the build script.</p>
<div class="g4">{langs}</div></section>
</main></body></html>"""


def main():
    lettering = Lettering()
    all_files = {k: build(lettering, k, v) for k, v in LANGS.items()}
    (HERE / "final-preview.html").write_text(preview(all_files), encoding="utf-8")
    total = sum(len(v) for v in all_files.values())
    print(f"{total} files in {len(all_files)} languages")
    print("font:", lettering.font["name"].getDebugName(4))


if __name__ == "__main__":
    main()
