"""Run COLMAP multi-view reconstruction and report Blender-importable geometry.

COLMAP expects overlapping photographs. A single photo is not enough for
multi-view parallax; two images are a coarse lower bound, while robust product
capture normally needs many well-overlapped turntable views.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

COLMAP_VERSION = "4.2.1"
COLMAP_COMMIT = "bd1fcf654d2dd8fefa1466999c190a246f83f4b9"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"}


class ColmapBridgeError(RuntimeError):
    """COLMAP is unavailable or reconstruction did not produce a mesh."""


def list_input_images(image_dir: str | Path) -> list[Path]:
    root = Path(image_dir)
    if not root.is_dir():
        raise ColmapBridgeError(f"Image directory not found: {root}")
    images = sorted(
        p for p in root.iterdir()
        if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
    )
    if len(images) < 2:
        raise ColmapBridgeError(
            f"COLMAP multi-view reconstruction requires at least 2 overlapping images; found {len(images)}. A single photo must use the single-view silhouette/parametric path."
        )
    return images


def run_colmap_reconstruction(
    image_dir: str | Path,
    workspace_dir: str | Path,
    *,
    executable: str | Path = "colmap",
    quality: str = "HIGH",
    timeout_seconds: int = 14400,
) -> dict[str, Any]:
    images = list_input_images(image_dir)
    quality = quality.upper()
    if quality not in {"LOW", "MEDIUM", "HIGH", "EXTREME"}:
        raise ColmapBridgeError("quality must be LOW, MEDIUM, HIGH or EXTREME")

    command_bin = str(executable)
    resolved = shutil.which(command_bin)
    if resolved:
        command_bin = resolved
    elif Path(command_bin).is_file():
        command_bin = str(Path(command_bin).resolve())
    else:
        raise ColmapBridgeError(
            "COLMAP executable was not found. Install COLMAP 4.2.1 and pass --executable with its executable path."
        )

    workspace = Path(workspace_dir).resolve()
    workspace.mkdir(parents=True, exist_ok=True)
    command = [
        command_bin, "automatic_reconstructor",
        "--workspace_path", str(workspace),
        "--image_path", str(Path(image_dir).resolve()),
        "--quality", quality,
    ]
    try:
        result = subprocess.run(
            command, capture_output=True, text=True, check=False, timeout=timeout_seconds
        )
    except subprocess.TimeoutExpired as exc:
        raise ColmapBridgeError(f"COLMAP exceeded timeout ({timeout_seconds}s)") from exc
    if result.returncode != 0:
        raise ColmapBridgeError(
            f"COLMAP failed with exit code {result.returncode}:\n{result.stderr[-6000:]}"
        )

    mesh_candidates = sorted(
        workspace.rglob("*.ply"),
        key=lambda p: ("meshed" not in p.name, "fused" not in p.name, p.name),
    )
    if not mesh_candidates:
        raise ColmapBridgeError(
            "COLMAP exited successfully but no PLY mesh/point-cloud output was found; inspect the workspace logs and reconstruction options."
        )
    sparse_root = workspace / "sparse"
    sparse_models = [p for p in sparse_root.glob("*") if p.is_dir()] if sparse_root.exists() else []
    return {
        "schema_version": "0.1.0",
        "engine": "COLMAP",
        "engine_version": COLMAP_VERSION,
        "engine_commit": COLMAP_COMMIT,
        "quality": quality,
        "input_image_count": len(images),
        "input_images": [p.name for p in images],
        "workspace": workspace.as_posix(),
        "mesh_candidates": [p.as_posix() for p in mesh_candidates],
        "preferred_mesh": next(
            (p.as_posix() for p in mesh_candidates if "meshed" in p.name),
            mesh_candidates[0].as_posix(),
        ),
        "sparse_model_count": len(sparse_models),
        "status": "reconstructed_pending_geometry_cleanup_and_scale_calibration",
        "notes": [
            "COLMAP estimates camera poses and reconstructs multi-view geometry; it does not guarantee a metrically scaled object unless scale is externally calibrated.",
            "Two images are only a lower-bound preflight; use a well-overlapped turntable set (often 20–60 views) for robust ceramic product reconstruction. Fixed focus/exposure and diffuse lighting help; moving specular highlights can reduce matching quality.",
            "The output requires mesh cleanup, scale calibration, component segmentation and material recreation in PHOTO2GEOMETRY.",
            "The PLY output is not automatically treated as a final textured ceramic model.",
        ],
        "stdout_tail": result.stdout[-3000:],
        "stderr_tail": result.stderr[-3000:],
        "command": command,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--images", required=True, help="Directory containing overlapping photos")
    parser.add_argument("--workspace", required=True)
    parser.add_argument("--executable", default="colmap")
    parser.add_argument("--quality", choices=("LOW", "MEDIUM", "HIGH", "EXTREME"), default="HIGH")
    parser.add_argument("--timeout", type=int, default=14400)
    args = parser.parse_args()
    try:
        report = run_colmap_reconstruction(
            args.images, args.workspace, executable=args.executable,
            quality=args.quality, timeout_seconds=args.timeout,
        )
    except ColmapBridgeError as exc:
        parser.exit(2, f"ERROR: {exc}\n")
    report_path = Path(args.workspace) / "photo2geometry_colmap_report.json"
    report_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
