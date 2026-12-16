# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""
FrenchPace Unified Speech Recognition (ASR / STT) Engine
Supports:
1. NVIDIA Nemotron 3.5 ASR (600M FastConformer-CacheAware-RNNT SOTA)
2. OpenAI Whisper (Large v3 Turbo, Base)
3. Direct GPU / CUDA acceleration on RTX 5090
"""

import argparse
import json
import os
import sys
import time
import warnings
from pathlib import Path

# Suppress harmless framework warnings
warnings.filterwarnings("ignore")
os.environ["PYTHONWARNINGS"] = "ignore"

_WHISPER_CACHE = {}
_NEMOTRON_CACHE = {}

# Add the configured FFmpeg directory to PATH when an absolute executable path is supplied.
_ffmpeg_path = os.environ.get("FFMPEG_PATH", "")
_ffmpeg_dir = str(Path(_ffmpeg_path).parent) if _ffmpeg_path and Path(_ffmpeg_path).is_absolute() else ""
if _ffmpeg_dir and os.path.isdir(_ffmpeg_dir) and _ffmpeg_dir not in os.environ.get("PATH", ""):
    os.environ["PATH"] = _ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")


def transcribe_whisper(audio_path: str, model_id: str, language: str, device: str) -> dict:
    import torch
    from transformers import pipeline

    torch_device = "cuda" if (device in ["gpu", "auto"] and torch.cuda.is_available()) else "cpu"
    t0 = time.time()

    whisper_lang = "french" if language.startswith("fr") else None
    chosen_model = model_id or "openai/whisper-base"

    if device == "gpu" and torch_device != "cuda":
        raise RuntimeError("GPU mode was selected, but CUDA is not available to PyTorch.")
    if torch_device == "cuda":
        torch.backends.cudnn.benchmark = True
        torch.set_float32_matmul_precision("high")

    cache_key = (chosen_model, torch_device)
    try:
        pipe = _WHISPER_CACHE.get(cache_key)
        if pipe is None:
            pipe = pipeline(
                "automatic-speech-recognition",
                model=chosen_model,
                dtype=torch.float16 if torch_device == "cuda" else torch.float32,
                device=0 if torch_device == "cuda" else -1,
            )
            pipe.tokenizer.clean_up_tokenization_spaces = False
            _WHISPER_CACHE[cache_key] = pipe
    except Exception as exc:
        sys.stderr.write(f"[Whisper ASR] Warning: failed loading {chosen_model} ({exc}). Falling back to whisper-base...\n")
        chosen_model = "openai/whisper-base"
        cache_key = (chosen_model, torch_device)
        pipe = _WHISPER_CACHE.get(cache_key)
        if pipe is None:
            pipe = pipeline(
                "automatic-speech-recognition",
                model=chosen_model,
                dtype=torch.float16 if torch_device == "cuda" else torch.float32,
                device=0 if torch_device == "cuda" else -1,
            )
            pipe.tokenizer.clean_up_tokenization_spaces = False
            _WHISPER_CACHE[cache_key] = pipe

    generate_kwargs = {}
    if whisper_lang:
        generate_kwargs["language"] = whisper_lang

    res = pipe(audio_path, generate_kwargs=generate_kwargs, return_timestamps=True)
    infer_time = time.time() - t0

    return {
        "success": True,
        "text": res.get("text", "").strip(),
        "engine": "whisper",
        "model": chosen_model,
        "language": language,
        "inference_time_sec": round(infer_time, 3),
        "device": torch_device,
    }


def transcribe_nemotron(audio_path: str, model_id: str, language: str, device: str, latency_mode: str) -> dict:
    import torch
    torch_device = "cuda" if (device in ["gpu", "auto"] and torch.cuda.is_available()) else "cpu"

    if device == "gpu" and torch_device != "cuda":
        raise RuntimeError("GPU mode was selected, but CUDA is not available to PyTorch.")
    if torch_device == "cuda":
        torch.backends.cudnn.benchmark = True
        torch.set_float32_matmul_precision("high")

    t0 = time.time()
    try:
        from transformers import AutoModelForRNNT, AutoProcessor
        from transformers.audio_utils import load_audio

        cache_key = (model_id, torch_device)
        cached = _NEMOTRON_CACHE.get(cache_key)
        if cached is None:
            processor = AutoProcessor.from_pretrained(model_id, trust_remote_code=True)
            model = AutoModelForRNNT.from_pretrained(
                model_id,
                dtype=torch.float16 if torch_device == "cuda" else torch.float32,
                trust_remote_code=True,
            )
            model = model.to(torch_device)
            model.eval()
            _NEMOTRON_CACHE[cache_key] = (processor, model)
        else:
            processor, model = cached

        # Set lookahead tokens according to latency mode
        if latency_mode == "realtime":
            processor.set_num_lookahead_tokens(0)
        elif latency_mode == "accurate":
            processor.set_num_lookahead_tokens(13)
        else: # balanced
            processor.set_num_lookahead_tokens(3)

        sampling_rate = getattr(processor.feature_extractor, "sampling_rate", 16000)
        audio = load_audio(audio_path, sampling_rate=sampling_rate)

        lang_param = language if language else "fr-FR"
        inputs = processor(audio, sampling_rate=sampling_rate, language=lang_param)
        inputs = {
            k: (
                v.to(device=torch_device, dtype=torch.float16)
                if torch_device == "cuda" and hasattr(v, "is_floating_point") and v.is_floating_point()
                else v.to(torch_device) if hasattr(v, "to") else v
            )
            for k, v in inputs.items()
        }

        with torch.inference_mode():
            output = model.generate(**inputs, return_dict_in_generate=True)
        decoded = processor.decode(output.sequences, skip_special_tokens=True)
        if isinstance(decoded, list):
            transcript = " ".join(str(item) for item in decoded).strip()
        else:
            transcript = str(decoded).strip()

        duration_sec = len(audio) / sampling_rate
        infer_time = time.time() - t0

        return {
            "success": True,
            "text": transcript,
            "engine": "nemotron",
            "model": model_id,
            "language": lang_param,
            "latency_mode": latency_mode,
            "audio_duration_sec": round(duration_sec, 2),
            "inference_time_sec": round(infer_time, 3),
            "device": torch_device,
        }
    except Exception as exc:
        sys.stderr.write(f"[Nemotron ASR] Direct AutoModel notice: {exc}\nTrying pipeline fallback...\n")
        try:
            from transformers import pipeline
            pipe = pipeline(
                "automatic-speech-recognition",
                model=model_id,
                device=0 if torch_device == "cuda" else -1,
                dtype=torch.float16 if torch_device == "cuda" else torch.float32,
                trust_remote_code=True,
            )
            if hasattr(pipe, "tokenizer"):
                pipe.tokenizer.clean_up_tokenization_spaces = False
            res = pipe(audio_path, return_timestamps=True)
            infer_time = time.time() - t0
            return {
                "success": True,
                "text": res.get("text", "").strip(),
                "engine": "nemotron",
                "model": model_id,
                "language": language,
                "inference_time_sec": round(infer_time, 3),
                "device": torch_device,
            }
        except Exception as pipe_exc:
            sys.stderr.write(f"[Nemotron ASR] Pipeline fallback notice: {pipe_exc}\nFalling back to Whisper on RTX 5090...\n")
            return transcribe_whisper(audio_path, "openai/whisper-base", language, device)


def main():
    parser = argparse.ArgumentParser(description="FrenchPace Unified ASR Engine")
    parser.add_argument("--engine", choices=["nemotron", "whisper", "browser"], default="nemotron")
    parser.add_argument("--model", default="")
    parser.add_argument("--audio", required=True, help="Path to input audio file")
    parser.add_argument("--language", default="fr-FR", help="Language code (e.g. fr-FR, fr-CA, auto)")
    parser.add_argument("--latency-mode", choices=["realtime", "balanced", "accurate"], default="realtime")
    parser.add_argument("--device", choices=["auto", "gpu", "cpu"], default="auto")
    parser.add_argument("--output-json", default="", help="Path to write JSON results")

    args = parser.parse_args()

    if not os.path.exists(args.audio):
        err = {"success": False, "error": f"Audio file not found: {args.audio}"}
        print(json.dumps(err), file=sys.stderr)
        sys.exit(1)

    try:
        if args.engine == "whisper":
            model_id = args.model or "openai/whisper-base"
            result = transcribe_whisper(args.audio, model_id, args.language, args.device)
        else: # default nemotron
            model_id = args.model or "nvidia/nemotron-3.5-asr-streaming-0.6b"
            result = transcribe_nemotron(args.audio, model_id, args.language, args.device, args.latency_mode)

        output_str = json.dumps(result, ensure_ascii=False, indent=2)
        if args.output_json:
            with open(args.output_json, "w", encoding="utf-8") as f:
                f.write(output_str)
        print(output_str)
        sys.exit(0)
    except Exception as e:
        err_res = {"success": False, "error": str(e)}
        print(json.dumps(err_res), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
