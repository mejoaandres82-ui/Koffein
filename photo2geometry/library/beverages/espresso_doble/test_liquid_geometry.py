from __future__ import annotations

import unittest
from pathlib import Path

from liquid_geometry import (
    build_liquid_volume,
    inner_radius_at_height,
    load_profile_from_builder,
    mesh_is_watertight,
)

ROOT = Path(__file__).resolve().parents[4]
CUP_BUILDER = ROOT / "photo2geometry/library/vessels/obsidian_reference_cup/build_reference_cup_realism_v2.py"


class EspressoLiquidGeometryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.profile = load_profile_from_builder(CUP_BUILDER)

    def test_liquid_volume_is_closed_and_manifold(self):
        result = build_liquid_volume(self.profile, 7.4, 0.22)
        self.assertTrue(result["watertight"])
        self.assertTrue(mesh_is_watertight(result["faces"]))
        self.assertGreater(len(result["vertices"]), 9000)
        self.assertGreater(len(result["faces"]), 9000)

    def test_liquid_is_inside_the_shared_cup_profile(self):
        result = build_liquid_volume(self.profile, 7.4, 0.22)
        for radius_mm, z_mm in result["side_rings_mm"]:
            self.assertLess(radius_mm, inner_radius_at_height(self.profile, z_mm))
            self.assertGreater(radius_mm, 0.0)
        self.assertLess(result["edge_height_mm"], max(point[1] for point in self.profile))

    def test_provisional_fill_has_finite_positive_geometric_volume(self):
        result = build_liquid_volume(self.profile, 7.4, 0.22)
        self.assertGreater(result["estimated_volume_ml"], 0.0)
        self.assertLess(result["estimated_volume_ml"], 100.0)
        self.assertLess(result["top_height_mm"], max(point[1] for point in self.profile))

    def test_optional_meniscus_is_a_separate_control(self):
        flat = build_liquid_volume(self.profile, 7.4, 0.22, meniscus_rise_mm=0.0)
        curved = build_liquid_volume(self.profile, 7.4, 0.22, meniscus_rise_mm=0.18)
        self.assertAlmostEqual(flat["edge_height_mm"], flat["top_height_mm"])
        self.assertAlmostEqual(curved["edge_height_mm"] - curved["top_height_mm"], 0.18, places=6)

    def test_invalid_fill_ratio_is_rejected(self):
        for ratio in (0.0, 1.0, -0.2, 1.2):
            with self.subTest(ratio=ratio):
                with self.assertRaises(ValueError):
                    build_liquid_volume(self.profile, 7.4, ratio)

    def test_non_negative_surface_controls_are_required(self):
        with self.assertRaises(ValueError):
            build_liquid_volume(self.profile, 7.4, 0.22, radial_clearance_mm=-0.1)
        with self.assertRaises(ValueError):
            build_liquid_volume(self.profile, 7.4, 0.22, meniscus_rise_mm=-0.1)


if __name__ == "__main__":
    unittest.main()
