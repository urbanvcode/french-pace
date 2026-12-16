# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Persistent JSON-lines TTS worker. Neural models remain resident between requests."""

import json
import sys

from tts_engine import run_bark, run_chatterbox, run_edge, run_kokoro, run_piper, run_qwen

if hasattr(sys.stdout, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8")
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
        engine = request.get("engine", "chatterbox")
        common = (request["text"], request.get("voice", ""), float(request.get("speed", 1)), request["output"])
        if not engine.startswith("qwen-") and engine != "bark":
            respond({"id": request_id, "progress": {"stage": "synthesizing", "device": "remote" if engine in ("edge", "google") else "unknown"}})
        if engine == "chatterbox":
            run_chatterbox(*common, request.get("device", "gpu"), request.get("language", "fr"), float(request.get("exaggeration", .5)), float(request.get("cfgWeight", .5)), request.get("audioPrompt", ""))
        elif engine == "kokoro":
            run_kokoro(*common, request.get("device", "gpu"))
        elif engine == "piper":
            run_piper(*common, request.get("device", "gpu"))
        elif engine == "edge":
            run_edge(*common, request.get("language", "fr"), float(request.get("pitch", 0)))
        elif engine in ("qwen-0.6b", "qwen-1.7b"):
            run_qwen(*common, request.get("device", "gpu"), engine, request.get("instruct", ""), lambda progress: respond({"id": request_id, "progress": progress}), request.get("labControl") if request.get("scope") == "lab" else None)
        elif engine == "bark":
            run_bark(*common, request.get("device", "gpu"), lambda progress: respond({"id": request_id, "progress": progress}))
        else:
            raise ValueError(f"Unsupported engine: {engine}")
        respond({"id": request_id, "result": {"success": True, "engine": engine}})
    except Exception as exc:
        respond({"id": request_id, "result": {"success": False, "error": str(exc)}})
