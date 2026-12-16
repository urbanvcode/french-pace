# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Verify the JSON-lines worker preserves French text on Windows code pages."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class SpeechWorkerEncodingTest(unittest.TestCase):
    def test_utf8_input_under_windows_code_page(self):
        worker = Path(__file__).resolve().parents[1] / "scripts" / "tts_worker.py"
        text = "nous devons nous y intéresser sérieusement. é è à œ © l’air\u00a0; cœur\u202f!\nDeuxième passage."
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "tts_worker.py").write_bytes(worker.read_bytes())
            (root / "tts_engine.py").write_text(
                "from pathlib import Path\n"
                "def run_edge(text, voice, speed, output, *args):\n"
                "    Path(output).write_text(text, encoding='utf-8')\n"
                "run_chatterbox = run_kokoro = run_piper = run_qwen = run_edge\n",
                encoding="utf-8",
            )
            engines = ("edge", "chatterbox", "kokoro", "piper", "qwen-0.6b", "qwen-1.7b")
            requests = [
                {"id": engine, "engine": engine, "text": text, "output": str(root / (engine + ".txt"))}
                for engine in engines
            ]
            result = subprocess.run(
                [sys.executable, str(root / "tts_worker.py")],
                input="".join(json.dumps(request, ensure_ascii=False) + "\n" for request in requests).encode("utf-8"),
                capture_output=True,
                env={**os.environ, "PYTHONIOENCODING": "cp1252"},
                timeout=10,
                check=True,
            )
            results = [json.loads(line) for line in result.stdout.decode("utf-8").splitlines()]
            self.assertEqual(len(results), len(engines))
            for message, engine in zip(results, engines):
                with self.subTest(engine=engine):
                    self.assertEqual(message["id"], engine)
                    self.assertTrue(message["result"]["success"])
                    self.assertEqual((root / (engine + ".txt")).read_text(encoding="utf-8"), text)


if __name__ == "__main__":
    unittest.main()
