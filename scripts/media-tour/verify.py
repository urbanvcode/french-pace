# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Decode the export, check actual media properties, and prepare visual QA sheets."""
import argparse
import json
import pathlib
import re
import subprocess

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[2]
WORK = ROOT / 'tmp/cinematic-tour'


def verify(path):
    timeline = json.loads((pathlib.Path(__file__).parent / 'timeline.json').read_text(encoding='utf-8'))
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS)
    width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    previous = None; decoded = 0; frozen = 0; longest_frozen = 0
    black_frames = []; magenta_frames = []; jumps = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        tiny = cv2.resize(frame, (160, 90))
        gray = cv2.cvtColor(tiny, cv2.COLOR_BGR2GRAY)
        if np.mean(gray < 5) > .995:
            black_frames.append(decoded)
        b, g, r = cv2.split(frame)
        marker = (r > 180) & (b > 180) & (g < 70)
        if int(marker.sum()) > 150:
            magenta_frames.append(decoded)
        if previous is not None:
            difference = float(np.mean(np.abs(gray.astype(float) - previous.astype(float))))
            frozen = frozen + 1 if difference < .035 else 0
            longest_frozen = max(longest_frozen, frozen)
            if difference > 32:
                jumps.append({'frame': decoded, 'seconds': round(decoded / fps, 3), 'difference': round(difference, 2)})
        previous = gray
        decoded += 1
    cap.release()
    if decoded != 2100 or abs(fps - 30) > .001 or (width, height) != (1920, 1080):
        raise RuntimeError(f'Wrong media format: {width}x{height}, {fps}fps, {decoded} frames')
    if black_frames or magenta_frames or longest_frozen > 15:
        raise RuntimeError(f'Visual signal check failed: black={black_frames}, marker={magenta_frames}, frozen={longest_frozen}')
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    audio = subprocess.run([ffmpeg, '-hide_banner', '-i', str(path), '-vn', '-af', 'volumedetect',
                            '-f', 'null', '-'], capture_output=True, text=True, check=True)
    match = re.search(r'max_volume:\s*(-?[\d.]+) dB', audio.stderr)
    if not match:
        raise RuntimeError('Export has no measurable audio track')
    peak = float(match.group(1))
    if peak >= 0:
        raise RuntimeError(f'Audio clips at {peak}dB')
    cap = cv2.VideoCapture(str(path))
    sheet = Image.new('RGB', (1440, 1800), '#10151f'); draw = ImageDraw.Draw(sheet)
    boundaries = []; start = 0
    for i, scene in enumerate(timeline['scenes']):
        timestamp = start + scene['seconds'] * .56
        cap.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000); ok, frame = cap.read()
        if not ok:
            raise RuntimeError(f'Cannot decode scene {scene["key"]}')
        pic = Image.fromarray(cv2.cvtColor(cv2.resize(frame, (480, 270)), cv2.COLOR_BGR2RGB))
        x, y = i % 3 * 480, i // 3 * 300
        sheet.paste(pic, (x, y)); draw.text((x + 10, y + 278), f'{timestamp:.2f}s {scene["key"]}', fill='white')
        boundaries.append({'key': scene['key'], 'frame': round(start * fps)})
        start += scene['seconds']
    sheet.save(WORK / 'final-contact.jpg', quality=95)
    for page in range(3):
        strip = Image.new('RGB', (1600, 6 * 204), '#10151f'); draw = ImageDraw.Draw(strip)
        for row, scene in enumerate(boundaries[page * 6:page * 6 + 6]):
            for col, delta in enumerate([-2, -1, 0, 1, 2]):
                frame_number = max(0, scene['frame'] + delta)
                cap.set(cv2.CAP_PROP_POS_FRAMES, frame_number); ok, frame = cap.read()
                if ok:
                    pic = Image.fromarray(cv2.cvtColor(cv2.resize(frame, (320, 180)), cv2.COLOR_BGR2RGB))
                    strip.paste(pic, (col * 320, row * 204))
                    draw.text((col * 320 + 6, row * 204 + 185), f'{scene["key"]} {delta:+d}', fill='white')
        strip.save(WORK / f'boundaries-{page + 1}.jpg', quality=95)
    cap.release()
    report = {'width': width, 'height': height, 'fps': fps, 'decodedFrames': decoded, 'seconds': decoded / fps,
              'blackFrames': black_frames, 'captureMarkerFrames': magenta_frames,
              'longestNearIdenticalRunFrames': longest_frozen, 'audioPeakDb': peak, 'largeChangesForReview': jumps}
    (WORK / 'verification.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('path', type=pathlib.Path)
    verify(parser.parse_args().path)
