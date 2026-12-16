# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""OCR exported media for the personal name; keeps recognition results local."""
import argparse
import json
import pathlib

import cv2
from rapidocr_onnxruntime import RapidOCR

ROOT = pathlib.Path(__file__).resolve().parents[2]
WORK = ROOT / 'tmp/cinematic-tour'
# The name to look for comes from FRENCHPREP_PRIVATE_NAME, so no real name is stored here.
PRIVATE_NAME = __import__('os').environ.get('FRENCHPREP_PRIVATE_NAME', '').strip().lower()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('target', choices=['gallery', 'video'])
    parser.add_argument('--file', default='tmp/cinematic-tour/final.mp4')
    args = parser.parse_args()
    engine = RapidOCR()
    findings = []; checked = 0
    if args.target == 'gallery':
        entries = [(str(p), cv2.imread(str(p))) for p in (ROOT / 'docs/media/screenshots').glob('*.png')]
    else:
        cap = cv2.VideoCapture(str(ROOT / args.file))
        seconds = cap.get(cv2.CAP_PROP_FRAME_COUNT) / cap.get(cv2.CAP_PROP_FPS)
        entries = []
        for timestamp in range(int(seconds)):
            cap.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
            ok, frame = cap.read()
            if ok:
                entries.append((f'{timestamp}s', frame))
        cap.release()
    for label, frame in entries:
        result, _ = engine(frame)
        matches = [row[1] for row in (result or []) if PRIVATE_NAME and PRIVATE_NAME in row[1].lower()]
        if matches:
            findings.append({'source': label, 'matches': matches})
            print(f'Personal name found: {label}', flush=True)
        checked += 1
    report = {'checked': checked, 'findings': findings}
    (WORK / f'privacy-{args.target}.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report, indent=2), flush=True)
