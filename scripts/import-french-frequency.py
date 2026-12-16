# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Build the local frequency index from linguafolks' CC BY-SA 4.0 PDF.

Source: https://www.linguafolks.com/articles/most-common-words/fr/5000
Lexique 3.83 supplies grammatical categories. Pronunciation is not included in the app index.
"""
import json
import re
import csv
import unicodedata
from pathlib import Path
from pypdf import PdfReader

root = Path(__file__).resolve().parents[1]
pages = PdfReader(root / 'data/french-frequency-source.pdf').pages
def normalize(word):
    decomposed = unicodedata.normalize('NFD', word.lower().replace('’', "'"))
    return ''.join(ch for ch in decomposed if unicodedata.category(ch) != 'Mn').strip()

pos_labels = {'VER': 'verbe', 'NOM': 'nom', 'ADJ': 'adjectif', 'ADV': 'adverbe', 'CON': 'connecteur', 'PRE': 'préposition', 'PRO': 'pronom', 'ART': 'déterminant', 'DET': 'déterminant', 'ONO': 'interjection'}
pos_order = ['verbe', 'adjectif', 'adverbe', 'connecteur', 'nom', 'pronom', 'préposition', 'déterminant', 'interjection', 'autre']
ipa_markers = set('ɑɐɒæɓʙβɔɕçðɖɗɘɚɛɜɞɟɡɢɣɤɥɦɧɨɪʝɭɬɫɮʟɱɯɰŋɲɳøɵɸθœɹɺɻɽɾʀʁʂʃʈʉʊʋⱱʌχʎʏʑʐʒʔˈˌː̩̃')
def is_ipa(text):
    return any(character in ipa_markers for character in text)

lexique_pos = {}
with (root / 'data/Lexique383.tsv').open(encoding='utf-8', newline='') as source:
    for row in csv.DictReader(source, delimiter='\t'):
        key = normalize(row['ortho'])
        tags = [tag.split(':', 1)[0] for tag in row['cgramortho'].split(',')]
        labels = sorted({pos_labels[tag] for tag in tags if tag in pos_labels}, key=pos_order.index)
        if labels:
            lexique_pos.setdefault(key, set()).update(labels)
entries = {}
lines = []
for page in pages:
    lines.extend(line.strip() for line in page.extract_text().splitlines() if line.strip() and line.strip() not in ('# French', 'Meaning') and not line.startswith(('The 5,000', 'In frequency order', 'Frequency from', 'linguafolks.com/', 'Full sources:')) and not re.fullmatch(r'\d+linguafolks.com', line.strip()))
for i, line in enumerate(lines):
    match = re.fullmatch(r'(\d{1,4})\s+(.+)', line)
    if not match:
        continue
    rank = int(match.group(1))
    if not 1 <= rank <= 5000:
        continue
    word = match.group(2)
    following = []
    for next_line in lines[i + 1:]:
        if re.match(r'^\d{1,4}\s+', next_line) or next_line.startswith('The 5,000'):
            break
        following.append(next_line)
    if not following:
        pieces = word.split(' ', 1)
        if len(pieces) != 2:
            continue
        word, meaning = pieces
        ipa = ''
    else:
        meanings = [candidate for candidate in following if not is_ipa(candidate)]
        meaning = meanings[-1] if meanings else following[-1]
    labels = sorted(lexique_pos.get(normalize(word), set()), key=pos_order.index)
    entries[rank] = {'rank': rank, 'french': word, 'english': meaning, 'categories': labels or ['autre'], 'partOfSpeech': labels[0] if labels else 'autre'}

assert len(entries) == 5000, f'Expected 5000 ranks; found {len(entries)}'
assert all(entries[n]['french'] and entries[n]['english'] for n in entries)
output = root / 'src/lib/frequency-words.json'
output.write_text(json.dumps([entries[n] for n in sorted(entries)], ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'Wrote {len(entries)} entries to {output}')
