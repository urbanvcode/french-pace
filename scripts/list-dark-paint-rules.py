# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import re, sys
path = sys.argv[1]
src = open(path, encoding='utf8').read()
# Walk top-level and @media blocks; record rules with a dark selector that paint a fill.
GENERIC = re.compile(r'(^|[\s>+~(])(p|b|small|span|input|button|td|th|tr|select|textarea|label|strong|li|article|section|div)(?=$|[\s:.\[,)>+~])')
CLASSY = re.compile(r'[\w-]+-(item|card|panel)\b')
PAINT = re.compile(r'(^|;|\s)(background(-color|-image)?|box-shadow)\s*:', re.I)

def lineno(i):
    return src.count('\n', 0, i) + 1

out = []
def scan(start, end):
    i = start
    while i < end:
        j = src.find('{', i, end)
        if j < 0:
            break
        sel = src[i:j].strip()
        depth, k = 1, j + 1
        while depth and k < end:
            if src[k] == '{': depth += 1
            elif src[k] == '}': depth -= 1
            k += 1
        body = src[j + 1:k - 1]
        if sel.startswith('@media') or sel.startswith('@supports') or sel.startswith('@layer'):
            scan(j + 1, k - 1)
        elif 'data-theme="dark"' in sel and PAINT.search(body):
            sel_clean = re.sub(r'/\*.*?\*/', '', sel, flags=re.S).strip()
            parts = [s.strip() for s in sel_clean.split(',')]
            hits = [s for s in parts if 'data-theme="dark"' in s and (GENERIC.search(s.split('"dark"]', 1)[-1]) or CLASSY.search(s))]
            if hits:
                colours = re.findall(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)', body)
                out.append((lineno(i + src[i:j].find(sel[:1]) if sel else i), len(parts), hits, colours, 'important' in body))
        i = k
scan(0, len(src))
total_sel = sum(len(h) for _, _, h, _, _ in out)
print(f'{len(out)} rules, {total_sel} dark selectors that paint generic elements or -item/-card/-panel classes')
for line, n, hits, colours, imp in out:
    lit = f' · literals: {", ".join(sorted(set(colours)))[:80]}' if colours else ''
    print(f'globals.css:{line} · {len(hits)}/{n} selectors{" · !important" if imp else ""}{lit} · e.g. {hits[0][:110]}')
