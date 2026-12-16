# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Prepare Bark Small for the isolated comparison lab, without changing app defaults."""
import json
import os
from pathlib import Path
from tts_engine import run_bark

root = Path(__file__).resolve().parent.parent
model_dir = root / "data/models/bark"
os.environ.setdefault("HF_HOME", str(model_dir / "huggingface"))
os.environ.setdefault("HUGGINGFACE_HUB_CACHE", str(model_dir / "huggingface/hub"))
from huggingface_hub import snapshot_download
snapshot_download("suno/bark-small")
samples = root / "data/audio/lab/setup"
samples.mkdir(parents=True, exist_ok=True)
for index in range(3):
    run_bark("Bonjour. Je voudrais réserver une chambre pour samedi.", f"bark-fr-{index}", 1, str(samples / f"bark-{index}.wav"), "gpu", lambda value: print(value, flush=True))
model_dir.mkdir(parents=True, exist_ok=True)
(model_dir / "ready.json").write_text(json.dumps({"model": "suno/bark-small", "verified": True}), encoding="utf-8")
print("Bark Small is available in the comparison lab. French accent and speaker identity still require listening review.")
