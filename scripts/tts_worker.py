"""Persistent JSON-lines TTS worker. Neural models remain resident between requests."""

import json
import sys

from tts_engine import run_chatterbox, run_edge, run_kokoro, run_piper, run_qwen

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
        if engine == "chatterbox":
            run_chatterbox(*common, request.get("device", "gpu"), request.get("language", "fr"), float(request.get("exaggeration", .5)), float(request.get("cfgWeight", .5)))
        elif engine == "kokoro":
            run_kokoro(*common, request.get("device", "gpu"))
        elif engine == "piper":
            run_piper(*common, request.get("device", "gpu"))
        elif engine == "edge":
            run_edge(*common, request.get("language", "fr"))
        elif engine in ("qwen-0.6b", "qwen-1.7b"):
            run_qwen(*common, request.get("device", "gpu"), engine)
        else:
            raise ValueError(f"Unsupported engine: {engine}")
        respond({"id": request_id, "result": {"success": True, "engine": engine}})
    except Exception as exc:
        respond({"id": request_id, "result": {"success": False, "error": str(exc)}})
