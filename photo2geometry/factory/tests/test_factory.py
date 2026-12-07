from __future__ import annotations
import json
import tempfile
import unittest
from pathlib import Path
import trimesh
from photo2geometry_factory.engine import MATERIALS, lathe, vessel_profile, build_catalog

ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/"catalog"/"utensils.v1.json"

class FactoryTests(unittest.TestCase):
 def test_catalog_material_presets(self):
  catalog=json.loads(CATALOG.read_text(encoding="utf-8"))
  self.assertGreaterEqual(len(catalog["products"]),29)
  for spec in catalog["products"]: self.assertIn(spec["material"],MATERIALS)
 def test_rotational_products_are_closed_single_meshes(self):
  catalog=json.loads(CATALOG.read_text(encoding="utf-8"))
  specs=[s for s in catalog["products"] if s["family"]=="rotational_vessel" and s["shape"] not in {"dripper"}]
  self.assertGreaterEqual(len(specs),7)
  for spec in specs:
   with self.subTest(product=spec["product_id"]):
    mesh=lathe(vessel_profile(spec),128)
    self.assertTrue(mesh.is_watertight)
    self.assertTrue(mesh.is_winding_consistent)
    self.assertEqual(mesh.body_count,1)
 def test_batch_exports_all_skus_in_glb_meters(self):
  with tempfile.TemporaryDirectory() as tmp:
   reports=build_catalog(CATALOG,Path(tmp))
   self.assertEqual(len(reports),29)
   for report in reports:
    with self.subTest(product=report["product_id"]):
     path=Path(tmp)/report["product_id"]/report["glb"]
     self.assertTrue(path.is_file())
     scene=trimesh.load(path,force="scene")
     self.assertGreater(len(scene.geometry),0)
     self.assertTrue(all(m.is_watertight for m in scene.geometry.values()))
     self.assertLess(float(scene.extents.max()),0.5)
   self.assertTrue((Path(tmp)/"factory_manifest.json").is_file())
 def test_flatware_family_contains_spoon_fork_knife_and_matcha_whisk(self):
  catalog=json.loads(CATALOG.read_text(encoding="utf-8"))
  self.assertEqual({s["shape"] for s in catalog["products"] if s["family"]=="flatware"},{"spoon","fork","knife","whisk"})
 def test_glass_and_bamboo_materials_are_available(self):
  self.assertIn("borosilicate_glass",MATERIALS)
  self.assertIn("bamboo",MATERIALS)
 def test_matcha_whisk_generates_named_tines(self):
  from photo2geometry_factory.engine import flatware_parts
  catalog=json.loads(CATALOG.read_text(encoding="utf-8"))
  spec=next(s for s in catalog["products"] if s["shape"]=="whisk")
  parts=flatware_parts("whisk",spec["dimensions_mm"])
  self.assertGreaterEqual(len(parts),18)
  self.assertEqual(parts[0][0],"bamboo_handle")
 def test_manual_brew_equipment_has_dedicated_assembly_meshes(self):
  with tempfile.TemporaryDirectory() as tmp:
   reports={r["product_id"]:r for r in build_catalog(CATALOG,Path(tmp))}
   self.assertIn("chemex_hourglass_glass_body",reports["chemex_carafe"]["part_names"])
   self.assertIn("chemex_bamboo_neck_collar",reports["chemex_carafe"]["part_names"])
   self.assertIn("aeropress_polymer_barrel",reports["aeropress_brewer"]["part_names"])
   self.assertIn("aeropress_plunger_rod",reports["aeropress_brewer"]["part_names"])
   self.assertIn("v60_conical_dripper_shell",reports["v60_dripper"]["part_names"])
   self.assertIn("v60_internal_rib_01",reports["v60_dripper"]["part_names"])
   self.assertIn("french_press_glass_body",reports["french_press"]["part_names"])
   self.assertIn("french_press_filter_disk",reports["french_press"]["part_names"])

if __name__=="__main__": unittest.main()
