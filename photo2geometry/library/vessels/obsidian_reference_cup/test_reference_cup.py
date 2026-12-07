from __future__ import annotations

import unittest
from pathlib import Path

import numpy as np
from PIL import Image

from build_reference_cup_realism_v2 import OUT, TEXTURE_SIZE, lathe_mesh


class ObsidianReferenceCupTests(unittest.TestCase):
    def test_mesh_is_one_closed_component_with_reference_proportions(self):
        mesh, _ = lathe_mesh()
        self.assertTrue(mesh.is_watertight)
        self.assertTrue(mesh.is_winding_consistent)
        self.assertEqual(mesh.body_count, 1)
        self.assertAlmostEqual(float(mesh.extents[0]), 82.2, delta=0.35)
        self.assertAlmostEqual(float(mesh.extents[2]), 65.9, delta=0.35)

    def test_material_maps_exist_and_have_expected_dimensions(self):
        for name in (
            "reference_black_basecolor.png",
            "reference_normal.png",
            "reference_orm.png",
            "reference_microheight_16bit.png",
        ):
            path = OUT / name
            self.assertTrue(path.is_file(), f"missing {name}; run the generator first")
            with Image.open(path) as image:
                self.assertEqual(image.size, (TEXTURE_SIZE, TEXTURE_SIZE))

        with Image.open(OUT / "reference_orm.png") as image:
            orm = np.asarray(image)
        self.assertTrue(np.all(orm[:, :, 2] == 0), "ceramic must remain non-metallic")
        roughness_mean = float(orm[:, :, 1].mean()) / 255.0
        self.assertGreaterEqual(roughness_mean, 0.215)
        self.assertLessEqual(roughness_mean, 0.34)


if __name__ == "__main__":
    unittest.main()
