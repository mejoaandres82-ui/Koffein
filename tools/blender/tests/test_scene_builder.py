"""Unit tests for the Koffein Blender scene builder's portable JSON validation."""
import importlib.util
import pathlib
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "build_product_scene.py"
MODULE_SPEC = importlib.util.spec_from_file_location("koffein_scene_builder", SCRIPT)
BUILDER = importlib.util.module_from_spec(MODULE_SPEC)
MODULE_SPEC.loader.exec_module(BUILDER)


def fixture():
    return {
        "schema_version": "1.0.0",
        "product_id": "espresso_doble",
        "asset_id": "KOF-3D-ESPRESSO_DOBLE",
        "geometry": {
            "parts": {
                "vessel": {"profile_curve": None, "dimensions_mm": None},
                "espresso_liquid": {"fill_height_ratio": None}
            }
        },
        "materials": {},
        "scene": {},
        "image_deliverables": {
            "editorial_hero": {"file": "hero.png"},
            "three_zone_lookbook": {"exact_zone_count": 3}
        }
    }


class SceneSpecValidationTests(unittest.TestCase):
    def test_preview_contract_accepts_current_unresolved_scene(self):
        self.assertEqual(BUILDER.validate_spec(fixture(), "validate"), [])

    def test_final_mode_blocks_unresolved_vessel_and_references(self):
        errors = BUILDER.validate_spec(fixture(), "final")
        self.assertTrue(any("profile_curve is unresolved" in item for item in errors))
        self.assertTrue(any("approved reference_images" in item for item in errors))

    def test_final_mode_accepts_resolved_contract(self):
        spec = fixture()
        spec["geometry"]["parts"]["vessel"] = {
            "profile_curve": [[0, 0], [20, 0], [22, 2], [22, 60], [20, 60], [18, 5], [0, 5]],
            "dimensions_mm": {"height_mm": 60, "max_diameter_mm": 44}
        }
        spec["geometry"]["parts"]["espresso_liquid"]["fill_height_ratio"] = 0.72
        spec["reference_contract"] = {
            "reference_images": [
                {"path": "assets/product-intake/approved/espresso-front.jpg", "approval_status": "approved"}
            ]
        }
        self.assertEqual(BUILDER.validate_spec(spec, "final"), [])

    def test_invalid_profile_point_is_rejected(self):
        spec = fixture()
        spec["geometry"]["parts"]["vessel"]["profile_curve"] = [[0, 0], ["wide", 12], [20, 0], [22, 2], [0, 5]]
        errors = BUILDER.validate_spec(spec, "validate")
        self.assertTrue(any("Invalid vessel profile point" in item for item in errors))

    def test_lookbook_requires_three_zones(self):
        spec = fixture()
        spec["image_deliverables"]["three_zone_lookbook"]["exact_zone_count"] = 4
        errors = BUILDER.validate_spec(spec, "validate")
        self.assertTrue(any("exact_zone_count must equal 3" in item for item in errors))


if __all__ if False else False:
    pass


if __name__ == "__main__":
    unittest.main()
