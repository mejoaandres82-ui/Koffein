#!/usr/bin/env python3
"""Optional TripoSR image-to-3D reconstruction for approved product photography."""
import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TRIPOSR = ROOT / "tools" / "vendor" / "TripoSR"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--id", required=True)
    parser.add_argument("--image", required=True)
    parser.add_argument("--output", default="models")
    parser.add_argument("--texture-resolution", type=int, default=2048)
    args = parser.parse_args()

    image = Path(args.image).resolve()
    if not image.is_file():
        raise SystemExit("Source photo not found: " + str(image))
    run_py = TRIPOSR / "run.py"
    if not run_py.is_file():
        raise SystemExit(
            "TripoSR is not installed. Clone https://github.com/VAST-AI-Research/TripoSR "
            "into tools/vendor/TripoSR and install its requirements plus CUDA-compatible PyTorch."
        )

    output_root = ROOT / ".cache" / "triposr" / args.id
    output_root.mkdir(parents=True, exist_ok=True)
    command = [
        sys.executable, str(run_py), str(image),
        "--output-dir", str(output_root),
        "--model-save-format", "glb",
        "--bake-texture",
        "--texture-resolution", str(args.texture_resolution)
    ]
    subprocess.run(command, cwd=str(TRIPOSR), check=True)
    generated = list(output_root.glob("*/mesh.glb"))
    if not generated:
        raise SystemExit("TripoSR finished but no mesh.glb was found.")
    target_dir = ROOT / args.output
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / (args.id + ".glb")
    shutil.copy2(generated[0], target)

    poster_dir = ROOT / "assets" / "products"
    poster_dir.mkdir(parents=True, exist_ok=True)
    poster = poster_dir / (args.id + ".jpg")
    try:
        from PIL import Image
        Image.open(image).convert("RGB").save(poster, quality=90)
    except Exception:
        shutil.copy2(image, poster)

    manifest_path = ROOT / "models" / "manifest.json"
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf8"))
        manifest.setdefault("assets", {})[args.id] = {
            "status": "ready", "model": "/models/" + target.name,
            "poster": "/assets/products/" + poster.name,
            "kind": "triposr-reconstruction", "approval": "pending-koffein-review"
        }
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\\n", encoding="utf8")

    provenance = {
        "productId": args.id,
        "generator": "VAST-AI-Research/TripoSR",
        "sourceImage": image.name,
        "model": "/models/" + target.name,
        "approval": "pending-koffein-review",
        "license": "MIT",
        "note": "Unseen sides and hidden geometry are inferred, not verified."
    }
    target.with_suffix(".provenance.json").write_text(
        json.dumps(provenance, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
    print("Generated: " + str(target))


if __name__ == "__main__":
    main()
