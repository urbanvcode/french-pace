# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Deterministic product-film compositor; no browser playback during rendering.

Requires numpy, opencv-python, Pillow and imageio-ffmpeg. All source ranges use
decoded frame counts. Kinetic copy is drawn separately from the app and AI video.
"""
import argparse
import json
import math
import pathlib
import subprocess

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from functools import lru_cache

ROOT = pathlib.Path(__file__).resolve().parents[2]
WORK = ROOT / 'tmp/cinematic-tour'
TIMELINE = json.loads((pathlib.Path(__file__).parent / 'timeline.json').read_text(encoding='utf-8'))
W, H, FPS = TIMELINE['width'], TIMELINE['height'], TIMELINE['fps']
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
cv2.setNumThreads(2)


def smooth(t):
    t = float(np.clip(t, 0, 1))
    return t * t * (3 - 2 * t)


def probe(path):
    cap = cv2.VideoCapture(str(path))
    meta = {'fps': cap.get(cv2.CAP_PROP_FPS), 'frames': int(cap.get(cv2.CAP_PROP_FRAME_COUNT)),
            'width': int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), 'height': int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))}
    cap.release()
    if meta['fps'] <= 0 or meta['frames'] <= 0:
        raise RuntimeError(f'Undecodable video: {path}')
    meta['seconds'] = meta['frames'] / meta['fps']
    return meta


def prepare():
    captures = json.loads((WORK / 'captures.json').read_text(encoding='utf-8'))
    clean = WORK / 'clean'; clean.mkdir(exist_ok=True)
    metadata = {}
    for item in captures:
        key, path = item['key'], ROOT / item['source']
        dest = clean / f'{key}.mp4'
        if dest.exists() and dest.stat().st_mtime >= path.stat().st_mtime:
            metadata[key] = probe(dest); continue
        cap = cv2.VideoCapture(str(path)); rate = cap.get(cv2.CAP_PROP_FPS)
        index = 0; found = None
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            b, g, r = np.mean(frame[3:18, 3:18], axis=(0, 1))
            # Native modal backdrops can dim the marker; its hue stays unique.
            if r > 110 and b > 110 and g < 80 and min(r, b) > 2 * g:
                found = index; break
            index += 1
        cap.release()
        if found is None:
            raise RuntimeError(f'{key}: capture start marker missing; refusing guessed offsets')
        start = found / rate
        available = probe(path)['seconds'] - start
        length = min(float(item['seconds']) - .12, available - .08)
        if length < 1:
            raise RuntimeError(f'{key}: insufficient capture after start marker')
        subprocess.run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-ss', str(start),
                        '-i', str(path), '-t', str(length), '-an', '-vf', 'fps=30',
                        '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-pix_fmt', 'yuv420p',
                        str(dest)], check=True)
        metadata[key] = {**probe(dest), 'markerFrame': found, 'rawFps': rate}
        print(f'Prepared {key}: marker frame {found}, {length:.3f}s', flush=True)
    (WORK / 'source-metadata.json').write_text(json.dumps(metadata, indent=2), encoding='utf-8')
    return metadata


class Source:
    def __init__(self, path):
        self.path = path
        self.meta = probe(path)
        self.cap = cv2.VideoCapture(str(path))
        self.index = -1
        self.frame = None

    def at(self, progress):
        target = min(self.meta['frames'] - 1, max(0, round(progress * (self.meta['frames'] - 1))))
        if target < self.index:
            self.cap.set(cv2.CAP_PROP_POS_FRAMES, target)
            self.index = target - 1
        while self.index < target:
            ok, frame = self.cap.read()
            if not ok:
                raise RuntimeError(f'Incomplete source at frame {target}: {self.path}')
            self.frame = frame
            self.index += 1
        return self.frame

    def close(self):
        self.cap.release()


def background():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cool = np.exp(-((xx - 1600)**2 / 900**2 + (yy - 300)**2 / 700**2))
    warm = np.exp(-((xx - 180)**2 / 650**2 + (yy - 980)**2 / 500**2))
    return np.stack([22 + 15 * cool + 3 * warm, 17 + 7 * cool + 8 * warm,
                     12 + 5 * cool + 15 * warm], axis=-1).astype(np.uint8)


BG = background()
MASK = np.zeros((H, W), dtype=np.uint8)
cv2.rectangle(MASK, (22, 0), (W - 23, H - 1), 255, -1)
cv2.rectangle(MASK, (0, 22), (W - 1, H - 23), 255, -1)
for x, y in [(22, 22), (W - 23, 22), (22, H - 23), (W - 23, H - 23)]:
    cv2.circle(MASK, (x, y), 22, 255, -1)
RECT = np.float32([[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]])


def quad_for(pose):
    cx, cy, width, tilt = pose
    hh = width * H / W
    return np.float32([[cx - width / 2, cy - hh / 2 + tilt],
                       [cx + width / 2, cy - hh / 2 - tilt],
                       [cx + width / 2, cy + hh / 2 + tilt],
                       [cx - width / 2, cy + hh / 2 - tilt]])


def source_crop(frame, camera):
    cx, cy, width = camera
    fh, fw = frame.shape[:2]
    width = min(width, fw - 280)
    height = width * H / W
    x = np.clip(cx - width / 2, 280, fw - width)
    y = np.clip(cy - height / 2, 0, fh - height)
    crop = frame[int(y):int(y + height), int(x):int(x + width)]
    return cv2.resize(crop, (W, H), interpolation=cv2.INTER_CUBIC)


def place(screen, quad, backdrop):
    transform = cv2.getPerspectiveTransform(RECT, quad)
    warped = cv2.warpPerspective(screen, transform, (W, H), flags=cv2.INTER_LINEAR)
    mask = cv2.warpPerspective(MASK, transform, (W, H)).astype(np.float32)[:, :, None] / 255
    # One soft neutral shadow; no coloured explanation borders or text overlays.
    shadow = cv2.GaussianBlur(mask[:, :, 0], (0, 0), 15)
    under = backdrop.astype(np.float32) * (1 - .32 * shadow[:, :, None])
    return np.clip(under * (1 - mask) + warped * mask, 0, 255).astype(np.uint8)


FONT_PATH = next((p for p in [pathlib.Path('C:/Windows/Fonts/segoeuib.ttf'),
    pathlib.Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')] if p.exists()), None)
if FONT_PATH is None:
    raise RuntimeError('Install Segoe UI or DejaVu Sans for the brand wordmark')
FONT = ImageFont.truetype(str(FONT_PATH), 62)
LOGO = Image.new('RGBA', (560, 115))
d = ImageDraw.Draw(LOGO)
d.text((5, 8), 'FrenchPrep', font=FONT, fill=(248, 246, 240, 255))
dot_x = int(d.textlength('FrenchPrep', font=FONT)) + 12
d.ellipse((dot_x, 67, dot_x + 11, 78), fill=(241, 162, 111, 255))


def logo(frame, opacity, position=(100, 930)):
    layer = LOGO.copy(); layer.putalpha(layer.getchannel('A').point(lambda p: round(p * opacity)))
    img = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)).convert('RGBA')
    img.alpha_composite(layer, position)
    return cv2.cvtColor(np.asarray(img.convert('RGB')), cv2.COLOR_RGB2BGR)


@lru_cache(maxsize=12)
def font(size):
    return ImageFont.truetype(str(FONT_PATH), size)


def kinetic(frame, lines, seconds, duration=2.1, x=100, y=805, size=112, light=False):
    """Stagger words, move baselines, and grow an underline. No title panels."""
    if seconds < 0 or seconds > duration:
        return frame
    layer = Image.new('RGBA', (W, H)); draw = ImageDraw.Draw(layer)
    fade = 1 - smooth((seconds - (duration - .38)) / .38)
    for line_no, line in enumerate(lines):
        cursor = x
        for word_no, word in enumerate(line.split(' ')):
            t = seconds - line_no * .14 - word_no * .085
            entrance = smooth(t / .42)
            alpha = int(255 * entrance * fade)
            baseline = y + line_no * (size + 12) + int((1 - entrance) * 78 - (1 - fade) * 35)
            ink = (246, 244, 237, alpha) if light else (17, 30, 48, alpha)
            stroke = (12, 20, 35, int(alpha * .55)) if light else (255, 255, 255, int(alpha * .88))
            draw.text((cursor, baseline), word, font=font(size), fill=ink, stroke_width=2, stroke_fill=stroke)
            cursor += draw.textlength(word + ' ', font=font(size))
    underline = smooth((seconds - .25) / .7) * fade
    if underline > 0:
        uy = min(H - 38, y + len(lines) * (size + 12) - 1)
        draw.rounded_rectangle((x + 5, uy, x + 5 + int(330 * underline), uy + 7), radius=3,
                               fill=(233, 151, 99, int(255 * fade)))
    image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)).convert('RGBA')
    image.alpha_composite(layer)
    return cv2.cvtColor(np.asarray(image.convert('RGB')), cv2.COLOR_RGB2BGR)


def graphic(scene, p):
    # Real vocabulary UI drifts behind the typography; no stock/lifestyle cutaways.
    screenshot = cv2.imread(str(WORK / 'dictionary-ready.png'))
    crop = source_crop(screenshot, [1100 - p * 100, 600, 1490 - p * 90])
    frame = cv2.addWeighted(BG, .89, crop, .11, 0)
    seconds = p * scene['seconds']
    frame = kinetic(frame, scene['lines'], seconds - .12, duration=scene['seconds'] + .3,
                    x=110, y=260, size=158, light=True)
    frame = logo(frame, smooth(seconds / .45), position=(110, 100))
    return frame


def render(until=None, size=1920, output=None, scene_key=None):
    total = sum(round(s['seconds'] * FPS) for s in TIMELINE['scenes'])
    if total != 70 * FPS:
        raise RuntimeError(f'Timeline must be exactly 70 seconds, got {total / FPS}')
    scenes = TIMELINE['scenes']
    if scene_key:
        scenes = [s for s in scenes if s['key'] == scene_key]
        if not scenes: raise ValueError(f'Unknown scene: {scene_key}')
        total = sum(round(s['seconds'] * FPS) for s in scenes)
    limit = min(total, round(until * FPS)) if until else total
    output = pathlib.Path(output or WORK / 'picture.mp4')
    output.parent.mkdir(parents=True, exist_ok=True)
    out_h = round(size * H / W)
    process = subprocess.Popen([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{size}x{out_h}', '-r', str(FPS),
        '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(output)], stdin=subprocess.PIPE)
    previous, previous_quad = None, None
    emitted = 0; boundaries = []
    try:
        for scene in scenes:
            if emitted >= limit:
                break
            count = round(scene['seconds'] * FPS)
            is_film = scene.get('kind') == 'film'
            is_graphic = scene.get('kind') == 'graphic'
            path = ROOT / scene['file'] if is_film else WORK / 'clean' / f"{scene['key']}.mp4"
            if not is_graphic and not path.exists():
                raise FileNotFoundError(f"Missing {scene['key']} source: {path}")
            source = None if is_graphic else Source(path)
            boundaries.append({'key': scene['key'], 'startFrame': emitted, 'frames': count})
            incoming_first = None
            for n in range(count):
                if emitted >= limit:
                    break
                p = n / max(1, count - 1); eased = smooth(p)
                source_progress = p
                if 'sourceRange' in scene:
                    first, last = scene['sourceRange']
                    if not 0 <= first < last <= source.meta['seconds']:
                        raise RuntimeError(f"Invalid source range: {scene['key']}")
                    source_progress = (first + p * (last - first)) / source.meta['seconds']
                raw = source.at(source_progress) if source else None
                if is_graphic:
                    frame = graphic(scene, p); quad = None
                elif is_film:
                    frame = cv2.resize(raw, (W, H), interpolation=cv2.INTER_CUBIC)
                    quad = None
                else:
                    camera = np.array(scene['camera'][0]) * (1 - eased) + np.array(scene['camera'][1]) * eased
                    pose = np.array(scene['pose'][0]) * (1 - eased) + np.array(scene['pose'][1]) * eased
                    if scene.get('containMain'):
                        main = raw[35:1165, 290:1880]
                        scale = min(W / main.shape[1], H / main.shape[0])
                        ww, hh = round(main.shape[1] * scale), round(main.shape[0] * scale)
                        screen = BG.copy(); xx, yy = (W - ww) // 2, (H - hh) // 2
                        screen[yy:yy + hh, xx:xx + ww] = cv2.resize(main, (ww, hh), interpolation=cv2.INTER_CUBIC)
                        opening = smooth(min(1, p / .18))
                        pose = np.array([960, 540, 1880 + 210 * opening + 45 * p, 0])
                    else:
                        screen = source_crop(raw, camera)
                    quad = quad_for(pose)
                    if scene.get('transition') == 'screen' and n < 21 and previous_quad is not None:
                        amount = smooth(n / 20)
                        quad = previous_quad * (1 - amount) + quad * amount
                        backdrop = cv2.addWeighted(previous, 1 - amount, BG, amount, 0)
                    else:
                        backdrop = BG
                    frame = place(screen, quad, backdrop)
                if previous is not None and scene.get('transition') == 'fade' and n < 9:
                    amount = smooth((n + 1) / 9)
                    frame = cv2.addWeighted(previous, 1 - amount, frame, amount, 0)
                if scene.get('text'):
                    frame = kinetic(frame, [scene['text']], n / FPS - .2)
                if n == 0:
                    incoming_first = frame.copy()
                if size != W:
                    frame_out = cv2.resize(frame, (size, out_h), interpolation=cv2.INTER_AREA)
                else:
                    frame_out = frame
                process.stdin.write(frame_out.tobytes())
                emitted += 1
            if source: source.close()
            previous = frame.copy(); previous_quad = quad
            cv2.imwrite(str(WORK / f"review-{scene['key']}.jpg"), frame)
            if incoming_first is not None:
                cv2.imwrite(str(WORK / f"review-{scene['key']}-start.jpg"), incoming_first)
            print(f"Rendered {scene['key']}: {emitted / FPS:.2f}s", flush=True)
    finally:
        process.stdin.close()
        code = process.wait()
    if code:
        raise RuntimeError(f'Encoder failed with status {code}')
    report = {'fps': FPS, 'frames': emitted, 'seconds': emitted / FPS, 'width': size,
              'height': out_h, 'boundaries': boundaries,
              'addedText': [s.get('text') or s.get('lines') for s in TIMELINE['scenes'] if s.get('text') or s.get('lines')]}
    (WORK / 'render-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(f'Saved {output}', flush=True)


def mix():
    duration = 70
    audio = ROOT / 'docs/media/audio'
    picture = WORK / 'picture.mp4'
    target = WORK / 'final.mp4'
    filters = [
        '[1:a]loudnorm=I=-18:TP=-3:LRA=7,afade=t=in:d=0.6,afade=t=out:st=67:d=3,apad,atrim=duration=70[music]',
        '[2:a]asplit=3[w0][w1][w2]', '[w0]volume=0.13,adelay=2850:all=1[a0]',
        '[w1]volume=0.10,adelay=21900:all=1[a1]', '[w2]volume=0.10,adelay=52500:all=1[a2]',
        '[3:a]volume=0.15,adelay=67400:all=1[chime]',
        '[music][a0][a1][a2][chime]amix=inputs=5:duration=longest:normalize=0,alimiter=limit=0.9:level=0,atrim=duration=70[mix]'
    ]
    subprocess.run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(picture),
        '-i', str(audio / 'frenchprep-score.mp3'),
        '-i', str(audio / 'transition-whoosh.mp3'), '-i', str(audio / 'confirmation-chime.mp3'),
        '-filter_complex', ';'.join(filters), '-map', '0:v:0', '-map', '[mix]', '-c:v', 'copy',
        '-c:a', 'aac', '-b:a', '192k', '-t', str(duration), '-map_metadata', '-1', '-movflags', '+faststart', str(target)], check=True)
    print(f'Saved mixed film: {target}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--prepare', action='store_true')
    parser.add_argument('--mix', action='store_true')
    parser.add_argument('--until', type=float)
    parser.add_argument('--width', type=int, default=1920)
    parser.add_argument('--output')
    parser.add_argument('--scene')
    args = parser.parse_args()
    if args.prepare:
        prepare()
    elif args.mix:
        mix()
    else:
        render(args.until, args.width, args.output, args.scene)
