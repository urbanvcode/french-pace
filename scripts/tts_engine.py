"""
FrenchPrep Unified Neural TTS Engine
Supports:
1. Chatterbox AI (SOTA 500M Multilingual FR/EN & 350M Turbo 1-Step)
2. Kokoro-82M (Local Neural SOTA with human prosody)
3. Piper ONNX (Local Neural ultra-fast offline)
4. Edge-TTS (Microsoft Azure Studio Neural)
"""

import argparse
import asyncio
import os
import sys
import time

_CHATTERBOX_CACHE = {}
_KOKORO_CACHE = {}
_QWEN_CACHE = {}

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
        bundled_prompt = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "models", "chatterbox", "celine-reference.mp3")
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


def run_qwen(text: str, voice: str, speed: float, output_path: str, device: str, engine: str = "qwen-1.7b"):
    """Run one of the local Qwen3-TTS French voice-clone models."""
    import gc
    import numpy as np
    import soundfile as sf
    import torch

    torch_device = "cuda:0" if device in ["gpu", "auto"] and torch.cuda.is_available() else "cpu"
    if device == "gpu" and torch_device == "cpu":
        raise RuntimeError("Qwen3-TTS GPU mode was selected, but CUDA is unavailable in its Python environment.")

    model_name = "Qwen/Qwen3-TTS-12Hz-0.6B-Base" if engine == "qwen-0.6b" else "Qwen/Qwen3-TTS-12Hz-1.7B-Base"
    cache_key = (model_name, torch_device)
    cached = _QWEN_CACHE.get(cache_key)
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
            model_name,
            device_map=torch_device,
            dtype=dtype,
            **({"attn_implementation": "sdpa"} if torch_device.startswith("cuda") else {}),
        )
        reference = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "models", "chatterbox", "celine-reference.mp3")
        if not os.path.exists(reference):
            raise FileNotFoundError(f"French voice reference is missing: {reference}")
        prompt = model.create_voice_clone_prompt(ref_audio=reference, x_vector_only_mode=True)
        cached = (model, prompt)
        _QWEN_CACHE[cache_key] = cached

    model, prompt = cached
    with torch.inference_mode():
        waveforms, sample_rate = model.generate_voice_clone(
            text=text,
            language="French",
            voice_clone_prompt=prompt,
        )
    audio = np.asarray(waveforms[0], dtype=np.float32).reshape(-1)
    sf.write(output_path, audio, sample_rate)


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
    
    models_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "models", "piper")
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


def run_edge(text: str, voice: str, speed: float, output_path: str, language: str = "fr"):
    import edge_tts
    import edge_tts.communicate as edge_communicate

    edge_voice = voice if voice and "Neural" in voice else "fr-FR-VivienneMultilingualNeural"

    # Convert speed multiplier to percentage: 1.0 -> +0%, 0.85 -> -15%, 1.2 -> +20%
    pct = round((speed - 1.0) * 100)
    rate_str = f"{'+' if pct >= 0 else ''}{pct}%"

    async def _synth():
        communicate = edge_tts.Communicate(text, edge_voice, rate=rate_str)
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
