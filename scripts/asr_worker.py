# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Persistent JSON-lines ASR worker. Models remain resident on GPU between requests."""

import json
import os
import sys

from asr_engine import transcribe_nemotron, transcribe_whisper

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")


def respond(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


for line in sys.stdin:
    request_id = None
    try:
        request = json.loads(line)
        request_id = request.get("id")
        audio_path = request["audio"]
        if not os.path.exists(audio_path):
            raise FileNotFoundError(f"Audio file not found: {audio_path}")
        engine = request.get("engine", "nemotron")
        model = request.get("model", "")
        language = request.get("language", "fr-FR")
        device = request.get("device", "gpu")
        if engine == "whisper":
            result = transcribe_whisper(audio_path, model or "openai/whisper-base", language, device)
        else:
            result = transcribe_nemotron(
                audio_path,
                model or "nvidia/nemotron-3.5-asr-streaming-0.6b",
                language,
                device,
                request.get("latencyMode", "realtime"),
            )
        respond({"id": request_id, "result": result})
    except Exception as exc:
        respond({"id": request_id, "result": {"success": False, "error": str(exc)}})
