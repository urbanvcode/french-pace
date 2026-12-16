# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Bark tokenizer compatibility and fixed preset reuse without GPU inference."""
import contextlib
import importlib.util
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location(
    "tts_engine", Path(__file__).resolve().parents[1] / "scripts" / "tts_engine.py"
)
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)


class BarkTests(unittest.TestCase):
    def test_bert_processor_skips_mistral_patch_and_presets_stay_distinct(self):
        processor = Mock(side_effect=lambda *args, **kw: SimpleNamespace(to=lambda _: {}))
        load_processor = Mock(return_value=processor)
        samples = Mock()
        samples.detach.return_value.float.return_value.cpu.return_value.numpy.return_value.reshape.return_value = [0.1, 0.2]
        model = Mock()
        model.to.return_value = model
        model.generate.return_value = samples
        model.generation_config.sample_rate = 24000
        load_model = Mock(return_value=model)
        seeds = []
        progress = []
        modules = {
            "torch": SimpleNamespace(
                cuda=SimpleNamespace(is_available=lambda: True, get_device_name=lambda _: "Test GPU"),
                float16="float16", float32="float32", manual_seed=seeds.append,
                inference_mode=contextlib.nullcontext,
                random=SimpleNamespace(fork_rng=lambda **kw: contextlib.nullcontext()),
            ),
            "numpy": SimpleNamespace(asarray=lambda value, **kw: value, float32="float32"),
            "soundfile": Mock(),
            "transformers": SimpleNamespace(
                AutoProcessor=SimpleNamespace(from_pretrained=load_processor),
                BarkModel=SimpleNamespace(from_pretrained=load_model),
            ),
            "huggingface_hub": SimpleNamespace(snapshot_download=lambda *args, **kw: "local-bark"),
            "huggingface_hub.errors": SimpleNamespace(LocalEntryNotFoundError=FileNotFoundError),
        }
        engine._BARK_CACHE.clear()
        with patch.dict(sys.modules, modules):
            for voice in ["bark-fr-0", "bark-fr-1", "bark-fr-2", "bark-fr-0"]:
                engine.run_bark("Bonjour.", voice, 1, "test.wav", "gpu", progress.append)
        load_processor.assert_called_once_with("local-bark", fix_mistral_regex=False)
        load_model.assert_called_once_with("local-bark", dtype="float16")
        self.assertEqual([call.kwargs["voice_preset"] for call in processor.call_args_list],
                         ["v2/fr_speaker_0", "v2/fr_speaker_1", "v2/fr_speaker_2", "v2/fr_speaker_0"])
        self.assertEqual(seeds, [4400, 4401, 4402, 4400])
        self.assertEqual(progress[0]["stage"], "loading_model")
        self.assertEqual(progress[2]["stage"], "synthesizing")
        self.assertTrue(all(item["deviceName"] == "Test GPU" for item in progress))


if __name__ == "__main__":
    unittest.main()
