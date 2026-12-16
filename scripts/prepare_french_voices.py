# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Prepare francophone synthetic reference clips once; activity synthesis stays local.

Run with a Python environment containing edge-tts. Network is used only here to
create the reference clips, never by Qwen when synthesizing an activity.
"""

import json
import os
from pathlib import Path

from tts_engine import FRENCH_REFERENCE_VOICES, qwen_french_reference, run_edge

REFERENCE_TEXT = (
    "Bonjour, je vous écoute. Vous souhaitez réserver une chambre pour deux personnes ? "
    "Bien sûr, regardons les possibilités ensemble. Le petit déjeuner est inclus, "
    "mais la réception ferme à vingt-deux heures. D'accord, je vous confirme cela. "
    "Merci beaucoup et à bientôt."
)


def prepare():
    root = Path(__file__).resolve().parent.parent
    directory = (Path(os.environ["FRENCHPREP_DATA_DIR"]) if os.environ.get("FRENCHPREP_DATA_DIR") else root / "data") / "models" / "qwen3-tts" / "french-voices"
    directory.mkdir(parents=True, exist_ok=True)
    for voice, source in FRENCH_REFERENCE_VOICES.items():
        try:
            qwen_french_reference(voice)
            print(f"Reference already ready: {voice}", flush=True)
            continue
        except (FileNotFoundError, ValueError, json.JSONDecodeError):
            pass
        clip = directory / f"{voice}.mp3"
        temporary = directory / f"{voice}.pending.mp3"
        run_edge(REFERENCE_TEXT, source, 1.0, str(temporary), "fr")
        if temporary.stat().st_size < 1000:
            raise RuntimeError(f"Empty reference: {voice}")
        temporary.replace(clip)
        (directory / f"{voice}.json").write_text(
            json.dumps({"sourceVoice": source, "text": REFERENCE_TEXT}, ensure_ascii=False),
            encoding="utf-8",
        )
        qwen_french_reference(voice)
        print(f"Reference ready: {voice} ({source})", flush=True)
    marker = directory.parent / "french-voices-ready.json"
    temporary_marker = marker.with_suffix(".pending.json")
    temporary_marker.write_text(json.dumps({"voices": list(FRENCH_REFERENCE_VOICES), "version": 1}), encoding="utf-8")
    temporary_marker.replace(marker)


if __name__ == "__main__":
    prepare()
