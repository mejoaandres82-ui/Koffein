import json, math, unittest
from pathlib import Path
from collections import Counter
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[4]
ASSET = ROOT / "library" / "vessels" / "tall_glass"
SCHEMA = ROOT / "schemas" / "parameter.schema.json"

def read(name):
    return json.loads((ASSET / name).read_text(encoding="utf-8"))

class TallGlassMigrationTests(unittest.TestCase):
    def test_72_legacy_records_migrated_and_ids_unique(self):
        reg=read("parameter_registry.json")
        self.assertEqual(len(reg["parameters"]),72)
        ids=[x["parameter_id"] for x in reg["parameters"]]
        self.assertEqual(len(ids),len(set(ids)))

    def test_parameter_schema_all_records(self):
        reg=read("parameter_registry.json")
        schema=json.loads(SCHEMA.read_text(encoding="utf-8"))
        validator=Draft202012Validator(schema)
        errors=[]
        for item in reg["parameters"]:
            errors.extend(validator.iter_errors(item))
        self.assertEqual(errors,[],"; ".join(e.message for e in errors[:8]))

    def test_all_evidence_ids_resolve(self):
        reg=read("parameter_registry.json")
        ev=read("evidence_register.json")
        ids={x["evidence_id"] for x in ev["evidence"]}
        missing={e for p in reg["parameters"] for e in p["evidence_ids"] if e not in ids}
        self.assertEqual(missing,set())

    def test_all_dependencies_and_relationships_resolve(self):
        reg=read("parameter_registry.json")
        local={p["parameter_id"] for p in reg["parameters"]}
        glob={p["parameter_id"] for p in json.loads((ROOT/"catalog"/"parameter_registry_global.json").read_text())["parameters"]}
        ctx={p["input_id"] for p in reg["context_inputs"]}
        for p in reg["parameters"]:
            for dep in p["dependencies"]: self.assertIn(dep,local|glob)
            for rel in p["relationships"]:
                valid=local if rel["ref_type"]=="parameter" else glob if rel["ref_type"]=="global_parameter" else ctx
                self.assertIn(rel["ref_id"],valid)

    def test_dependency_normalization_has_no_unresolved_edges(self):
        d=read("dependency_normalization.json")
        self.assertEqual(d["legacy_edge_count"],212)
        self.assertEqual(d["resolved_edge_count"],212)
        self.assertEqual(d["unresolved_edge_count"],0)
        self.assertTrue(d["acyclic_computational_graph"])

    def test_evidence_schema_and_architecture_schema(self):
        from jsonschema import Draft202012Validator
        ev_schema=json.loads((ROOT / "schemas" / "evidence.schema.json").read_text(encoding="utf-8"))
        ev=read("evidence_register.json")
        for item in ev["evidence"]: Draft202012Validator(ev_schema).validate(item)
        arch_schema=json.loads((ROOT / "schemas" / "archetype.schema.json").read_text(encoding="utf-8"))
        arch=json.loads((ASSET / "architecture_recipe.json").read_text(encoding="utf-8"))
        Draft202012Validator(arch_schema).validate(arch)

    def test_geometry_profile_structure_and_finite_values(self):
        geo=read("geometry_recipe.json")
        points=geo["profile"]["points"]
        self.assertEqual(len(points),25)
        self.assertEqual(points[0]["radius_mm"],0.0)
        self.assertEqual(points[-1]["radius_mm"],0.0)
        for p in points:
            self.assertTrue(math.isfinite(p["radius_mm"]))
            self.assertTrue(math.isfinite(p["height_mm"]))
            self.assertGreaterEqual(p["radius_mm"],0)

    def test_computational_graph_acyclic(self):
        reg=read("parameter_registry.json")
        graph={p["parameter_id"]:set(p["dependencies"]) for p in reg["parameters"]}
        visiting=set(); visited=set()
        def visit(n):
            if n in visiting: raise AssertionError("cycle at "+n)
            if n in visited: return
            visiting.add(n)
            for d in graph[n]:
                if d in graph: visit(d)
            visiting.remove(n); visited.add(n)
        for n in graph: visit(n)

    def test_ior_has_material_grade_uncertainty_not_exact_truth(self):
        reg=read("parameter_registry.json")
        p=next(x for x in reg["parameters"] if x["parameter_id"]=="OPT_IOR")
        self.assertEqual(p["source_class"],"material_preset")
        self.assertAlmostEqual(p["value"],1.515)
        self.assertAlmostEqual(p["uncertainty_model"]["lower"],1.515)
        self.assertAlmostEqual(p["uncertainty_model"]["upper"],1.525)

    def test_taper_reconciles_profile_dimensions(self):
        reg=read("parameter_registry.json")
        p={x["parameter_id"]:x for x in reg["parameters"]}
        expected=math.degrees(math.atan(((p["GEO_DIAMETER_RIM"]["value"]-p["GEO_DIAMETER_BASE"]["value"])/2)/p["GEO_HEIGHT"]["value"]))
        self.assertAlmostEqual(p["GEO_TAPER"]["value"],expected,places=6)

    def test_unknown_and_not_applicable_values_are_null(self):
        reg=read("parameter_registry.json")
        for p in reg["parameters"]:
            if p["status"] in {"unknown","not_applicable"}: self.assertIsNone(p["value"],p["parameter_id"])

    def test_legacy_provenance_is_preserved(self):
        reg=read("parameter_registry.json")
        for p in reg["parameters"]:
            self.assertIn("legacy_starter_value",p["provenance"])
            self.assertIn("legacy_provenance_policy",p["provenance"])

if __name__=="__main__": unittest.main()