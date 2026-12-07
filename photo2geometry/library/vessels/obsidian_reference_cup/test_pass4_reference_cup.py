from __future__ import annotations
import json, unittest
from pathlib import Path
import numpy as np
import trimesh
from PIL import Image

ROOT=Path(__file__).resolve().parent

class ObsidianPass4Tests(unittest.TestCase):
    def test_geometry_source_profile_and_zup_interchange(self):
        from build_reference_cup_realism_v2 import PROFILE
        from build_reference_cup_pass4 import lathe_mesh
        mesh,_=lathe_mesh()
        self.assertTrue(mesh.is_watertight); self.assertTrue(mesh.is_winding_consistent)
        self.assertEqual(mesh.body_count,1); self.assertGreater(mesh.volume,0)
        self.assertGreater(len(mesh.vertices),400000); self.assertLess(len(mesh.vertices),500000)
        self.assertTrue(np.isfinite(mesh.vertex_normals).all())
        self.assertAlmostEqual(float(mesh.extents[0]),82.2,delta=.35)
        self.assertAlmostEqual(float(mesh.extents[2]),65.9,delta=.35)
        self.assertEqual(len(PROFILE),33)
        uv=mesh.visual.uv
        self.assertTrue(np.isfinite(uv).all()); self.assertGreaterEqual(float(uv.min()),0)
        self.assertLessEqual(float(uv.max()),1)

    def test_texture_resolution_channels_and_height_encoding(self):
        names=["pass4_basecolor_srgb.png","pass4_roughness.png","pass4_ao.png","pass4_metallic.png",
          "pass4_orm.png","pass4_tangent_normal.png","pass4_microheight_16bit.png"]
        for name in names:
            with Image.open(ROOT/name) as im: self.assertEqual(im.size,(4096,4096),name)
        with Image.open(ROOT/"pass4_orm.png") as im: orm=np.asarray(im)
        self.assertTrue(np.all(orm[:,:,2]==0))
        rough=orm[:,:,1].astype(np.float32)/255
        self.assertGreaterEqual(float(rough.min()),.20); self.assertLessEqual(float(rough.max()),.27)
        with Image.open(ROOT/"pass4_microheight_16bit.png") as im: self.assertEqual(im.mode,"I;16")
        with Image.open(ROOT/"pass4_basecolor_srgb.png") as im: rgb=np.asarray(im)
        self.assertTrue(np.array_equal(rgb[:,:,0],rgb[:,:,1]))
        self.assertTrue(np.array_equal(rgb[:,:,1],rgb[:,:,2]))

    def test_material_and_geometry_specs_are_explicit(self):
        mat=json.loads((ROOT/"material_parameters_pass4.json").read_text())
        geo=json.loads((ROOT/"geometry_specification_pass4.json").read_text())
        self.assertEqual(mat["principled_bsdf"]["metallic"],0.0)
        self.assertEqual(mat["principled_bsdf"]["ior"],1.52)
        self.assertIn("No laboratory measurement",mat["physical_measurements"])
        self.assertTrue(geo["morphology_preservation"]["silhouette_control_points_unchanged"])
        self.assertEqual(geo["mesh"]["connected_components"],1)
        self.assertEqual(geo["mesh"]["uv_reference_radius_mm"],35.0)

    def test_final_glb_axis_exports_and_independent_reload(self):
        single=ROOT/"obsidian_reference_cup_pass4.glb"; pair=ROOT/"obsidian_reference_cup_pair_pass4.glb"
        self.assertTrue(single.is_file()); self.assertTrue(pair.is_file())
        sc=trimesh.load(single,force="scene"); sm=list(sc.dump(concatenate=False))
        self.assertEqual(len(sm),1); self.assertTrue(sm[0].is_watertight)
        self.assertAlmostEqual(float(sm[0].extents[0]),.0822,delta=.00035)
        self.assertAlmostEqual(float(sm[0].extents[1]),.0659,delta=.00035)
        self.assertAlmostEqual(float(sm[0].extents[2]),.0822,delta=.00035)
        pc=trimesh.load(pair,force="scene"); pm=list(pc.dump(concatenate=False))
        self.assertEqual(len(pm),2); self.assertTrue(all(m.is_watertight for m in pm))
        heights=sorted([float(m.extents[1]) for m in pm],reverse=True)
        self.assertGreater(heights[0],heights[1])

    def test_blender_build_outputs_exist(self):
        report=json.loads((ROOT/"build/studio_pass4/blender_build_report_pass4.json").read_text())
        self.assertTrue(report["blend_saved"]); self.assertGreater(report["uv_seam_faces_repaired"],0)
        self.assertTrue(report["mesh_qa"]["watertight"])
        self.assertTrue(report["material_graph"]["base_color_connected"])
        self.assertTrue(report["material_graph"]["roughness_connected"])
        self.assertEqual(len(report["renders"]),6)
        for p in report["renders"].values(): self.assertTrue(Path(p).is_file())
        self.assertTrue((ROOT/"build/studio_pass4/obsidian_reference_cup_pass4.blend").is_file())

if __name__=="__main__": unittest.main(verbosity=2)
