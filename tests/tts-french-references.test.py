# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Regression checks for separate Qwen reference identities without GPU inference."""
import contextlib
import importlib.util
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location("tts_engine", Path(__file__).resolve().parents[1] / "scripts" / "tts_engine.py")
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)


class FrenchReferenceTests(unittest.TestCase):
    def test_anchored_voice_uses_its_saved_transcript_and_never_a_default_reference(self):
        with TemporaryDirectory() as directory:
            folder = Path(directory) / "data/audio/lab/voices"
            folder.mkdir(parents=True)
            stem = folder / "qwen-anchor-thomas"
            stem.with_suffix(".wav").write_bytes(b"reference")
            stem.with_suffix(".json").write_text(json.dumps({"voiceId": "qwen-anchor-thomas", "text": "Bonjour, je vous écoute."}), encoding="utf-8")
            with patch.object(engine, "__file__", str(Path(directory) / "scripts/tts_engine.py")):
                self.assertEqual(engine.qwen_french_reference("qwen-anchor-thomas"), (str(stem) + ".wav", "Bonjour, je vous écoute."))
                with self.assertRaises(FileNotFoundError):
                    engine.qwen_french_reference("qwen-anchor-claire")
                with self.assertRaisesRegex(ValueError, "Unknown anchored"):
                    engine.qwen_french_reference("qwen-anchor-missing")

    def test_natural_expressive_keeps_preset_and_seed_with_short_french_direction(self):
        model = Mock()
        model.generate_custom_voice.return_value = ([[0.1, 0.2]], 24000)
        seeds = []
        torch = SimpleNamespace(cuda=SimpleNamespace(is_available=lambda: False), float32="float32",
                                inference_mode=contextlib.nullcontext, manual_seed=seeds.append,
                                random=SimpleNamespace(fork_rng=lambda **kw: contextlib.nullcontext()))
        array = SimpleNamespace(reshape=lambda _: [0.1, 0.2])
        modules = {"torch": torch, "numpy": SimpleNamespace(asarray=lambda *args, **kw: array, float32="float32"),
                   "soundfile": Mock(), "qwen_tts": SimpleNamespace(Qwen3TTSModel=SimpleNamespace(from_pretrained=lambda *args, **kw: model))}
        engine._QWEN_CACHE.clear()
        with patch.dict(sys.modules, modules), patch.object(engine, "qwen_model_source", side_effect=lambda name: name):
            for voice, text in [("vivian", "Bonjour."), ("ryan", "Je vous écoute."), ("vivian", "Merci beaucoup.")]:
                engine.run_qwen(text, f"qwen-natural-{voice}", 1, "test.wav", "cpu", instruct="Conversation quotidienne, voix posée.")
        self.assertEqual(seeds[0], seeds[2])
        self.assertNotEqual(seeds[0], seeds[1])
        self.assertEqual([call.kwargs["speaker"] for call in model.generate_custom_voice.call_args_list], ["vivian", "ryan", "vivian"])
        for call in model.generate_custom_voice.call_args_list:
            self.assertEqual(call.kwargs["language"], "French")
            self.assertIn("intonation légère", call.kwargs["instruct"])
            self.assertNotIn("lively pace", call.kwargs["instruct"])
        model.generate_voice_design.assert_not_called()

    def test_guided_natural_sampling_is_bounded_and_retries_keep_the_same_speaker(self):
        model = Mock()
        model.generate_custom_voice.return_value = ([[0.1, 0.2]], 24000)
        seeds = []
        torch = SimpleNamespace(cuda=SimpleNamespace(is_available=lambda: False), float32="float32",
                                inference_mode=contextlib.nullcontext, manual_seed=seeds.append,
                                random=SimpleNamespace(fork_rng=lambda **kw: contextlib.nullcontext()))
        array = SimpleNamespace(reshape=lambda _: [0.1, 0.2])
        modules = {"torch": torch, "numpy": SimpleNamespace(asarray=lambda *args, **kw: array, float32="float32"),
                   "soundfile": Mock(), "qwen_tts": SimpleNamespace(Qwen3TTSModel=SimpleNamespace(from_pretrained=lambda *args, **kw: model))}
        engine._QWEN_CACHE.clear()
        with patch.dict(sys.modules, modules), patch.object(engine, "qwen_model_source", side_effect=lambda name: name):
            for take in [0, 1, 0]:
                engine.run_qwen("Je vous écoute.", "qwen-natural-ryan", 1, "test.wav", "cpu", instruct="Voix parlée, rythme habituel.",lab_control={"steady":True,"take":take})
        self.assertEqual(seeds[0],seeds[2])
        self.assertNotEqual(seeds[0],seeds[1])
        for call in model.generate_custom_voice.call_args_list:
            self.assertEqual(call.kwargs["speaker"],"ryan")
            self.assertEqual(call.kwargs["language"],"French")
            self.assertEqual(call.kwargs["temperature"],.65)
            self.assertEqual(call.kwargs["subtalker_temperature"],.7)

    def test_designed_voices_keep_identity_separate_from_scene_emotion(self):
        worried = engine.qwen_design_direction("qwen-design-claire", "Sound mildly concerned about the late arrival.", .95)
        relieved = engine.qwen_design_direction("qwen-design-claire", "Sound quietly relieved that reception will wait.", .95)
        other = engine.qwen_design_direction("qwen-design-ines", "Sound mildly concerned about the late arrival.", .95)
        self.assertEqual(worried.split("DELIVERY:")[0], relieved.split("DELIVERY:")[0])
        self.assertNotEqual(worried.split("DELIVERY:")[0], other.split("DELIVERY:")[0])
        self.assertIn("concerned", worried)
        self.assertIn("relieved", relieved)
        self.assertIn("never theatrical", worried)

    def test_designed_engine_really_forwards_emotions_to_voice_design_not_base_cloning(self):
        model = Mock()
        model.generate_voice_design.return_value = ([[0.1, 0.2]], 24000)
        seeds = []
        torch = SimpleNamespace(cuda=SimpleNamespace(is_available=lambda: False), float32="float32",
                                inference_mode=contextlib.nullcontext, manual_seed=seeds.append,
                                random=SimpleNamespace(fork_rng=lambda **kw: contextlib.nullcontext()))
        array = SimpleNamespace(reshape=lambda _: [0.1, 0.2])
        modules = {"torch": torch, "numpy": SimpleNamespace(asarray=lambda *args, **kw: array, float32="float32"),
                   "soundfile": Mock(), "qwen_tts": SimpleNamespace(Qwen3TTSModel=SimpleNamespace(from_pretrained=lambda *args, **kw: model))}
        engine._QWEN_CACHE.clear()
        with patch.dict(sys.modules, modules), patch.object(engine, "qwen_model_source", side_effect=lambda name: name):
            for voice, emotion in [("claire", "Concerned about arrival."), ("claire", "Relieved by the solution."), ("ines", "Welcoming.")]:
                engine.run_qwen("Bonjour.", f"qwen-design-{voice}", 1, "test.wav", "cpu", instruct=emotion)
        self.assertEqual(model.generate_voice_design.call_count, 3)
        model.generate_voice_clone.assert_not_called()
        model.generate_custom_voice.assert_not_called()
        directions = [call.kwargs["instruct"] for call in model.generate_voice_design.call_args_list]
        self.assertIn("Concerned about arrival.", directions[0])
        self.assertIn("Relieved by the solution.", directions[1])
        self.assertEqual(seeds[0], seeds[1])
        self.assertNotEqual(seeds[0], seeds[2])
        for call in model.generate_voice_design.call_args_list:
            self.assertEqual(call.kwargs["language"], "French")

    def test_reference_prompts_are_cached_per_identity_not_shared_between_speakers(self):
        model = Mock()
        model.create_voice_clone_prompt.side_effect = lambda **kw: kw["ref_audio"]
        model.generate_voice_clone.return_value = ([[0.1, 0.2]], 24000)
        torch = SimpleNamespace(
            cuda=SimpleNamespace(is_available=lambda: False), float32="float32",
            inference_mode=contextlib.nullcontext,
        )
        array = SimpleNamespace(reshape=lambda _: [0.1, 0.2])
        numpy = SimpleNamespace(asarray=lambda *args, **kwargs: array, float32="float32")
        soundfile = Mock()
        modules = {"torch": torch, "numpy": numpy, "soundfile": soundfile,
                   "qwen_tts": SimpleNamespace(Qwen3TTSModel=SimpleNamespace(from_pretrained=lambda *args, **kw: model))}
        engine._QWEN_CACHE.clear()
        with patch.dict(sys.modules, modules), patch.object(engine.os.path, "exists", return_value=True), \
             patch.object(engine, "qwen_model_source", side_effect=lambda name: name), \
             patch.object(engine, "qwen_french_reference", side_effect=lambda voice: (voice + ".mp3", "Bonjour.")):
            for voice in ["qwen-fr-charline", "qwen-fr-henri", "qwen-fr-charline"]:
                engine.run_qwen("Parfait, je vous écoute.", voice, 1, "test.wav", "cpu")
        self.assertEqual(model.create_voice_clone_prompt.call_count, 2)
        self.assertEqual([call.kwargs["voice_clone_prompt"] for call in model.generate_voice_clone.call_args_list],
                         ["qwen-fr-charline.mp3", "qwen-fr-henri.mp3", "qwen-fr-charline.mp3"])
        for call in model.generate_voice_clone.call_args_list:
            self.assertEqual(call.kwargs["language"], "French")
            self.assertNotIn("instruct", call.kwargs)
        for call in model.create_voice_clone_prompt.call_args_list:
            self.assertFalse(call.kwargs["x_vector_only_mode"])
            self.assertEqual(call.kwargs["ref_text"], "Bonjour.")

    def test_unknown_native_profile_never_falls_back_to_a_female_reference(self):
        with self.assertRaisesRegex(ValueError, "Unknown francophone"):
            engine.qwen_french_reference("qwen-fr-unknown")


if __name__ == "__main__":
    unittest.main()
