"""Portable tests for the Koffein JSON-driven Blender scene builder."""
import importlib.util
import json
import pathlib
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "build_product_scene.py"
ROOT = SCRIPT.parents[2]
MODULE_SPEC = importlib.util.spec_from_file_location("koffein_scene_builder", SCRIPT)
BUILDER = importlib.util.module_from_spec(MODULE_SPEC)
MODULE_SPEC.loader.exec_module(BUILDER)


def fixture():
    return {
        "schema_version": "1.0.0",
        "document_type": "koffein_product_3d_scene_spec",
        "product_id": "espresso_doble",
        "product_archetype": "espresso_beverage",
        "asset_id": "KOF-3D-ESPRESSO_DOBLE",
        "product": {"id": "espresso_doble", "name": "Espresso doble", "category_id": "barra"},
        "reference_contract": {"reference_images": [], "reference_roles": {}},
        "geometry": {"parts": {
            "vessel": {"profile_curve": None, "dimensions_mm": None},
            "espresso_liquid": {"fill_height_ratio": None, "interior_floor_z_mm": None},
            "crema": {"visibility": "pending"}
        }},
        "materials": {"vessel": {}, "espresso_liquid": {}, "crema": {}},
        "scene": {},
        "image_deliverables": {
            "editorial_hero": {"file": "hero.png"},
            "three_zone_lookbook": {"exact_zone_count": 3}
        },
        "quality_assurance": {}
    }


class SceneSpecValidationTests(unittest.TestCase):
    def test_current_espresso_spec_passes_portable_validation(self):
        spec = BUILDER.load_json(ROOT / "catalog/3d-scenes/espresso_doble.scene.json")
        self.assertEqual(BUILDER.validate_spec(spec, "validate", ROOT), [])

    def test_unresolved_scene_is_accepted_for_validation_but_not_final(self):
        spec = fixture()
        self.assertEqual(BUILDER.validate_spec(spec, "validate"), [])
        errors = BUILDER.validate_spec(spec, "final")
        self.assertTrue(any("profile_curve is unresolved" in item for item in errors))
        self.assertTrue(any("approved reference image" in item for item in errors))

 
    def test_japanese_cup_scene_is_valid_as_concept_without_photos(self):
        spec = BUILDER.load_json(ROOT / "catalog/3d-scenes/espresso_doble.scene.json")
        self.assertEqual(spec["reference_contract"]["reference_images"], [])
        self.assertEqual(BUILDER.validate_spec(spec, "concept", ROOT), [])
        final_errors = BUILDER.validate_spec(spec, "final", ROOT)
        self.assertTrue(any("approved reference image" in item for item in final_errors))

    def test_concept_rejects_missing_parametric_identity_boundary(self):
        spec = BUILDER.load_json(ROOT / "catalog/3d-scenes/espresso_doble.scene.json")
        spec["geometry"]["parts"]["vessel"]["status"] = "measured_koffein_product"
        errors = BUILDER.validate_spec(spec, "concept", ROOT)
        self.assertTrue(any("non-identity design-profile status" in item for item in errors))

    def test_concept_rejects_missing_provisional_dimension(self):
        spec = BUILDER.load_json(ROOT / "catalog/3d-scenes/espresso_doble.scene.json")
        spec["geometry"]["parts"]["vessel"]["dimensions_mm"]["height_mm"] = None
        errors = BUILDER.validate_spec(spec, "concept", ROOT)
        self.assertTrue(any("height_mm" in item for item in errors))

    def test_final_mode_accepts_resolved_contract_with_approved_source(self):
        spec = fixture()
        spec["geometry"]["parts"]["vessel"] = {
            "profile_curve": [[0, 0], [20, 0], [22, 2], [22, 60], [20, 60], [18, 5], [0, 5]],
            "dimensions_mm": {"height_mm": 60, "max_diameter_mm": 44}
        }
        spec["geometry"]["parts"]["espresso_liquid"]["fill_height_ratio"] = 0.72
        spec["geometry"]["parts"]["espresso_liquid"]["interior_floor_z_mm"] = 5
        spec["reference_contract"]["reference_images"] = [
            {"path": "approved/espresso-front.jpg", "approval_status": "approved"}
        ]
        spec["materials"]["vessel"] = {
            "material_type": "ceramic",
            "base_color_srgb": "#F3E9DF",
            "roughness": 0.32
        }
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / "approved").mkdir()
            (root / "approved" / "espresso-front.jpg").write_bytes(b"test-placeholder")
            self.assertEqual(BUILDER.validate_spec(spec, "final", root), [])

    def test_final_mode_rejects_unimplemented_archetype(self):
        spec = fixture()
        spec["product_archetype"] = "espresso_milk_beverage"
        errors = BUILDER.validate_spec(spec, "final")
        self.assertTrue(any("no Blender builder adapter is implemented" in item for item in errors))

    def test_invalid_profile_point_is_rejected(self):
        spec = fixture()
        spec["geometry"]["parts"]["vessel"]["profile_curve"] = [
            [0, 0], ["wide", 12], [20, 0], [22, 2], [0, 5]
        ]
        errors = BUILDER.validate_spec(spec, "validate")
        self.assertTrue(any("Invalid vessel profile point" in item for item in errors))

    def test_fill_ratio_requires_interior_floor(self):
        spec = fixture()
        spec["geometry"]["parts"]["espresso_liquid"]["fill_height_ratio"] = 0.7
        errors = BUILDER.validate_spec(spec, "validate")
        self.assertTrue(any("interior_floor_z_mm is required" in item for item in errors))

    def test_lookbook_requires_exactly_three_zones(self):
        spec = fixture()
        spec["image_deliverables"]["three_zone_lookbook"]["exact_zone_count"] = 4
        errors = BUILDER.validate_spec(spec, "validate")
        self.assertTrue(any("exact_zone_count must equal 3" in item for item in errors))


class GeometryMetricsTests(unittest.TestCase):
    class Polygon:
        def __init__(self, vertices, material_index=0, area=0.5, normal=(0.0, 0.0, 1.0)):
            self.vertices = vertices
            self.material_index = material_index
            self.area = area
            self.normal = normal

    class Mesh:
        def __init__(self):
            self.vertices = [object() for _ in range(5)]
            self.polygons = [
                GeometryMetricsTests.Polygon((0, 1, 2), material_index=0),
                GeometryMetricsTests.Polygon((0, 1, 2, 3), material_index=1, area=0.0)
            ]
            self.materials = [object(), object()]
            self.uv_layers = []

    class Object:
        def __init__(self):
            self.name = "test_mesh"
            self.type = "MESH"
            self.data = GeometryMetricsTests.Mesh()
            self.dimensions = (0.07, 0.07, 0.056)

    def test_mesh_metrics_are_reported_without_claiming_intersection_qa(self):
        metrics = BUILDER.collect_geometry_metrics([self.Object()])
        self.assertEqual(metrics["mesh_object_count"], 1)
        self.assertEqual(metrics["vertex_count"], 5)
        self.assertEqual(metrics["polygon_count"], 2)
        self.assertEqual(metrics["triangle_count_estimate"], 3)
        self.assertEqual(metrics["material_slot_count"], 2)
        self.assertEqual(metrics["estimated_draw_calls"], 2)
        self.assertEqual(metrics["degenerate_face_count"], 1)
        self.assertTrue(metrics["normal_vectors_finite_and_nonzero"])
        self.assertEqual(metrics["self_intersections"], "not_evaluated_requires_dedicated_collision_or_mesh_intersection_test")

    def test_glb_container_header_and_declared_length_are_checked(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "valid.glb"
            path.write_bytes(b"glTF" + (2).to_bytes(4, "little") + (12).to_bytes(4, "little"))
            valid = BUILDER.inspect_glb_container(path)
            self.assertEqual(valid["status"], "valid_container_header")
            self.assertTrue(valid["length_matches_file"])
            path.write_bytes(b"glTF" + (2).to_bytes(4, "little") + (13).to_bytes(4, "little"))
            invalid = BUILDER.inspect_glb_container(path)
            self.assertEqual(invalid["status"], "invalid_container_header")
            self.assertFalse(invalid["length_matches_file"])

    def test_missing_glb_is_not_reported_as_valid(self):
        with tempfile.TemporaryDirectory() as directory:
            result = BUILDER.inspect_glb_container(pathlib.Path(directory) / "missing.glb")
            self.assertEqual(result["status"], "missing")



if __name__ == "__main__":
    unittest.main()
