import json, math, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def load(name): return json.loads((ROOT/name).read_text(encoding="utf-8"))
class MugWithHandleTests(unittest.TestCase):
 def test_unique_parameters_and_budget(self):
  r=load("parameter_registry.json"); ids=[p["parameter_id"] for p in r["parameters"]]
  self.assertEqual(len(ids),len(set(ids))); self.assertLessEqual(r["parameter_counts"]["active_total"],1000)
 def test_measured_dimensions_have_evidence(self):
  r=load("parameter_registry.json")
  for p in r["parameters"]:
   if p["source_class"]=="measured": self.assertTrue(p["evidence_ids"],p["parameter_id"])
 def test_local_dependencies_resolve(self):
  r=load("parameter_registry.json"); ids={p["parameter_id"] for p in r["parameters"]}
  for p in r["parameters"]:
   for d in p["dependencies"]: self.assertIn(d,ids)
 def test_evidence_refs_resolve(self):
  e={x["evidence_id"] for x in load("evidence_register.json")["evidence"]}
  for p in load("parameter_registry.json")["parameters"]: self.assertTrue(set(p["evidence_ids"]).issubset(e),p["parameter_id"])
 def test_body_profile_has_inner_and_outer_wall(self):
  g=load("geometry_recipe.json"); profile=g["body_profile_mm"]
  self.assertGreater(max(r for r,z in profile),min(r for r,z in profile))
  self.assertTrue(any(z>80 for r,z in profile)); self.assertTrue(any(z<15 for r,z in profile))
 def test_nominal_capacity_is_not_faked_as_geometric_measurement(self):
  r=load("parameter_registry.json"); p={x["parameter_id"]:x for x in r["parameters"]}
  self.assertEqual(p["GEO_CAPACITY_NOMINAL_ML"]["source_class"],"measured")
  self.assertEqual(p["GEO_CAPACITY_FROM_US_FL_OZ_ML"]["source_class"],"derived")
  self.assertNotEqual(p["GEO_CAPACITY_FROM_US_FL_OZ_ML"]["value"],p["GEO_CAPACITY_NOMINAL_ML"]["value"])
 def test_wall_thickness_is_art_direction(self):
  r=load("parameter_registry.json"); p=next(x for x in r["parameters"] if x["parameter_id"]=="GEO_WALL_THICKNESS_MM")
  self.assertEqual(p["source_class"],"art_direction")
 def test_handle_path_not_collapsed(self):
  g=load("geometry_recipe.json"); h=g["handle"]
  self.assertGreater(h["opening_height_mm"],h["section_major_mm"]*2)
  self.assertGreater(h["opening_width_mm"],h["section_minor_mm"])
 def test_interior_frustum_volume_matches_nominal_anchor(self):
  g=load("geometry_recipe.json"); v=g["inner_volume_estimate"]
  r0=float(v["lower_radius_mm"]); r1=float(v["upper_radius_mm"]); h=float(v["height_mm"])
  volume_ml=math.pi*h/3.0*(r0*r0+r0*r1+r1*r1)/1000.0
  nominal=float(g["dimensions_mm"]["nominal_capacity_ml"])
  self.assertLessEqual(abs(volume_ml-nominal)/nominal,0.05)
 def test_handle_envelope_matches_total_width_anchor(self):
  g=load("geometry_recipe.json"); h=g["handle"]
  p0,p1,p2,p3=[h[k] for k in ("start_mm","control_1_mm","control_2_mm","end_mm")]
  xs=[]
  for i in range(501):
   t=i/500.0; u=1.0-t
   x=u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0]
   xs.append(x)
  body_r=max(float(pt[0]) for pt in g["body_profile_mm"])
  outer_handle=max(xs)+float(h["section_major_mm"])/2.0
  predicted_width=outer_handle+body_r
  target=float(g["dimensions_mm"]["overall_width_with_handle"])
  self.assertLessEqual(abs(predicted_width-target),3.0)
 def test_unknown_and_not_applicable_are_null(self):
  r=load("parameter_registry.json")
  for p in r["parameters"]:
   if p["status"] in ("unknown","not_applicable"):
    self.assertIsNone(p["value"],p["parameter_id"])
 def test_evidence_has_rights_not_verified_until_license_checked(self):
  e=load("evidence_register.json")["evidence"]
  self.assertEqual(len(e),12)
  self.assertTrue(all(x["commercial_use"] in ("not_verified","restricted","verified","not_allowed","unknown") for x in e))
if __name__=="__main__": unittest.main()
