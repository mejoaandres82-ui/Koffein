#!/usr/bin/env python3
"""Batch-build all synthetic Koffein V13 demo product GLBs inside Blender."""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / "tools" / "blender"
if str(TOOLS) not in sys.path:
    sys.path.insert(0, str(TOOLS))
import build_product_scene as builder  # noqa: E402


def parse_args(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-root", default=str(ROOT))
    parser.add_argument("--scene-dir", default="catalog/3d-scenes/generated-demo")
    parser.add_argument("--render-lookbook", action="store_true")
    parser.add_argument("--render-hero", action="store_true", help="Render one 4:5 editorial hero per DEMO product.")
    parser.add_argument("--render-hero", action="store_true", help="Render one 4:5 editorial hero per DEMO product.")
    parser.add_argument("--save-blend", action="store_true")
    parser.add_argument("--limit", type=int, default=0, help="Optional small smoke-build count; 0 means all.")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(builder.blender_arguments(sys.argv[1:] if argv is None else argv))
    root = Path(args.output_root).resolve()
    scene_dir = root / args.scene_dir
    specs = sorted(scene_dir.glob("*.scene.json"))
    if len(specs) != 30:
        raise SystemExit("Expected 30 generated DEMO scene specs; found {}".format(len(specs)))
    if args.limit:
        if args.limit < 1:
            raise SystemExit("--limit must be positive when supplied.")
        specs = specs[:args.limit]

    results = []
    for index, path in enumerate(specs, start=1):
        spec = builder.load_json(path)
        errors = builder.validate_spec(spec, "demo", root)
        if errors:
            raise RuntimeError("{} rejected:\\n- {}".format(path.name, "\\n- ".join(errors)))
        outputs = builder.build(
            spec,
            "demo",
            root,
            args.render_lookbook,
            args.save_blend,
            True,
            render_hero=args.render_hero
        )
        glb_path = Path(outputs["glb"])
        container = builder.inspect_glb_container(glb_path)
        if container.get("status") != "valid_container_header":
            raise RuntimeError("Invalid GLB container for {}".format(spec["product_id"]))
        report_path = Path(outputs["qa_report"])
        report = json.loads(report_path.read_text(encoding="utf-8"))
        if report.get("demo_only") is not True or report.get("simulation_only") is not True:
            raise RuntimeError("Demo provenance missing from QA report for {}".format(spec["product_id"]))
        results.append({
            "product_id": spec["product_id"],
            "archetype": spec["product_archetype"],
            "glb": str(glb_path.relative_to(root)),
            "glb_size_bytes": glb_path.stat().st_size,
            "qa_report": str(report_path.relative_to(root)),
            "editorial_hero": outputs.get("editorial_hero"),
            "geometry_metrics": report.get("geometry_metrics", {})
        })
        print("[{}/{}] BUILT {} ({})".format(index, len(specs), spec["product_id"], spec["product_archetype"]))

    summary = {
        "mode": "DEMO_ONLY",
        "built_count": len(results),
        "expected_count": 30,
        "outputs": results,
        "public_viewer_registration": False,
        "human_product_approval": False
    }
    summary_dir = root / "assets" / "products" / "_demo-factory"
    summary_dir.mkdir(parents=True, exist_ok=True)
    summary_path = summary_dir / "demo-build-summary.v1.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "mode": summary["mode"],
        "built_count": summary["built_count"],
        "expected_count": summary["expected_count"],
        "summary": str(summary_path.relative_to(root))
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
