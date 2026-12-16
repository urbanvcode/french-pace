# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""
FrenchPrep Unified Neural TTS Engine
Supports:
1. Chatterbox AI (SOTA 500M Multilingual FR/EN & 350M Turbo 1-Step)
2. Kokoro-82M (Local Neural SOTA with human prosody)
3. Piper ONNX (Local Neural ultra-fast offline)
4. Edge-TTS (Microsoft Azure Studio Neural)
"""

import argparse
import contextlib
import asyncio
import json
import hashlib
import os
import sys
import time


def data_root(app_root: str) -> str:
    """The learner's data folder: FRENCHPREP_DATA_DIR in an installed copy, else <app>/data."""
    installed = os.environ.get("FRENCHPREP_DATA_DIR", "").strip()
    return os.path.abspath(installed) if installed else os.path.join(app_root, "data")

_CHATTERBOX_CACHE = {}
_KOKORO_CACHE = {}
_QWEN_CACHE = {}
_BARK_CACHE = {}

# Identity stays fixed across turns. Scene emotion is supplied separately and
# must not change age, accent, vocal register or character timbre.
QWEN_DESIGNED_VOICES = {
    "claire": "Adult French woman, about 35. Warm resonant alto, low-middle register, rounded vowels, smooth clear tone, relaxed precise articulation.",
    "ines": "Young adult French woman, about 24. Bright light soprano, higher register, forward ringing resonance, crisp lively articulation, gently airy texture.",
    "juliette": "Mature French woman, about 50. Clear firm mezzo voice, medium register, polished rounded resonance, measured precise diction and a confident presence.",
    "sophie": "Mature French woman, about 45. Low alto, lightly husky textured timbre, soft consonants, grounded warm resonance and unhurried diction.",
    "thomas": "Adult French man, about 38. Warm rounded baritone, lower register, full chest resonance, smooth relaxed tone and clear precise articulation.",
    "gabriel": "Young adult French man, about 25. Light clear tenor, higher male register, bright forward resonance, agile crisp diction and a youthful tone.",
    "luc": "Mature French man, about 55. Deep bass-baritone, textured slightly gravelly timbre, rich chest resonance, deliberate crisp diction.",
    "nicolas": "Adult French man, about 32. Medium tenor register, slightly nasal forward resonance, lean focused tone, quick clear friendly articulation.",
}


def qwen_design_direction(voice, instruction, speed):
    profile = QWEN_DESIGNED_VOICES.get(voice.removeprefix("qwen-design-"))
    if not profile:
        raise ValueError("Unknown designed French voice")
    direction = (
        "VOICE IDENTITY (keep unchanged): " + profile +
        " Native metropolitan French accent. Keep this same identity, age, timbre and vocal register in every reply. "
        "Speak only the supplied French text; never read directions or add words. "
        "DELIVERY: Natural conversational French with meaningful phrasing, breathing and intonation. "
        "Emotion changes delivery, never the speaker's identity. Stay subtle and believable, never theatrical. " + instruction
    )
    if speed < .98:
        direction += " Slightly slower articulation, while keeping connected natural phrasing."
    elif speed > 1.02:
        direction += " Slightly brisker articulation, while keeping natural breathing."
    return direction

FRENCH_REFERENCE_VOICES = {
    "qwen-fr-denise": "fr-FR-DeniseNeural",
    "qwen-fr-charline": "fr-BE-CharlineNeural",
    "qwen-fr-ariane": "fr-CH-ArianeNeural",
    "qwen-fr-sylvie": "fr-CA-SylvieNeural",
    "qwen-fr-henri": "fr-FR-HenriNeural",
    "qwen-fr-fabrice": "fr-CH-FabriceNeural",
    "qwen-fr-gerard": "fr-BE-GerardNeural",
    "qwen-fr-antoine": "fr-CA-AntoineNeural",
}


def qwen_model_source(name):
    """Load installed snapshots by path to avoid tokenizer metadata network calls."""
    from huggingface_hub import snapshot_download
    from huggingface_hub.errors import LocalEntryNotFoundError
    try:
        snapshot = snapshot_download(name, local_files_only=True)
    except LocalEntryNotFoundError:
        return name  # Initial setup may still download a missing model.
    required = ["config.json", "model.safetensors", "tokenizer_config.json", "vocab.json", "merges.txt", "preprocessor_config.json"]
    return snapshot if all(os.path.isfile(os.path.join(snapshot, item)) for item in required) else name


def qwen_french_reference(voice):
    """Resolve a validated reference per voice, never share the female seed with men."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if voice.startswith("qwen-anchor-"):
        if voice.removeprefix("qwen-anchor-") not in QWEN_DESIGNED_VOICES:
            raise ValueError("Unknown anchored French voice")
        stem = os.path.join(data_root(root), "audio", "lab", "voices", voice)
        with open(stem + ".json", encoding="utf-8") as handle:
            metadata = json.load(handle)
        if metadata.get("voiceId") != voice or not metadata.get("text", "").strip():
            raise ValueError("Anchored French voice metadata is invalid")
        if not os.path.isfile(stem + ".wav"):
            raise FileNotFoundError("Anchored French voice recording is missing")
        return stem + ".wav", metadata["text"]
    if voice.startswith("qwen-fr-"):
        source = FRENCH_REFERENCE_VOICES.get(voice)
        if not source:
            raise ValueError("Unknown francophone reference voice")
        stem = os.path.join(data_root(root), "models", "qwen3-tts", "french-voices", voice)
        with open(stem + ".json", encoding="utf-8") as handle:
            metadata = json.load(handle)
        if metadata.get("sourceVoice") != source or not metadata.get("text", "").strip():
            raise ValueError("French voice reference metadata is invalid")
        reference = stem + ".mp3"
        if not os.path.isfile(reference) or os.path.getsize(reference) < 1000:
            raise FileNotFoundError("French voice reference is missing; run scripts/prepare_french_voices.py")
        return reference, metadata["text"]
    return os.path.join(data_root(root), "models", "chatterbox", "celine-reference.mp3"), None

def run_bark(text, voice, speed, output_path, device, progress=None):
    """Experimental Bark Small, using fixed French history presets in the lab."""
    import numpy as np
    import soundfile as sf
    import torch
    from transformers import AutoProcessor, BarkModel
    from huggingface_hub import snapshot_download
    from huggingface_hub.errors import LocalEntryNotFoundError
    if voice not in ["bark-fr-0", "bark-fr-1", "bark-fr-2"]:
        raise ValueError("Unknown French Bark preset")
    torch_device = "cuda:0" if device in ["gpu", "auto"] and torch.cuda.is_available() else "cpu"
    if device == "gpu" and torch_device == "cpu":
        raise RuntimeError("Bark GPU mode needs CUDA.")
    cached = _BARK_CACHE.get(torch_device)
    info = {"device": "gpu" if torch_device.startswith("cuda") else "cpu", "deviceName": torch.cuda.get_device_name(0) if torch_device.startswith("cuda") else "CPU"}
    if progress: progress({"stage": "loading_model" if cached is None else "synthesizing", **info})
    if cached is None:
        try: source = snapshot_download("suno/bark-small", local_files_only=True)
        except LocalEntryNotFoundError: source = "suno/bark-small"
        # Bark uses BERT tokenization, not Mistral's regex pre-tokenizer.
        # Transformers can misidentify this older snapshot; applying that fix
        # attempts to mutate BertPreTokenizer and fails before any speech.
        processor = AutoProcessor.from_pretrained(source, fix_mistral_regex=False)
        model = BarkModel.from_pretrained(source, dtype=torch.float16 if torch_device.startswith("cuda") else torch.float32).to(torch_device)
        cached = (model, processor)
        _BARK_CACHE[torch_device] = cached
    model, processor = cached
    inputs = processor(text, voice_preset=f"v2/fr_speaker_{voice[-1]}").to(torch_device)
    if progress: progress({"stage": "synthesizing", **info})
    with torch.random.fork_rng(devices=[0] if torch_device.startswith("cuda") else []):
        torch.manual_seed(4400 + int(voice[-1]))
        with torch.inference_mode():
            audio = model.generate(**inputs, do_sample=True).detach().float().cpu().numpy().reshape(-1)
    sf.write(output_path, np.asarray(audio, dtype=np.float32), model.generation_config.sample_rate)


def run_chatterbox(
    text: str,
    voice: str,
    speed: float,
    output_path: str,
    device: str,
    language: str = "fr",
    exaggeration: float = 0.5,
    cfg_weight: float = 0.5,
    audio_prompt: str = ""
):
    import torch
    import soundfile as sf

    torch_device = "cuda" if (device in ["gpu", "auto"] and torch.cuda.is_available()) else "cpu"
    if device == "gpu" and torch_device != "cuda":
        raise RuntimeError("GPU mode was selected, but CUDA is not available to PyTorch.")
    if torch_device == "cuda":
        torch.backends.cudnn.benchmark = True
        torch.set_float32_matmul_precision("high")
    is_turbo = "turbo" in (voice or "").lower() or language == "en-turbo"
    if not audio_prompt and voice == "chatterbox-fr-celine":
        bundled_prompt = os.path.join(data_root(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "models", "chatterbox", "celine-reference.mp3")
        if os.path.exists(bundled_prompt):
            audio_prompt = bundled_prompt

    if is_turbo:
        from chatterbox.tts_turbo import ChatterboxTurboTTS
        cache_key = ("turbo", torch_device)
        model = _CHATTERBOX_CACHE.get(cache_key)
        if model is None:
            model = ChatterboxTurboTTS.from_pretrained(device=torch_device)
            _CHATTERBOX_CACHE[cache_key] = model
        kwargs = {}
        if audio_prompt and os.path.exists(audio_prompt):
            kwargs["audio_prompt_path"] = audio_prompt
        wav = model.generate(text, **kwargs)
        sr = getattr(model, "sr", 24000)
    else:
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        cache_key = ("multilingual", torch_device)
        model = _CHATTERBOX_CACHE.get(cache_key)
        if model is None:
            model = ChatterboxMultilingualTTS.from_pretrained(device=torch_device)
            _CHATTERBOX_CACHE[cache_key] = model
        lang_id = "fr" if not language or language.startswith("fr") else language
        kwargs = {
            "language_id": lang_id,
            "exaggeration": float(exaggeration),
            "cfg_weight": float(cfg_weight),
        }
        if audio_prompt and os.path.exists(audio_prompt):
            kwargs["audio_prompt_path"] = audio_prompt
        with torch.inference_mode():
            wav = model.generate(text, **kwargs)
        sr = getattr(model, "sr", 24000)

    if not torch.is_tensor(wav):
        wav = torch.tensor(wav)
    if wav.dim() == 1:
        wav = wav.unsqueeze(0)

    audio_array = wav.detach().float().cpu().numpy()
    if audio_array.ndim == 2:
        audio_array = audio_array.T
    sf.write(output_path, audio_array, sr)


def run_qwen(text: str, voice: str, speed: float, output_path: str, device: str, engine: str = "qwen-1.7b", instruct: str = "", progress=None, lab_control=None):
    """Run one of the local Qwen3-TTS French voice-clone models."""
    import gc
    import numpy as np
    import soundfile as sf
    import torch

    torch_device = "cuda:0" if device in ["gpu", "auto"] and torch.cuda.is_available() else "cpu"
    if device == "gpu" and torch_device == "cpu":
        raise RuntimeError("Qwen3-TTS GPU mode was selected, but CUDA is unavailable in its Python environment.")

    if voice.startswith("qwen-custom-"):
        run_qwen_custom(text, voice, speed, output_path, device, instruct, progress)
        return
    if voice.startswith("qwen-natural-"):
        run_qwen_custom(text, voice.replace("qwen-natural-", "qwen-custom-", 1), speed, output_path,
                        device, instruct, progress, natural=True, lab_control=lab_control)
        return
    if voice.startswith("qwen-design-"):
        run_qwen_designed(text, voice, speed, output_path, device, instruct, progress)
        return
    model_name = "Qwen/Qwen3-TTS-12Hz-0.6B-Base" if engine == "qwen-0.6b" else "Qwen/Qwen3-TTS-12Hz-1.7B-Base"
    cache_key = (model_name, torch_device)
    cached = _QWEN_CACHE.get(cache_key)
    if progress:
        progress({"stage": "loading_model" if cached is None else "synthesizing", "device": "gpu" if torch_device.startswith("cuda") else "cpu", "deviceName": torch.cuda.get_device_name(torch_device) if torch_device.startswith("cuda") else "CPU"})
    if cached is None:
        # The 5090 has enough headroom to keep both sizes warm, avoiding a full
        # checkpoint reload when switching between 0.6B and 1.7B. Keep the
        # single-model policy on smaller GPUs and CPU.
        keep_both_models = (
            torch_device.startswith("cuda")
            and torch.cuda.get_device_properties(torch_device).total_memory >= 24 * 1024**3
        )
        if _QWEN_CACHE and not keep_both_models:
            _QWEN_CACHE.clear()
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        try:
            from qwen_tts import Qwen3TTSModel
        except ImportError as exc:
            raise RuntimeError("Qwen3-TTS is not installed. Run scripts/install_qwen_tts.ps1, then restart FrenchPrep.") from exc

        dtype = torch.bfloat16 if torch_device.startswith("cuda") and torch.cuda.is_bf16_supported() else (
            torch.float16 if torch_device.startswith("cuda") else torch.float32
        )
        model = Qwen3TTSModel.from_pretrained(
            qwen_model_source(model_name),
            device_map=torch_device,
            dtype=dtype,
            **({"attn_implementation": "sdpa"} if torch_device.startswith("cuda") else {}),
        )
        cached = (model, {})
        _QWEN_CACHE[cache_key] = cached

    model, prompts = cached
    if voice not in prompts:
        reference, reference_text = qwen_french_reference(voice)
        if not os.path.exists(reference):
            raise FileNotFoundError(f"French voice reference is missing: {reference}")
        # Full reference text reinforces French pronunciation as well as timbre.
        # Base does not accept CustomVoice emotion instructions: do not pretend
        # to apply them or inject stage directions into the spoken text.
        prompts[voice] = model.create_voice_clone_prompt(
            ref_audio=reference, ref_text=reference_text,
            x_vector_only_mode=reference_text is None,
        )
    prompt = prompts[voice]
    if progress:
        progress({"stage": "synthesizing", "device": "gpu" if torch_device.startswith("cuda") else "cpu", "deviceName": torch.cuda.get_device_name(torch_device) if torch_device.startswith("cuda") else "CPU"})
    with torch.inference_mode():
        waveforms, sample_rate = model.generate_voice_clone(
            text=text,
            language="French",
            voice_clone_prompt=prompt,
            max_new_tokens=min(4096, max(512, len(text) * 14)),
        )
    audio = np.asarray(waveforms[0], dtype=np.float32).reshape(-1)
    sf.write(output_path, audio, sample_rate)


def run_qwen_designed(text, voice, speed, output_path, device, instruct="", progress=None):
    """Actual instruction-controlled French delivery, not Base voice cloning."""
    import numpy as np
    import soundfile as sf
    import torch
    direction = qwen_design_direction(voice, instruct, speed)
    torch_device = "cuda:0" if device in ["gpu", "auto"] and torch.cuda.is_available() else "cpu"
    if device == "gpu" and torch_device == "cpu":
        raise RuntimeError("Expressive French speech needs CUDA in the Qwen environment.")
    name = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"
    key = (name, torch_device)
    cached = _QWEN_CACHE.get(key)
    device_info = {"device": "gpu" if torch_device.startswith("cuda") else "cpu", "deviceName": torch.cuda.get_device_name(torch_device) if torch_device.startswith("cuda") else "CPU"}
    if progress:
        progress({"stage": "loading_model" if cached is None else "synthesizing", **device_info})
    if cached is None:
        from qwen_tts import Qwen3TTSModel
        model = Qwen3TTSModel.from_pretrained(qwen_model_source(name), device_map=torch_device,
            dtype=torch.bfloat16 if torch_device.startswith("cuda") else torch.float32,
            **({"attn_implementation": "sdpa"} if torch_device.startswith("cuda") else {}))
        cached = (model, None)
        _QWEN_CACHE[key] = cached
    model = cached[0]
    if progress:
        progress({"stage": "synthesizing", **device_info})
    # Repeatable per-character sampling avoids random recasting on every reply.
    # VoiceDesign is still generative; this is not a promise of perfect cloning.
    seed = int.from_bytes(hashlib.sha256(voice.encode("utf-8")).digest()[:4], "big")
    with torch.random.fork_rng(devices=[torch.cuda.current_device()] if torch_device.startswith("cuda") else []):
        torch.manual_seed(seed)
        with torch.inference_mode():
            waves, rate = model.generate_voice_design(text=text, language="French", instruct=direction,
                max_new_tokens=min(4096, max(512, len(text) * 14)))
    sf.write(output_path, np.asarray(waves[0], dtype=np.float32).reshape(-1), rate)


def run_qwen_custom(text: str, voice: str, speed: float, output_path: str, device: str, instruct: str = "", progress=None, natural=False, lab_control=None):
    """French CustomVoice with real model-level emotional direction, separate from Base cloning."""
    import numpy as np
    import soundfile as sf
    import torch
    torch_device = "cuda:0" if device in ["gpu", "auto"] and torch.cuda.is_available() else "cpu"
    if device == "gpu" and torch_device == "cpu":
        raise RuntimeError("Expressive speech needs CUDA in the Qwen environment.")
    speaker = voice.removeprefix("qwen-custom-").lower()
    if speaker not in ["vivian", "serena", "ryan", "aiden"]:
        raise ValueError("Unknown expressive voice")
    name = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
    key = (name, torch_device)
    cached = _QWEN_CACHE.get(key)
    device_info = {"device": "gpu" if torch_device.startswith("cuda") else "cpu", "deviceName": torch.cuda.get_device_name(torch_device) if torch_device.startswith("cuda") else "CPU"}
    if progress:
        progress({"stage": "loading_model" if cached is None else "synthesizing", **device_info})
    if cached is None:
        from qwen_tts import Qwen3TTSModel
        dtype = torch.bfloat16 if torch_device.startswith("cuda") else torch.float32
        model = Qwen3TTSModel.from_pretrained(qwen_model_source(name), device_map=torch_device, dtype=dtype,
            **({"attn_implementation": "sdpa"} if torch_device.startswith("cuda") else {}))
        cached = (model, None)
        _QWEN_CACHE[key] = cached
    model = cached[0]
    if progress:
        progress({"stage": "synthesizing", **device_info})
    steady = natural and isinstance(lab_control, dict) and lab_control.get("steady") is True
    take = min(1, max(0, int(lab_control.get("take", 0)))) if steady else 0
    direction = (
        "Français de France. Voix de conversation, articulation naturelle. " + instruct
        if steady else
        "Parlez en français de France. Conversation simple, posée et chaleureuse, intonation légère. " + instruct
        if natural else
        "Speak only in clear standard French with a French accent. Natural conversational delivery, never read instructions or add words. " + instruct
    )
    if not natural and speed < 0.98:
        direction += " Speak a little more slowly, with natural breathing."
    elif not natural and speed > 1.02:
        direction += " Speak with a slightly lively pace."
    # Natural lab comparisons keep the preset and sampling repeatable. This is
    # not an accent guarantee or an emotion-intensity control in the model.
    rng = torch.random.fork_rng(devices=[torch.cuda.current_device()] if torch_device.startswith("cuda") else []) if natural else contextlib.nullcontext()
    with rng:
        if natural:
            torch.manual_seed(int.from_bytes(hashlib.sha256(("natural:" + speaker).encode()).digest()[:4], "big") + take * 997)
        with torch.inference_mode():
            waves, rate = model.generate_custom_voice(text=text, language="French", speaker=speaker,
                instruct=direction, max_new_tokens=min(4096, max(512, len(text) * 14)),
                **({"temperature": .65, "top_p": .9, "subtalker_temperature": .7} if steady else {}))
    sf.write(output_path, np.asarray(waves[0], dtype=np.float32).reshape(-1), rate)


def run_kokoro(text: str, voice: str, speed: float, output_path: str, device: str):
    import soundfile as sf
    from kokoro import KPipeline
    import torch

    # Device selection
    if device == "gpu" and torch.cuda.is_available():
        torch_device = "cuda"
    elif device == "cpu":
        torch_device = "cpu"
    else:
        torch_device = "cuda" if torch.cuda.is_available() else "cpu"

    # Default voice for French Kokoro
    kokoro_voice = voice if voice and voice.startswith("f") else "ff_siwis"
    
    if device == "gpu" and torch_device != "cuda":
        raise RuntimeError("GPU mode was selected, but CUDA is not available to PyTorch.")
    cache_key = ("f", torch_device)
    pipeline = _KOKORO_CACHE.get(cache_key)
    if pipeline is None:
        pipeline = KPipeline(lang_code="f", repo_id="hexgrad/Kokoro-82M")
        if hasattr(pipeline, "model") and hasattr(pipeline.model, "to"):
            pipeline.model.to(torch_device)
        _KOKORO_CACHE[cache_key] = pipeline
    
    generator = pipeline(text, voice=kokoro_voice, speed=speed)
    all_chunks = []
    
    for _, _, audio in generator:
        if hasattr(audio, "numpy"):
            audio = audio.numpy()
        all_chunks.append(audio)

    if not all_chunks:
        raise RuntimeError("Kokoro generated no audio chunks.")

    import numpy as np
    combined = np.concatenate(all_chunks) if len(all_chunks) > 1 else all_chunks[0]
    sf.write(output_path, combined, 24000)


def run_piper(text: str, voice: str, speed: float, output_path: str, device: str):
    import subprocess

    # Default voice for French Piper
    piper_voice = voice if voice and voice.startswith("fr_FR") else "fr_FR-siwis-medium"
    
    models_dir = os.path.join(data_root(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "models", "piper")
    onnx_file = os.path.join(models_dir, f"{piper_voice}.onnx")
    json_file = os.path.join(models_dir, f"{piper_voice}.onnx.json")

    if not os.path.exists(onnx_file) or not os.path.exists(json_file):
        raise FileNotFoundError(f"Piper model files for {piper_voice} not found in {models_dir}")

    # Piper length_scale is inverse of speed: 0.8x speed -> length_scale = 1.25
    length_scale = round(1.0 / max(0.4, min(speed, 2.5)), 3)

    cmd = [
        "piper",
        "-m", onnx_file,
        "-c", json_file,
        "-f", output_path,
        "--length-scale", str(length_scale),
    ]

    if device == "gpu":
        cmd.append("--cuda")

    proc = subprocess.run(
        cmd,
        input=text.encode("utf-8"),
        capture_output=True,
        check=True
    )
    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        err_msg = proc.stderr.decode("utf-8", errors="ignore")
        raise RuntimeError(f"Piper failed to produce audio: {err_msg}")


def run_edge(text: str, voice: str, speed: float, output_path: str, language: str = "fr", pitch: float = 0):
    import edge_tts
    import edge_tts.communicate as edge_communicate

    edge_voice = voice if voice and "Neural" in voice else "fr-FR-VivienneMultilingualNeural"

    # Convert speed multiplier to percentage: 1.0 -> +0%, 0.85 -> -15%, 1.2 -> +20%
    pct = round((speed - 1.0) * 100)
    rate_str = f"{'+' if pct >= 0 else ''}{pct}%"

    async def _synth():
        pitch_hz = max(-12, min(12, round(pitch)))
        communicate = edge_tts.Communicate(text, edge_voice, rate=rate_str, pitch=f"{pitch_hz:+d}Hz")
        await communicate.save(output_path)

    # edge-tts defaults the SSML document to en-US even for French voices.
    # Keep its supported single-voice/prosody structure but declare French.
    original_ssml = edge_communicate.mkssml
    locale = "fr-FR" if language.lower().startswith("fr") else "-".join(edge_voice.split("-")[:2])
    def localized_ssml(config, escaped_text):
        return original_ssml(config, escaped_text).replace("xml:lang='en-US'", f"xml:lang='{locale}'", 1)
    edge_communicate.mkssml = localized_ssml
    try:
        asyncio.run(_synth())
    finally:
        edge_communicate.mkssml = original_ssml
    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise RuntimeError("Edge-TTS failed to produce audio.")


def main():
    parser = argparse.ArgumentParser(description="FrenchPrep Neural TTS Engine")
    parser.add_argument("--engine", choices=["chatterbox", "kokoro", "piper", "edge", "qwen-0.6b", "qwen-1.7b"], default="chatterbox")
    parser.add_argument("--voice", default="")
    parser.add_argument("--speed", type=float, default=1.0)
    parser.add_argument("--device", choices=["auto", "gpu", "cpu"], default="auto")
    parser.add_argument("--language", default="fr")
    parser.add_argument("--exaggeration", type=float, default=0.5)
    parser.add_argument("--cfg-weight", type=float, default=0.5)
    parser.add_argument("--audio-prompt", default="")
    parser.add_argument("--text", default="")
    parser.add_argument("--text-file", default="")
    parser.add_argument("--output", required=True)

    args = parser.parse_args()

    text = args.text
    if args.text_file and os.path.exists(args.text_file):
        with open(args.text_file, "r", encoding="utf-8") as f:
            text = f.read()

    if not text.strip():
        sys.stderr.write("Empty text provided.\n")
        sys.exit(1)

    # Ensure output parent dir exists
    out_dir = os.path.dirname(os.path.abspath(args.output))
    os.makedirs(out_dir, exist_ok=True)

    t0 = time.time()
    try:
        if args.engine == "chatterbox":
            run_chatterbox(
                text,
                args.voice,
                args.speed,
                args.output,
                args.device,
                language=args.language,
                exaggeration=args.exaggeration,
                cfg_weight=args.cfg_weight,
                audio_prompt=args.audio_prompt
            )
        elif args.engine == "kokoro":
            run_kokoro(text, args.voice, args.speed, args.output, args.device)
        elif args.engine == "piper":
            run_piper(text, args.voice, args.speed, args.output, args.device)
        elif args.engine == "edge":
            run_edge(text, args.voice, args.speed, args.output, args.language)
        elif args.engine in ("qwen-0.6b", "qwen-1.7b"):
            run_qwen(text, args.voice, args.speed, args.output, args.device, args.engine)
        else:
            raise ValueError(f"Unsupported engine: {args.engine}")
        
        dur = time.time() - t0
        sys.stderr.write(f"Generated {args.output} via {args.engine} in {dur:.2f}s\n")
        sys.exit(0)
    except Exception as exc:
        sys.stderr.write(f"TTS Error ({args.engine}): {exc}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
