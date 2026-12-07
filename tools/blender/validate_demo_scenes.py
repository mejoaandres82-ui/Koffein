#!/usr/bin/env python3
"""Validate every generated Koffein demo scene spec without requiring Blender."""
import json
from pathlib import Path
import importlib.util

ROOT = Path(__file__).resolve().parents[2]
BUILDER_PATH = ROOT / "tools" / "blender" / "build_product_scene.py"
SCENES_DIR = ROOT / "catalog" / "3d-scenes" / "generated-demo"

spec = importlib.util.spec_from_file_location("koffein_demo_builder", BUILDER_PATH)
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

files = sorted(SCENES_DIR.glob("*.scene.json"))
if len(files) != 30:
    raise SystemExit("Expected 30 generated demo scenes; found {}".format(len(files)))

errors = []
for path in files:
    try:
        scene = json.loads(path.read_text(encoding="utf-8"))
        scene_errors = builder.validate_spec(scene, "demo", ROOT)
        if scene_errors:
            errors.extend("{}: {}".format(path.name, error) for error in scene_errors)
    except Exception as exc:
        errors.append("{}: {}".format(path.name, exc))

if errors:
    print("DEMO scene validation failed:")
    for error in errors:
        print(" - " + error)
    raise SystemExit(1)

print("PASS: {} individual DEMO-only scene specs passed Blender-builder contracts.".format(len(files)))
