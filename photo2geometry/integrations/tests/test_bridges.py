from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from photo2geometry.integrations.materialcreator_bridge import (
    MaterialCreatorError,
    build_map_manifest,
    discover_blender_maps,
)
from photo2geometry.integrations.open_painter_bridge import (
    OpenPainterBridgeError,
    create_open_painter_document,
    srgb_to_linear,
)
from photo2geometry.integrations.colmap_bridge import (
    ColmapBridgeError,
    list_input_images,
)


class TestExternalBridges(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.profile = json.loads(
            (Path(__file__).parents[2] / "materials" / "ceramic_finish_variants.v0.1.0.json").read_text(encoding="utf-8")
        )

    def test_srgb_converter(self):
        values = srgb_to_linear([0.0, 0.04045, 1.0])
        self.assertEqual(values[0], 0.0)
        self.assertAlmostEqual(values[1], 0.04045 / 12.92)
        self.assertEqual(values[2], 1.0)

    def test_open_painter_document_has_valid_fill_layer(self):
        document = create_open_painter_document(self.profile, "glossy")
        self.assertEqual(document["format_version"], 1)
        self.assertEqual(document["layers"][0]["type"], "FILL")
        channel_ids = {item["channel"] for item in document["layers"][0]["channels"]}
        self.assertTrue({"BASE_COLOR", "ROUGHNESS", "METALLIC"}.issubset(channel_ids))
        self.assertEqual(document["surface"]["ior"], 1.5)
        self.assertEqual(document["surface"]["coat_weight"], 1.0)
        self.assertEqual(document["photo2geometry_provenance"]["source_profile_version"], "0.1.0")

    def test_open_painter_rejects_unresolved_control_variant(self):
        with self.assertRaises(OpenPainterBridgeError):
            create_open_painter_document(self.profile, "control_existing")

    def test_open_painter_preserves_non_metallic_ceramic(self):
        broken = json.loads(json.dumps(self.profile))
        variant = next(v for v in broken["variants"] if v["variant_id"] == "matte")
        variant["metallic"] = 0.2
        with self.assertRaises(OpenPainterBridgeError):
            create_open_painter_document(broken, "matte")

    def test_materialcreator_map_discovery_and_provenance(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            for suffix in ("BaseColor", "Normal_GL", "Roughness", "AO"):
                (out / f"ceramic_{suffix}.png").write_bytes(b"test-map")
            graph = out / "ceramic.mcgraph"
            graph.write_text("{}", encoding="utf-8")
            maps = discover_blender_maps(out, "ceramic")
            self.assertEqual(maps["base_color"]["color_space"], "sRGB")
            self.assertEqual(maps["normal"]["color_space"], "Non-Color")
            manifest = build_map_manifest(graph, out, resolution=2048, maps=maps)
            self.assertTrue(manifest["required_maps_present"])
            self.assertEqual(manifest["normal_map_convention"], "OpenGL_Y_plus")

    def test_materialcreator_requires_base_color_map(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            graph = out / "ceramic.mcgraph"
            graph.write_text("{}", encoding="utf-8")
            with self.assertRaises(MaterialCreatorError):
                build_map_manifest(graph, out, resolution=2048, maps={})

    def test_colmap_preflight_rejects_single_image(self):
        with tempfile.TemporaryDirectory() as temp:
            image_dir = Path(temp)
            (image_dir / "one.jpg").write_bytes(b"a")
            with self.assertRaises(ColmapBridgeError):
                list_input_images(image_dir)

    def test_colmap_preflight_accepts_stereo_pair(self):
        with tempfile.TemporaryDirectory() as temp:
            image_dir = Path(temp)
            for index in range(2):
                (image_dir / f"{index}.jpg").write_bytes(b"a")
            self.assertEqual(len(list_input_images(image_dir)), 2)


if __name__ == "__main__":
    unittest.main()
