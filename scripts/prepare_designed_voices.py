# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Verify local expressive French inference before selecting VoiceDesign defaults."""
import json
import os
from pathlib import Path
from tts_engine import run_qwen


def prepare():
    root = Path(__file__).resolve().parent.parent
    model_dir = root / "data/models/qwen3-tts"
    os.environ.setdefault("HF_HOME", str(model_dir / "huggingface"))
    os.environ.setdefault("HUGGINGFACE_HUB_CACHE", str(model_dir / "huggingface/hub"))
    import soundfile as sf
    output_dir = root / "data/audio/listening/voice-design-checks"
    output_dir.mkdir(parents=True, exist_ok=True)
    checks = [
        ("claire", "Bonjour, je voudrais réserver une chambre pour samedi. Est-ce encore possible ?", "Curious and interested, friendly but restrained. This is a simple hotel booking enquiry."),
        ("ines", "Oui, bien sûr ! Il nous reste une chambre lumineuse avec un grand lit.", "Warm and welcoming, a lightly positive smile in the voice; this is routine professional hospitality, not excitement."),
        ("juliette", "Mesdames et messieurs, la réception fermera à vingt-deux heures. Merci de votre attention.", "Calm, informative public announcement, clear phrasing and restrained emphasis."),
        ("thomas", "Ah, je comprends. Dans ce cas, je peux vous proposer une autre solution.", "Reassuring and helpful, gently sympathetic without sounding sad."),
    ]
    for name, text, direction in checks:
        output = output_dir / f"{name}.wav"
        run_qwen(text, f"qwen-design-{name}", 1, str(output), "gpu", instruct=direction,
                 progress=lambda value: print(json.dumps(value), flush=True))
        info = sf.info(str(output))
        if info.duration < .5 or info.duration > 30 or info.samplerate != 24000:
            raise RuntimeError(f"Invalid VoiceDesign check output: {name}: {info}")
        print(f"Verified GPU output: {name}, {info.duration:.2f}s", flush=True)
    marker = model_dir / "voice-design-ready.json"
    temporary = marker.with_suffix(".pending.json")
    temporary.write_text(json.dumps({"model": "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", "verified": True, "profiles": [item[0] for item in checks]}), encoding="utf-8")
    temporary.replace(marker)


if __name__ == "__main__":
    prepare()
