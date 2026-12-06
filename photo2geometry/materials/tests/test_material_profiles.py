"""Pure-Python tests for ceramic finish profiles (no Blender required)."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT))

from photo2geometry.materials.material_profiles import (
    MaterialProfileError,
    load_variant_profile,
    srgb_to_linear,
    validate_variant_profile,
)

MATERIALS_ROOT = REPO_ROOT / "photo2geometry" / "materials"
PROFILE_PATH = MATERIALS_ROOT / "ceramic_finish_variants.v0.1.0.json"
PBR_RECIPE_PATH = (
    REPO_ROOT / "photo2geometry" / "library" / "vessels"
    / "mug_with_handle" / "pbr_shader_recipe.json"
)


class TestCeramicFinishProfiles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.profile = load_variant_profile(PROFILE_PATH)
        cls.by_id = {item["variant_id"]: item for item in cls.profile["variants"]}
        cls.current_pbr = json.loads(PBR_RECIPE_PATH.read_text(encoding="utf-8"))

    def test_profile_validates(self):
        validate_variant_profile(self.profile)

    def test_all_four_comparison_variants_exist(self):
        self.assertEqual(
            set(self.by_id),
            {"control_existing", "glossy", "satin", "matte"},
        )

    def test_existing_control_inherits_canonical_recipe(self):
        control = self.by_id["control_existing"]
        self.assertTrue(control["inherit_current_pbr_recipe"])
        current = next(
            item for item in self.current_pbr["materials"]
            if item["material_id"] == control["material_id"]
        )
        self.assertAlmostEqual(current["roughness"], 0.22)
        self.assertAlmostEqual(current["coat_weight"], 0.12)
        self.assertAlmostEqual(current["coat_roughness"], 0.18)

    def test_finish_variants_are_distinct(self):
        roughness = {
            key: self.by_id[key]["base_roughness"]
            for key in ("glossy", "satin", "matte")
        }
        self.assertEqual(len(set(roughness.values())), 3)
        self.assertLess(roughness["glossy"], roughness["matte"])
        self.assertLess(roughness["satin"], roughness["matte"])

    def test_all_ceramic_variants_are_non_metallic(self):
        for key in ("glossy", "satin", "matte"):
            self.assertEqual(self.by_id[key]["metallic"], 0.0)

    def test_all_variants_share_one_base_colour(self):
        self.assertEqual(self.profile["base_color_srgb"], [0.82, 0.82, 0.79])

    def test_microtexture_feature_scale_matches_noise_scale(self):
        micro = self.profile["microtexture"]
        product = micro["physical_feature_scale_m"] * micro["noise_scale_per_meter"]
        self.assertAlmostEqual(product, 1.0, places=8)
        self.assertLess(micro["bump_distance_m"], micro["physical_feature_scale_m"])

    def test_matter_library_candidate_is_not_auto_approved(self):
        glossy = self.by_id["glossy"]
        self.assertEqual(glossy["source_type"], "library_candidate")
        self.assertEqual(glossy["source_reference"]["upstream_status"], "draft")
        self.assertFalse(glossy["source_reference"]["calibrated_to_koffein"])
        self.assertTrue(self.profile["comparison"]["do_not_auto_promote_candidate"])

    def test_srgb_conversion(self):
        linear = srgb_to_linear([0.0, 0.04045, 1.0])
        self.assertEqual(linear[0], 0.0)
        self.assertAlmostEqual(linear[1], 0.04045 / 12.92)
        self.assertEqual(linear[2], 1.0)

    def test_invalid_metallic_ceramic_is_rejected(self):
        broken = json.loads(json.dumps(self.profile))
        satin = next(item for item in broken["variants"] if item["variant_id"] == "satin")
        satin["metallic"] = 0.25
        with self.assertRaises(MaterialProfileError):
            validate_variant_profile(broken)


if __name__ == "__main__":
    unittest.main()
